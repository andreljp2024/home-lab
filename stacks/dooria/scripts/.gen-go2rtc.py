#!/usr/bin/env python3
"""Gerador do go2rtc.yaml do DoorIA (homelab).

Replica fielmente src/config/go2rtcConfigGenerator.ts do upstream:
- api.origin restrito (""); webrtc :8555/tcp+:8555/udp com candidatos do servidor na LAN;
- rtsp interno em 127.0.0.1:8554;
- streams somente para cameras HABILITADAS com URL RTSP valida;
- fail-fast: camera habilitada sem URL valida aborta a geracao (sem config parcial).

Credenciais embutidas nas URLs ficam apenas no arquivo de saida (secrets/).
"""
import os
import sys
import urllib.parse

ENABLED_BY_FLAG = ("garagem", "hall", "gourmet")


def load_env(path):
    env = {}
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, _, v = line.partition("=")
            # Compose interpola env_file (e o .env): '$' literal deve ser '$$'.
            # Desescapa para que o YAML receba o valor real (ex.: senha com '$').
            env[k.strip()] = v.strip().replace("$$", "$")
    return env


def cam_url(env, cid):
    # Preferencia ao nome canonical do upstream (GO2RTC_CAMERA_<ID>_URL).
    return (env.get(f"GO2RTC_CAMERA_{cid.upper()}_URL")
            or env.get(f"CAMERA_{cid.upper()}_URL") or "").strip()


def enabled(env, cid):
    flag = env.get(f"CAMERA_{cid.upper()}_ENABLED", "")
    if flag == "":
        return cid == "portaria"  # portaria habilitada por padrao no upstream
    return flag != "false" and flag != "0"


def valid_rtsp(url):
    if not url or url in ("null", "undefined"):
        return False, "vazio/placeholder"
    if not url.startswith("rtsp://"):
        return False, "nao comeca com rtsp://"
    if url in ("rtsp://", "rtsp:///"):
        return False, "host ausente"
    try:
        u = urllib.parse.urlsplit(url)
    except ValueError:
        return False, "URL invalida"
    if u.scheme != "rtsp" or not u.hostname:
        return False, "host ausente"
    host = u.hostname
    if "." not in host and host != "localhost":
        return False, "host invalido"
    return True, ""

CAMERAS = [
    ("portaria", "Totem Portaria Social (Intelbras XPE 3115 IP)", True),
    ("garagem", "Portao Garagem LPR (Intelbras VIP 3230 B)", False),
    ("hall", "Hall de Entrada Social (Hikvision DS-2CD1123G0-I)", False),
    ("gourmet", "Espaco Gourmet (Dahua IPC-HDBW1230E)", False),
]


def main():
    if len(sys.argv) != 3:
        print("uso: .gen-go2rtc.py <app.env> <saida.yaml>", file=sys.stderr)
        return 2
    env = load_env(sys.argv[1])
    out = sys.argv[2]

    active = []
    for cid, name, opus in CAMERAS:
        if not enabled(env, cid):
            continue
        url = cam_url(env, cid)
        ok, why = valid_rtsp(url)
        if not ok:
            print(
                f"FAIL-FAST: camera '{cid}' esta HABILITADA mas a URL RTSP "
                f"e invalida ou ausente ({why}). Nenhuma stream vazia/parcial.",
                file=sys.stderr)
            return 1
        active.append((cid, name, url, opus))

    ip = (env.get("LOCAL_SERVER_IP") or env.get("EXTERNAL_ADDRESS")
          or "127.0.0.1").strip()

    streams = []
    for cid, name, url, opus in active:
        key = f"camera_{cid}"
        block = [f"  # {name}", f"  {key}:", f'    - "{url}"']
        if opus:
            # Entrada = URL RTSP direta (NUNCA o nome da propria stream:
            # "ffmpeg:<stream>#..." autorreferente trava o AddConsumer com EOF).
            block.append(f'    - "ffmpeg:{url}#video=copy#audio=opus"')
        streams.append("\n".join(block))
    streams_yaml = "\n\n".join(streams)
    if not streams_yaml:
        streams_yaml = "  # Nenhuma camera externa adicional ativada no momento\n"

    out_yaml = f"""# ==============================================================================
# DoorIA (Home Lab) - go2rtc gerado por gen-go2rtc-config.sh
# A partir de secrets/dooria/app.env. NAO editar manualmente.
# Confidencial: contem credenciais RTSP. Permissao 644 em dir secrets 700 root.
# ==============================================================================

api:
  listen: ":1984"
  # Restricao de origem estrita (proibir wildcard origin).
  origin: ""

webrtc:
  # ":8555" (sem sufixo) = TCP E UDP na porta fixa 8555 (doc oficial go2rtc).
  # ":8555/tcp" seria TCP fixo + UDP em portas aleatorias (nao alcancaveis
  # atras do Docker). O compose ja publica 8555/tcp e 8555/udp (LAN-only).
  listen: ":8555"
  # Candidatos ICE: IP do servidor na LAN (exposicao local-first, sem STUN).
  # IMPORTANTE (go2rtc 1.9.4): candidate manual aceita APENAS "ip:port" —
  # sufixo /udp ou /tcp vira string invalida no campo da porta e quebra o
  # ICE do navegador (videos caem no fallback sintetico).
  candidates:
    - "{ip}:8555"
  # Local-First: lista vazia REMOVE os STUN/TURN defaults do go2rtc — sem
  # chamadas externas a cada negociacao e sem vazar IP publico (srflx) no SDP.
  # Só fazem sentido candidates host da LAN (firewall ja e LAN-only).
  ice_servers: []

rtsp:
  # Servidor RTSP interno (somente o proprio go2rtc consome).
  listen: "127.0.0.1:8554"

streams:
{streams_yaml}
"""

    os.makedirs(os.path.dirname(out), exist_ok=True)
    tmp = out + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        fh.write(out_yaml)
    os.chmod(tmp, 0o644)
    os.replace(tmp, out)
    print(f"go2rtc.yaml: {len(active)} camera(s) ativa(s); candidate {ip}:8555")
    return 0


if __name__ == "__main__":
    sys.exit(main())