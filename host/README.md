# host/ — Estado do host versionado (Etapa 31.4)

Representação **declarativa/versionada** do estado do host **fora de
`/opt/docker`** que antes não tinha fonte de recuperação nenhuma (lacunas F2
da Etapa 31.3): o **console local (kiosk)**, os **scripts de manutenção/rede**
em `/usr/local` e, desde 2026-12-08, os **scripts de operação** em
`/opt/scripts`. As cópias aqui são **byte-a-byte idênticas**
aos arquivos instalados no host (verificado por `cmp`) — **sem nenhum secret**.

> A separação por meio de recuperação (Git × restic × legado × recriação) está
> na **matriz final** de `REBUILD.md` (§13). Este diretório fecha as entradas
> "kiosk" e "scripts de host" que na 31.3 estavam **NENHUMA** fonte.

## O que está aqui

| Grupo | Arquivo no repo | Instalação no host |
|---|---|---|
| Kiosk (unit) | `kiosk/homelab-kiosk.service` | `/etc/systemd/system/homelab-kiosk.service` |
| Kiosk (autologin) | `kiosk/getty-tty1-autologin.conf` | `/etc/systemd/system/getty@tty1.service.d/autologin.conf` |
| Kiosk (sessão X) | `kiosk/home-xinitrc` | `/home/andreljp/.xinitrc` |
| Kiosk (login tty1) | `kiosk/home-bash_profile` | `/home/andreljp/.bash_profile` |
| Kiosk (Fluxbox) | `kiosk/fluxbox-{apps,init,keys,menu,overlay,startup}` | `/home/andreljp/.fluxbox/<nome>` |
| Kiosk (lançador Chromium) | `bin/homelab-kiosk` | `/usr/local/bin/homelab-kiosk` |
| Kiosk (perfis de vídeo) | `bin/homelab-display` | `/usr/local/bin/homelab-display` (+ symlinks abaixo) |
| Kiosk (inicia o X) | `sbin/homelab-kiosk-x11` | `/usr/local/sbin/homelab-kiosk-x11` |
| Rede (IP fixo `.254`) | `sbin/net-apply-254.sh` | `/usr/local/sbin/net-apply-254.sh` |
| Rede (rollback) | `sbin/net-rollback-254.sh` | `/usr/local/sbin/net-rollback-254.sh` |
| Boot (keyless LUKS) | `sbin/homelab-keyless-root.sh` | `/usr/local/sbin/homelab-keyless-root.sh` |
| Operação (backup geral) | `scripts/backup-home-server.sh` | `/opt/scripts/backup-home-server.sh` |
| Operação (guarda do NVR) | `scripts/lightnvr-storage-guard.sh` | `/opt/scripts/lightnvr-storage-guard.sh` |
| Operação (validação de boot) | `scripts/postboot-validate.sh` | `/opt/scripts/postboot-validate.sh` |
| Operação (manutenção) | `scripts/pre-maintenance-check.sh` | `/opt/scripts/pre-maintenance-check.sh` |
| Operação (manutenção) | `scripts/post-maintenance-check.sh` | `/opt/scripts/post-maintenance-check.sh` |
| Operação (debug Chromium) | `scripts/cdp-eval.py` | `/opt/scripts/cdp-eval.py` |

Permissões esperadas (espelho do host):

| Arquivo | Modo | Dono |
|---|---|---|
| `homelab-kiosk.service`, `getty-tty1-autologin.conf` (host) | `644` | `root:root` |
| `fluxbox-{apps,init,keys,menu,overlay}`, `home-bash_profile` | `644` | `andreljp:andreljp` |
| `fluxbox-startup` (executado no start) | `755` | `andreljp:andreljp` |
| `home-xinitrc` | `755` | `andreljp:andreljp` |
| `homelab-kiosk`, `homelab-display`, `net-apply-254.sh`, `net-rollback-254.sh`, `homelab-keyless-root.sh` | `755` | `root:root` |
| `homelab-kiosk-x11` | `775` | `root:root` |
| `scripts/backup-home-server.sh` | `700` | `root:root` |
| `scripts/lightnvr-storage-guard.sh`, `scripts/pre-maintenance-check.sh`, `scripts/post-maintenance-check.sh` | `750` | `root:root` |
| `scripts/postboot-validate.sh`, `scripts/cdp-eval.py` | `755` | `root:root` |

> Dotfiles do kiosk em `/home/andreljp/` são de `andreljp:andreljp` (o
> instalador usa `chown -R andreljp:andreljp`); units e scripts em `/etc` e
> `/usr/local` são de `root:root`. O `install` fixa `644` no grupo Fluxbox,
> mas arquivos editados no host podem ficar `664` conforme o `umask`.

## Instalar (host novo / rebuild)

```bash
# kiosk — units e dotfiles
install -m 644 -D host/kiosk/homelab-kiosk.service /etc/systemd/system/homelab-kiosk.service
install -m 644 -D host/kiosk/getty-tty1-autologin.conf \
    /etc/systemd/system/getty@tty1.service.d/autologin.conf
install -m 755 -D host/kiosk/home-xinitrc /home/andreljp/.xinitrc
install -m 644 -D host/kiosk/home-bash_profile /home/andreljp/.bash_profile
for f in apps init keys menu overlay; do
  install -m 644 -D "host/kiosk/fluxbox-$f" "/home/andreljp/.fluxbox/$f"
done
install -m 755 -D host/kiosk/fluxbox-startup /home/andreljp/.fluxbox/startup
chown -R andreljp:andreljp /home/andreljp/.xinitrc /home/andreljp/.bash_profile /home/andreljp/.fluxbox

# kiosk — binários/scripts
install -m 755 -D host/bin/homelab-kiosk  /usr/local/bin/homelab-kiosk
install -m 755 -D host/bin/homelab-display /usr/local/bin/homelab-display
install -m 775 -D host/sbin/homelab-kiosk-x11 /usr/local/sbin/homelab-kiosk-x11
for link in 180 270 90 extend hdmi mirror normal notebook; do
  ln -sfn homelab-display "/usr/local/bin/homelab-display-$link"
done

# scripts de rede / boot (ferramentas de manutenção — NÃO executar no boot)
install -m 755 host/sbin/net-apply-254.sh /usr/local/sbin/net-apply-254.sh
install -m 755 host/sbin/net-rollback-254.sh /usr/local/sbin/net-rollback-254.sh
install -m 755 host/sbin/homelab-keyless-root.sh /usr/local/sbin/homelab-keyless-root.sh

# scripts de operação em /opt/scripts (backup, guarda do NVR, boot, manutenção)
install -d -m 700 /opt/scripts
install -m 700 host/scripts/backup-home-server.sh /opt/scripts/backup-home-server.sh
install -m 750 host/scripts/lightnvr-storage-guard.sh /opt/scripts/lightnvr-storage-guard.sh
install -m 750 host/scripts/pre-maintenance-check.sh /opt/scripts/pre-maintenance-check.sh
install -m 750 host/scripts/post-maintenance-check.sh /opt/scripts/post-maintenance-check.sh
install -m 755 host/scripts/postboot-validate.sh /opt/scripts/postboot-validate.sh
install -m 755 host/scripts/cdp-eval.py /opt/scripts/cdp-eval.py

systemctl daemon-reload
systemctl enable homelab-kiosk.service     # opcional: o autologin na tty1 já sobe o X
```

> **Nota de segurança:** o perfil do Chromium do kiosk
> (`/home/andreljp/.config/chromium-kiosk/`) **NÃO é versionado** — contém
> cookies/credenciais (BasicAuth) e a ordem das câmeras no `localStorage`
> (`SERVICES.md` §Console local). Após um rebuild, os passos **manuais**
> são: re-login nos serviços protegidos e reordenar a grade (4×4). O CA do
> host (`/usr/local/share/ca-certificates/home.arpa.crt`) também não está aqui:
> é **derivável** de `/opt/docker/certs/local/home.arpa.crt` (restic + legado)
> com `install + update-ca-certificates`.

## Verificar sincronia host ↔ repo

```bash
cmp host/kiosk/homelab-kiosk.service /etc/systemd/system/homelab-kiosk.service
cmp host/kiosk/getty-tty1-autologin.conf /etc/systemd/system/getty@tty1.service.d/autologin.conf
cmp host/bin/homelab-kiosk /usr/local/bin/homelab-kiosk
cmp host/sbin/homelab-kiosk-x11 /usr/local/sbin/homelab-kiosk-x11
cmp host/sbin/net-apply-254.sh /usr/local/sbin/net-apply-254.sh
# scripts de operação em /opt/scripts
for f in backup-home-server.sh lightnvr-storage-guard.sh postboot-validate.sh \
         pre-maintenance-check.sh post-maintenance-check.sh cdp-eval.py; do
  cmp "host/scripts/$f" "/opt/scripts/$f" && echo "OK $f"
done
# ...mesmo padrão para os demais (ver lista acima)
```

## Notas operacionais (do host inspecionado 2026-10-07)

- O caminho normal do boot é: autologin `getty@tty1` → `~/.bash_profile` →
  `startx` → `~/.xinitrc` → `startfluxbox` → `~/.fluxbox/startup` →
  `homelab-kiosk` (Chromium). A unit `homelab-kiosk.service` é **alternativa**
  (sobe `homelab-kiosk-x11` se o X não estiver ativo em `:0`); fica
  `disabled`.
- `homelab-display-{180,270,90,extend,hdmi,mirror,normal,notebook}` são
  **symlinks** para `homelab-display` (ADR-019) — o instalador os recria.
- `~/.fluxbox/group` e `~/.fluxbox/styles` estão vazios/regeneráveis ⇒ não
  versionados.
- `net-apply-254.sh` ainda referencia um `net-rollback.timer` que **não existe**
  no host (`systemctl status` → not-found). A guarda atual é a chamada direta a
  `net-rollback-254.sh` no próprio script (comandos `systemctl stop` são
  tolerantes a ausência). Registrar como ponto a decidir na próxima revisão de
  rede (o spec não autoriza alteração de rede nesta etapa).
- `homelab-keyless-root.sh` é **ferramenta interativa** (lê a senha LUKS em
  runtime, nunca em log/arquivo) — **nunca** executar automaticamente; só com
  intenção explícita (substituir o prompt de senha por keyfile no initramfs).

## Rastreabilidade

- Criado na **Etapa 31.4** (`CHANGELOG.md`) para fechar as lacunas F2 (kiosk) e
  F2-scripts (`/usr/local/sbin`) da Etapa 31.3: antes **NENHUMA** fonte de
  recuperação; agora **Git** (`host/`) como fonte declarativa, com instalação
  verificável. O procedimento de instalação em host/vM nova permanece **NÃO
  TESTADO** de ponta a ponta (ver `REBUILD.md` §Nível de comprovação).
- Units do `backup-restic` continuam em `systemd/` (Etapa 31.1) — este
  diretório cobre o **restante** do estado do host.
- **2026-12-08:** `host/scripts/` fecha a lacuna de `/opt/scripts`
  (`backup-home-server.sh`, `lightnvr-storage-guard.sh`,
  `postboot-validate.sh`, `pre-/post-maintenance-check.sh`, `cdp-eval.py`) —
  sem secrets, com paridade por `cmp`. As units que os chamam
  (`homelab-health`, `lightnvr-storage-guard`, `postboot-validate`,
  `homelab-firewall`) estão em `systemd/`.