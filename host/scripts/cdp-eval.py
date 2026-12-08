#!/usr/bin/env python3
"""Avalia uma expressão JS numa página do Chromium via CDP (localhost:9222).

Uso: cdp-eval.py <webSocketDebuggerUrl> <expressao_js>
  WSURL=$(curl -s http://127.0.0.1:9222/json/list | python3 -c '... page ...')
  cdp-eval.py "$WSURL" "localStorage.getItem('lightnvr-camera-order')"

Sem dependências externas (websocket mínimo em socket puro).
"""
import socket, base64, os, json, struct, select, time, sys

WSURL = sys.argv[1]
EXPR = sys.argv[2]

host, port = "127.0.0.1", 9222
path = WSURL.split("/devtools", 1)[1]
key = base64.b64encode(os.urandom(16)).decode()
s = socket.create_connection((host, port), timeout=8)
req = (f"GET /devtools{path} HTTP/1.1\r\nHost: {host}:{port}\r\nUpgrade: websocket\r\n"
       f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n")
s.sendall(req.encode())
buf = b""
while b"\r\n\r\n" not in buf:
    buf += s.recv(4096)
assert b"101" in buf.split(b"\r\n")[0], "handshake falhou"

def send(opcode, payload):
    mask = os.urandom(4)
    masked = bytes(b ^ mask[i % 4] for i, b in enumerate(payload))
    ln = len(payload)
    hdr = bytearray([0x80 | opcode])
    if ln < 126:
        hdr += bytes([0x80 | ln])
    elif ln < 65536:
        hdr += bytes([0x80 | 126]) + struct.pack(">H", ln)
    else:
        hdr += bytes([0x80 | 127]) + struct.pack(">Q", ln)
    s.sendall(bytes(hdr) + mask + masked)

def recv_frame():
    h = s.recv(2)
    if len(h) < 2:
        return None
    fin = h[0] & 0x80
    op = h[0] & 0x0F
    masked = h[1] & 0x80
    ln = h[1] & 0x7F
    if ln == 126:
        ln = struct.unpack(">H", s.recv(2))[0]
    elif ln == 127:
        ln = struct.unpack(">Q", s.recv(8))[0]
    mk = s.recv(4) if masked else b""
    data = b""
    while len(data) < ln:
        data += s.recv(ln - len(data))
    if masked:
        data = bytes(b ^ mk[i % 4] for i, b in enumerate(data))
    return fin, op, data

send(0x1, json.dumps({"id": 1, "method": "Runtime.evaluate",
                      "params": {"expression": EXPR, "returnByValue": True,
                                 "awaitPromise": True}}).encode())
end = time.time() + 15
while time.time() < end:
    r, _, _ = select.select([s], [], [], 0.3)
    if r:
        fr = recv_frame()
        if fr is None:
            break
        _, op, data = fr
        if op == 0x8:  # close
            break
        if op == 0x1:
            print(data.decode())
            break
s.close()