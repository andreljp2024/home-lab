# Epson EcoTank L3110 USB na LAN

Implementação de homologação para o Debian 13 em `192.168.18.254`.
A impressora precisa estar ligada por USB **ao servidor**. O CUPS recebe
trabalhos IPP. O AirSane usa o backend epson2 do SANE e publica o primeiro
scanner em eSCL. O Scanservjs 3.3.0 acessa esse endpoint pela rede Docker,
sem mapear USB e sem publicar portas no host.

| Finalidade | Endereço |
|---|---|
| Impressão | `ipp://print.home.arpa:631/printers/Epson_L3110` |
| Fila no navegador | `http://print.home.arpa:631/printers/Epson_L3110` |
| Digitalização web | `https://scanner.home.arpa/` com a conta da Homepage |
| Scanner eSCL | `http://192.168.18.254:8090/eSCL` |
| Administração local | `http://localhost:631/admin` no Debian |

## Antes de ativar

- Use somente em LAN confiável. IPP e eSCL diretos usam a rede local sem login
  individual ou garantia de criptografia. O eSCL também aceita a rede Docker
  proxy `172.18.0.0/16`. A autenticação do Traefik protege apenas a interface web.
  Não encaminhe portas para a internet. Verifique as políticas do host e a
  descoberta mDNS na LAN. A automação não altera o firewall.
- O painel compartilha documentos entre usuários autorizados. Baixe e exclua
  cada arquivo após o uso. Os arquivos do painel ficam em memória temporária
  de 256 MiB e desaparecem quando o container para. Evite trabalhos simultâneos.
- Confira se o servidor tem apenas a L3110 como scanner. O AirSane pode
  anunciar outros scanners locais. Não prossiga se houver outro dispositivo.
- No AdGuard Home já instalado, adicione as reescritas `print.home.arpa` e
  `scanner.home.arpa` para `192.168.18.254`. O gerador já as inclui para novas
  instalações. Não refaça a migração do DNS. Confira o certificado do Traefik,
  o middleware homepage-auth e a rede proxy. Atualize o arquivo de serviços da
  Homepage a partir do Git se o host usa uma cópia separada.

## Preparação do host

Em uma instalação nova do CUPS, como administrador do Debian, instale os
pacotes abaixo. Se já houver filas ou ACLs personalizadas, preserve-as e
revise a proposta gerada por `preparar-cups.py` antes de qualquer mudança.

```bash
apt-get install cups cups-client printer-driver-escpr sane-utils avahi-daemon usbutils curl \
  libsane-dev libjpeg-dev libpng-dev libavahi-client-dev libusb-1.0-0-dev cmake g++ make
systemctl enable --now cups avahi-daemon
cd /opt/docker/stacks/epson
bash fila.sh --verificar
```

O diagnóstico exige USB `04b8:1142`, uma URI correspondente, um driver
ESC/P-R da L3110 e reconhecimento pelo usuário saned. Se falhar, confira
`lsusb`, `lpinfo -v`, `lpinfo -m | grep -i L3110` e `runuser -u saned -- scanimage -L`.
Não compartilhe as saídas sem remover números de série.

Compile o [AirSane](https://github.com/SimulPiscator/AirSane/releases/tag/v0.4.16)
como usuário comum, em diretório novo. Use sudo somente para instalar.
Este procedimento pressupõe que ainda não existe outra instalação do AirSane.

```bash
(
  set -eu
  cd "$(mktemp -d)"
  curl -fLsS https://codeload.github.com/SimulPiscator/AirSane/tar.gz/refs/tags/v0.4.16 -o air.tgz
  echo '98debd9ae88561b0604cf0b8932feea5e5d1a3f02f84aa1a1bcd09becda56d73  air.tgz' | sha256sum -c -
  tar xzf air.tgz
  cmake -S AirSane-0.4.16 -B build
  cmake --build build -j2
  sudo cmake --install build
  sudo systemctl daemon-reload
)
```

## Ativação inicial e aceite

No Debian, como root, execute `bash /opt/docker/stacks/epson/ativar.sh --aplicar`.
O script exige a rede e o IP previstos, verifica o USB e baixa a imagem antes
de editar os arquivos. Anote o diretório de backup impresso. O procedimento
reinicia o CUPS, cria a fila compartilhada, inicia o AirSane e só sobe o painel
após identificar a L3110. Uma interrupção pode deixar mudanças parciais.

1. Confira a fila com `lpstat -p Epson_L3110 -a Epson_L3110`. Em outro PC,
   adicione a impressora pelo endereço IPP da tabela. Se a descoberta falhar,
   use o endereço manual. Imprima uma página de teste A4.
2. Coloque uma folha sem dados privados no vidro. No navegador de outro PC,
   acesse o painel, digitalize em PDF e confira o arquivo. Apague o teste.
3. Teste um aplicativo eSCL e confirme que o scanner reaparece após reconectar o cabo.
4. No Uptime Kuma, adicione manualmente um monitor HTTP interno para
   `http://scanservjs:8080/` na rede proxy. O monitor do host verifica também
   a fila, a presença do modelo no AirSane e a proteção HTTP 401 do painel.
   A stack completa passa a ter 20 containers. Até ativar a Epson, espere
   avisos de ausência e use `EXPECTED_CONTAINERS=19 bash scripts/audit-pos-reboot.sh`
   na raiz do projeto para ajustar apenas a contagem.

## Reversão

Em uma janela sem trabalhos pendentes, baixe os documentos que deseja manter.
Execute somente para uma fila criada nesta ativação. Use o caminho exato
registrado pelo instalador, sem selecionar automaticamente o backup mais novo.

```bash
cd /opt/docker/stacks/epson
copia=/var/backups/epson-SUBSTITUIR
(
  set -eu
  for f in cupsd.conf airsane access.conf; do test -s "$copia/$f"; done
  docker compose down
  systemctl disable --now airsaned.service
  if lpstat -p Epson_L3110 >/dev/null 2>&1; then lpadmin -x Epson_L3110; fi
  cp -a "$copia/cupsd.conf" /etc/cups/cupsd.conf
  cp -a "$copia/airsane" /etc/default/airsane
  cp -a "$copia/access.conf" /etc/airsane/access.conf
  cupsd -t
  systemctl restart cups
)
```

Reverta os registros DNS, atalhos e monitores adicionados exclusivamente
para a Epson. Os pacotes ficam instalados. Confira o estado anterior de
CUPS e Avahi antes de desativar qualquer serviço compartilhado.
