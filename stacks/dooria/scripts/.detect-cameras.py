#!/usr/bin/env python3
"""Detector de cameras do DoorIA (homelab).

Varre a LAN em busca de servidores RTSP/ONVIF, faz fingerprint dos dispositivos
(Server header, pagina web, WS-Discovery -> modelo/fabricante sem credencial) e
cruza com as cameras configuradas em secrets/dooria/app.env.

Sem autenticacao: apenas OPTIONS RTSP / WS-Discovery / HTTP GET (nao autenticam).
Saida orientada a texto (humano + maquina com linhas marcadas).
"""
import base64
import os
import re
import socket
import sys
import threading
import urllib.parse

RTSP_PORTS = (554, 8000, 8899, 80, 8080, 37777)
WS_DISCOVERY_GROUP = ("239.255.255.250", 3702)


def load_env(path):
    env = {}
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, _, v = line.partition("=")
            env[k.strip()] = v.strip()
    return env


def parsed_url(u):
    return urllib.parse.urlsplit(u) if u else None


# ---------------------------------------------------------------- TCP sweep --
def tcp_check(ip, port, timeout=0.7):
    try:
        with socket.create_connection((ip, port), timeout):
            return True
    except OSError:
        return False


def sweep_hosts(ip_list, ports):
    """ip_list -> {ip: [portas abertas]}; conectividade concorrente."""
    result = {}
    lock = threading.Lock()

    def one(ip, port):
        if tcp_check(ip, port):
            with lock:
                result.setdefault(ip, []).append(port)

    threads = []
    for ip in ip_list:
        for p in ports:
            t = threading.Thread(target=one, args=(ip, p), daemon=True)
            threads.append(t)
            t.start()
    for t in threads:
        t.join()
    return result


# ------------------------------------------------------------ fingerprints --
def rtsp_options(ip, port=554, timeout=3):
    """OPTIONS sem auth -> (codigo, server, public)."""
    req = (f"OPTIONS rtsp://{ip}:{port}/ RTSP/1.0\r\nCSeq: 1\r\n"
           "User-Agent: DoorIA-detector/1.0\r\n\r\n")
    try:
        s = socket.create_connection((ip, port), timeout)
        s.settimeout(timeout)
        s.sendall(req.encode())
        data = s.recv(4096).decode(errors="replace")
        s.close()
        code = None
        server = None
        public = None
        for line in data.splitlines():
            if line.startswith("RTSP/") and not code:
                code = line.split(" ", 2)[1] if len(line.split(" ", 2)) > 1 else "?"
            elif line.lower().startswith("server:"):
                server = line.split(":", 1)[1].strip()
            elif line.lower().startswith("public:"):
                public = line.split(":", 1)[1].strip()
        return code, server, public
    except OSError:
        return None, None, None


def http_title(ip, port, timeout=3):
    try:
        req = f"GET / HTTP/1.0\r\nHost: {ip}\r\n\r\n"
        s = socket.create_connection((ip, port), timeout)
        s.settimeout(timeout)
        s.sendall(req.encode())
        data = s.recv(8192).decode(errors="replace")
        s.close()
        server = None
        for line in data.splitlines():
            if line.lower().startswith("server:"):
                server = line.split(":", 1)[1].strip()
                break
        m = re.search(r"<title[^>]*>(.*?)</title>", data, re.I | re.S)
        return server, (m.group(1).strip() if m else "")
    except OSError:
        return None, None


def http_body(ip, port, path, timeout=3):
    try:
        req = f"GET {path} HTTP/1.0\r\nHost: {ip}\r\n\r\n"
        s = socket.create_connection((ip, port), timeout)
        s.settimeout(timeout)
        s.sendall(req.encode())
        data = b""
        while b"\r\n\r\n" not in data and len(data) < 65536:
            part = s.recv(8192)
            if not part:
                break
            data += part
        s.close()
        text = data.decode(errors="replace")
        return text.split("\r\n\r\n", 1)[1] if "\r\n\r\n" in text else text
    except OSError:
        return ""


def web_model(ip, port=80):
    """Modelo a partir das paginas web do interfone (ex.: /fcgi/do?id=1)."""
    errors = ("not found", "moved", "error", "document error", "400",
              "401", "403", "404", "500", "unauthorized", "forbidden")
    for path in ("/fcgi/do?id=1", "/"):
        body = http_body(ip, port, path)
        m = re.search(r"<title[^>]*>(.*?)</title>", body, re.I | re.S)
        if m and m.group(1).strip():
            title = m.group(1).strip()
            if not any(e in title.lower() for e in errors):
                return title
    return ""


def rtsp_describe(ip, path, user, pwd, port=554, timeout=3):
    """DESCRIBE com Basic auth -> codigo RTSP (200 = stream valido)."""
    url = f"rtsp://{ip}:{port}{path}"
    token = base64.b64encode(f"{user}:{pwd}".encode()).decode()
    req = (f"DESCRIBE {url} RTSP/1.0\r\nCSeq: 1\r\nAccept: application/sdp\r\n"
           f"Authorization: Basic {token}\r\n\r\n")
    try:
        s = socket.create_connection((ip, port), timeout)
        s.settimeout(timeout)
        s.sendall(req.encode())
        resp = s.recv(2048).decode(errors="replace")
        s.close()
        m = re.match(r"RTSP/1\.0 (\d+)", resp)
        return m.group(1) if m else "?"
    except OSError:
        return None


RTSP_PATH_CANDIDATES = (
    "/", "/live", "/live/ch0", "/live/ch1", "/live/main", "/live/sub",
    "/live/ch00_0", "/live/ch01_0", "/live.sdp",
    "/stream1", "/stream2",
    "/Streaming/Channels/101", "/Streaming/Channels/102",
    "/h264/ch1/main/av_stream", "/h264/ch1/sub/av_stream",
    "/cam/realmonitor?channel=1&subtype=0", "/cam/realmonitor?channel=1&subtype=1",
    "/onvif1", "/onvif2", "/profile1", "/profile2",
    "/media/video1", "/media/video2", "/av0_0", "/av0_1",
    "/0", "/1", "/11", "/12", "/ch0", "/ch1",
    "/axis-media/media.amp", "/user=admin&password=&channel=1&stream=0.sdp",
)


# ---------------------------------------------------------- WS-Discovery ----
def ws_probe(timeout=4):
    """Multicast Probe WS-Discovery -> lista de XAddrs (sem credencial)."""
    soap = f"""<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"
 xmlns:a="http://schemas.xmlsoap.org/ws/2004/08/addressing"
 xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery"
 xmlns:dn="http://www.onvif.org/ver10/network/wsdl">
<s:Header><a:Action>http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</a:Action>
<a:MessageID>uuid:{os.urandom(16).hex()}</a:MessageID>
<a:To>urn:schemas-xmlsoap-org:ws:2005:04:discovery</a:To></s:Header>
<s:Body><d:Probe><d:Types>dn:NetworkVideoTransmitter</d:Types></d:Probe></s:Body>
</s:Envelope>"""
    found = []
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.settimeout(timeout)
    try:
        sock.sendto(soap.encode(), WS_DISCOVERY_GROUP)
        while True:
            try:
                data, _addr = sock.recvfrom(65535)
            except socket.timeout:
                break
            text = data.decode(errors="replace")
            for x in re.findall(r"<(?:d:)?XAddrs[^>]*>(.*?)</(?:d:)?XAddrs>", text, re.S):
                for u in x.split():
                    found.append(u)
    finally:
        sock.close()
    return sorted(set(found))


def onvif_get(xaddr, action, timeout=4):
    soap = f"""<?xml version="1.0" encoding="utf-8"?>
<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"
 xmlns:a="http://schemas.xmlsoap.org/ws/2004/08/addressing">
<s:Header><a:Action>http://www.onvif.org/ver10/device/wsdl/{action}</a:Action></s:Header>
<s:Body><td:{action} xmlns:td="http://www.onvif.org/ver10/device/wsdl"/></s:Body>
</s:Envelope>"""
    try:
        u = parsed_url(xaddr)
        port = u.port or (u.scheme == "https" and 443 or 80)
        s = socket.create_connection((u.hostname, port), 3)
        s.settimeout(timeout)
        req = ("POST {0} HTTP/1.1\r\nHost: {1}:{3}\r\nContent-Type: "
               "application/soap+xml; charset=utf-8\r\nContent-Length: {2}\r\n"
               "Connection: close\r\n\r\n").format(u.path or "/onvif/device_service",
                                                   u.hostname, len(soap), port)
        s.sendall((req + soap).encode())
        resp = b""
        while True:
            part = s.recv(65535)
            if not part:
                break
            resp += part
        s.close()
        text = resp.decode(errors="replace")
        m = re.search(r"<td:Manufacturer[^>]*>(.*?)</td:Manufacturer>", text, re.S)
        model = re.search(r"<td:Model[^>]*>(.*?)</td:Model>", text, re.S)
        return {
            "manufacturer": m.group(1).strip() if m else None,
            "model": model.group(1).strip() if model else None,
        }
    except OSError:
        return {}


# --------------------------------------------------------------- salvamento --
def main():
    args = set(sys.argv[1:])
    fast = "--fast" in args
    app_env = next((a for a in sys.argv[1:] if not a.startswith("--")), None) \
        or "/opt/docker/secrets/dooria/app.env"
    env = load_env(app_env)

    # Cameras do DoorIA (env).
    cameras = []
    for cid, label in (("portaria", "Totem Portaria Social (XPE)"),
                       ("garagem", "Portao Garagem LPR"),
                       ("hall", "Hall de Entrada Social"),
                       ("gourmet", "Espaco Gourmet")):
        url = ((env.get(f"GO2RTC_CAMERA_{cid.upper()}_URL")
                or env.get(f"CAMERA_{cid.upper()}_URL") or "").strip())
        flag = env.get(f"CAMERA_{cid.upper()}_ENABLED", "")
        en = flag != "false" and flag != "0" if flag else (cid == "portaria")
        u = parsed_url(url)
        cameras.append({
            "id": cid, "label": label, "enabled": en, "url": url,
            "host": u.hostname if u else None,
        })

    xpe_ip = env.get("XPE_IP", "")
    hosts = {c["host"] for c in cameras if c["host"]}
    if xpe_ip:
        hosts.add(xpe_ip)

    ports = list(RTSP_PORTS)
    if fast:
        found = {h: [p for p in ports if tcp_check(h, p)] for h in sorted(hosts)}
    else:
        net = (env.get("LOCAL_NET") or "192.168.18.0/24").split("/")
        base = net[0].rsplit(".", 1)[0]
        sweep = [f"{base}.{i}" for i in range(1, 255)]
        found = sweep_hosts(sweep, ports)

    xaddrs = ws_probe()
    print("== Deteccao de cameras / RTSP / ONVIF (DoorIA) ==")
    print(f"fontes: DoorIA={len(cameras)} XPE={xpe_ip or '-'} "
          f"{'--fast' if fast else 'varredura /24'}")

    print("\n-- Servidores RTSP encontrados --")
    rtsp_hosts = {}
    for ip in sorted(found):
        if 554 not in found[ip]:
            continue
        code, server, public = rtsp_options(ip)
        http = ""
        for hp, label in ((80, "http"), (8080, "http2")):
            if hp in found[ip]:
                srv, title = http_title(ip, hp)
                if srv or title:
                    http += f" {label}={srv or ''}{':'+title if title else ''}"
        cfg = next((c for c in cameras if c["host"] == ip), None)
        tag = f" [DoorIA:{cfg['id']}]" if cfg else ""
        if 37777 in found[ip]:
            tag += " [NVR/DVR Dahua 37777]"
        if 80 in found[ip]:
            mdl = web_model(ip, 80)
            if mdl:
                tag += f" [modelo:{mdl}]"
        onvif_p = "/".join(str(p) for p in (8000, 8899) if p in found[ip]) or "nao"
        print(f"  {ip:>15}  rtsp={'OK' if code else 'FECHADO':>6} "
              f"server='{server or '-'}' onvif={onvif_p}{http}{tag}")
        rtsp_hosts[ip] = (code, server, public)

    print("\n-- WS-Discovery (ONVIF) --")
    if xaddrs:
        seen = set()
        for x in xaddrs:
            u = parsed_url(x)
            key = u.hostname
            if key in seen:
                continue
            seen.add(key)
            info = onvif_get(x, "GetDeviceInformation") if x else {}
            manu = info.get("manufacturer") or "-"
            model = info.get("model") or "-"
            print(f"  {key:>15}  xaddr={x} manuf={manu} model={model}")
    else:
        print("  (sem respostas WS-Discovery no tempo limite)")

    print("\n-- Status das cameras do DoorIA (env) --")
    has_fail = False
    for c in cameras:
        if not c["host"]:
            print(f"  {c['id']:>10} HABILITADA={str(c['enabled']).lower()} "
                  "sem host (URL vazia)")
            continue
        open_ports = found.get(c["host"], [])
        rtsp = 554 in open_ports
        cok = not (c["enabled"] and not rtsp)
        has_fail = has_fail or not cok
        state = "HABILITADA" if c["enabled"] else "desabilitada"
        print(f"  {c['id']:>10} {state:>12} host={c['host']:>15} "
              f"rtsp={rtsp}" + ("" if cok else "  <<< INALCANCAVEL"))
    if xpe_ip:
        open_ports = found.get(xpe_ip, [])
        rtsp = 554 in open_ports
        print(f"  {'xpe':>10} {'referencia':>12} host={xpe_ip:>15} "
              f"rtsp={rtsp} onvif8000={8000 in open_ports} "
              f"http={'yes' if 80 in open_ports else (8080 in open_ports)}")

    # Resolucao do caminho RTSP do interfone (so com credenciais reais).
    print("\n-- Caminho RTSP do interfone (XPE) --")
    x_user = (env.get("XPE_RTSP_USERNAME") or "admin").strip()
    x_pwd = (env.get("XPE_RTSP_PASSWORD") or "").strip()
    pend = (not x_pwd) or "PENDENTE" in x_pwd.upper() or "CHANGEME" in x_pwd.upper()
    if not xpe_ip:
        print("  XPE_IP nao definido")
    elif pend:
        print("  XPE_RTSP_PASSWORD pendente -> caminho RTSP nao resolvido")
        print("  (defina a senha e rode de novo; o detector testa os caminhos)")
    elif 554 not in found.get(xpe_ip, []):
        print(f"  {xpe_ip}: RTSP 554 inacessivel")
    else:
        hit = None
        for path in RTSP_PATH_CANDIDATES:
            code = rtsp_describe(xpe_ip, path, x_user, x_pwd)
            if code == "200":
                hit = path
                break
        if hit:
            print(f"  OK: caminho RTSP valido: {hit}")
            print(f"  GO2RTC_CAMERA_PORTARIA_URL: rtsp://{xpe_ip}:554{hit} "
                  f"(user={x_user}, senha em XPE_RTSP_PASSWORD)")
        else:
            print("  nenhum caminho candidato retornou 200 (credencial ou "
                  "caminho desconhecido; ver a pagina RTSP na UI web)")
    print("\n(Nada abaixo exige autenticacao; o DESCRIBE/PLAY so com credenciais.)")
    return 2 if has_fail else 0


if __name__ == "__main__":
    sys.exit(main())