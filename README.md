<div align="center">

# 🏡 Enlace-DoorIA & Home Lab Infrastructure
### *Plataforma Autônoma de Portaria IP, CFTV e Inteligência Operacional (Local-First)*

![Status](https://img.shields.io/badge/Status-Operacional-success?style=for-the-badge)
![Debian](https://img.shields.io/badge/OS-Debian%2013%20Trixie-blue?style=for-the-badge)
![Docker](https://img.shields.io/badge/Containerization-Docker-2496ED?style=for-the-badge)
![AI Gateway](https://img.shields.io/badge/MaIA_Gateway-Active-orange?style=for-the-badge)

</div>

---

## 🔍 Visão Geral do Projeto

O **Enlace-DoorIA** é um sistema avançado de controle de acesso, interfonia IP via Asterisk, monitoramento CFTV (go2rtc) e automação residencial, projetado sob a estrita filosofia **Local-First** e governado por um **Policy Engine** para máxima segurança física e digital.

---

## 🛠️ Stack Tecnológica & Arquitetura

```
               [ Debian 13 Host (192.168.18.254) ]
                              │
         ┌────────────────────┴────────────────────┐
         ▼                                         ▼
  [ Docker Engine ]                        [ Serviços de Borda ]
   ├── Traefik (TLS / Proxy)                ├── Fail2Ban (Intrusão)
   ├── Pi-hole (DNS / AdBlock)              ├── Asterisk 20 (VoIP/SIP)
   ├── LightNVR (CFTV 13 Câmeras)           └── go2rtc (WebRTC <50ms)
   └── DoorIA Core (PostgreSQL + Drizzle)
```

### Principais Módulos:
1. **MaIA (Módulo de Automação e Inteligência Autônoma):** Gateway de IA híbrido com integração ao **NineRouter** (`gpt-4o-mini`) e fallback inteligente para **Google Gemini**.
2. **Fail2Ban Security Dashboard:** Módulo de monitoramento e auditoria em tempo real para jails do host (`sshd`, `asterisk`).
3. **Policy Engine:** Motor de validação que impede acessos diretos desautorizados a relés, fechaduras e banco de dados.

---

## 🚀 Guia Rápido de Deploy

Para subir a infraestrutura completa no host de produção:

```bash
# Clone o repositório
git clone https://github.com/andreljp2024/home-lab.git /opt/dooria
cd /opt/dooria

# Build e execução via Docker Compose
docker compose -f /opt/docker/stacks/dooria/docker-compose.yml up -d --build
```

---

## 📋 Changelog Recente
- **2026-12-10:** Integração completa do Fail2Ban UI e Gateway NineRouter/MaIA com fallback resiliente.
- **2026-12-08:** Implantação do Cloudreve (`drive.home.arpa`) e refinamento de regras no Traefik.
