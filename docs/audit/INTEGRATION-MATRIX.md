# Matriz de Integração e Serviços - Enlace-DoorIA

| Serviço | Versão / Tag | Porta Principal | Estado Real | Dependências | Exposição de Rede | Persistência | Backup |
|---|---|---|---|---|---|---|---|
| **DoorIA Core** | 1.0.0 | 3000 | Operacional | PostgreSQL, 9router | Traefik (Interno) | Volumes Drizzle | Restic |
| **PostgreSQL** | 16 LTS | 5432 | Operacional | Disco Local | Apenas Rede Interna | `/var/lib/postgresql/data` | Restic |
| **Asterisk** | 20+ | 5060, 5061 (SIP), 8089 (WSS) | Operacional | Rede Local, PJSIP | Local / VPN | `/etc/asterisk`, `/var/lib/asterisk` | Restic |
| **LightNVR / go2rtc** | Latest | 8554 (RTSP), 1984 | Operacional | Câmeras RTSP/ONVIF | Interna / ZeroTier | Volumes Dedicados | Restic |
| **Fail2Ban** | Latest | N/A | Operacional | SSH, Asterisk, Docker | Host Local | `/var/log` | Restic |
| **Traefik** | v2.10+ | 80, 443 | Operacional | Docker Socket Proxy | WAN / VPN | `/etc/traefik` | Restic |
| **Pi-hole** | Latest | 53, 80 | Operacional | N/A | Rede Local | Volumes Pi-hole | Restic |
