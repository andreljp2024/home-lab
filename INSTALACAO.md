# Instalação limpa com OpenCode

**Destino:** Debian 13 amd64 com systemd, internet, OpenCode configurado e
acesso administrativo. A preparação instala os utilitários e o Docker dos
repositórios do Debian. O projeto usa um único servidor em `/opt/docker`.
Uma instalação nova começa vazia. Para recuperar câmeras, automações, usuários
ou arquivos antigos, leia [Reconstrução](REBUILD.md) antes de prosseguir.

## 1. Primeiro pedido ao OpenCode

Abra o OpenCode em um diretório vazio e envie este texto. O Git pode estar ausente.
Se o repositório for privado, autentique o Git no terminal do servidor antes do clone.

> Prepare o Home Lab em um Debian 13 limpo. Verifique o sistema e se /opt/docker está livre.
> Como administrador, instale git e ca-certificates com apt-get update e
> apt-get install --no-remove -y git ca-certificates. Clone a branch
> fix/gateway-homologacao de https://github.com/andreljp2024/home-lab.git
> em /opt/docker como root. Se o caminho já existir, não sobrescreva nem apague nada.
> Confira a origem e o commit, leia AGENTS.md, INSTALACAO.md e
> .opencode/commands/instalar-homelab.md. Execute o roteiro desse comando
> até validar o núcleo local. Preserve a rede e os discos. Não exiba segredos.

Para carregar o comando do projeto em uma nova sessão, abra o terminal em
`/opt/docker`, execute `opencode` e digite **`/instalar-homelab`**.
O OpenCode coordena a execução. Os scripts usam privilégio administrativo.
Não é preciso instalar Node.js, Docker, Python ou o software da Epson à mão
para iniciar o núcleo. O acesso administrativo pode exigir `su -` quando
o Debian não tiver sudo. Nunca entregue senhas ao modelo.

## 2. Etapas executadas pelo agente

Na raiz do clone, execute uma etapa por vez. Pare no primeiro erro.

```bash
cd /opt/docker
bash instalacao/debian.sh --plano
bash instalacao/debian.sh --preparar
bash instalacao/debian.sh --iniciar
bash instalacao/debian.sh --verificar
```

| Etapa | Resultado esperado |
|---|---|
| `--plano` | Exibe sistema, espaço, interfaces e portas. Não altera o host. |
| `--preparar` | Instala dependências, ativa Docker, valida os 14 manifestos, prepara TLS, senhas, AdGuard Home e a rede proxy. Não publica os aplicativos. |
| `--iniciar` | Inicia Traefik, painel Traefik, Homepage, Uptime Kuma e AdGuard Home. Apenas 443/TCP e 53/TCP+UDP em 127.0.0.1. |
| `--verificar` | Confere os cinco containers, as respostas HTTPS 401 de Homepage e Traefik e as consultas DNS locais por TCP e UDP. |
| `--local` | Reaplica os limites de loopback à borda e ao DNS. Interrompe o acesso dos clientes LAN ao DNS deste host. |

O primeiro preparo recusa dados anteriores, Docker instalado com estado local
e clones modificados. O diretório `/var/lib/homelab-instalacao` identifica o
clone e registra as etapas concluídas em `historico`. Após interrupção, repita
a etapa que falhou no mesmo clone. A geração preserva arquivos existentes.
Se a chave TLS estiver incompleta ou os hashes divergirem, investigue antes
de tentar novamente. Não apague os marcadores nem use comandos de limpeza.

**Atenção:** os arquivos Compose originais também atendem o servidor antigo.
Use o orquestrador para recriar Traefik, AdGuard Home e Homepage. Um
`docker compose up` isolado nessas pastas pode publicar portas adicionais ou
restaurar o grupo de socket antigo. O Docker gerencia regras de rede próprias
ao iniciar. O roteiro não aplica o firewall legado.

## 3. Acesso e contas

O usuário inicial de Homepage, Traefik, ESPHome e AdGuard é `admin`.
As respectivas senhas ficam em `/opt/docker/secrets/inicial/` nos arquivos
`homepage.txt`, `traefik.txt`, `esphome.txt` e `adguard.txt`. Consulte-os apenas
no terminal privado do administrador. Guarde as credenciais e o backup
criptografado fora do servidor. O gateway tem seu próprio `secrets/gateway.env`.

Para a configuração inicial, no navegador do próprio servidor use resolução
local dos nomes abaixo para `127.0.0.1`. Em servidor sem interface gráfica,
use um túnel SSH autorizado a partir da estação administrativa, por exemplo
`ssh -N -L 127.0.0.1:443:127.0.0.1:443 usuario@IP_ATUAL` se a estação puder
abrir a porta 443. Configure os nomes temporariamente no arquivo hosts
**da estação** e remova-os ao terminar. Não mude o DNS do Debian.
Confira a impressão digital do certificado local antes de confiar nele.

```bash
openssl x509 -in /opt/docker/certs/local/home.arpa.crt -noout -fingerprint -sha256
```

- Abra `https://home.home.arpa`, `https://traefik.homelab.local` e `https://adguard.home.arpa`.
- Crie o primeiro administrador de `https://uptime.home.arpa`. O monitoramento precisa ser cadastrado.
- Os atalhos do painel representam o projeto completo. Serviços opcionais ficam indisponíveis até sua ativação.

## 4. Expansão por etapas

Peça ao OpenCode cada módulo necessário. Comece em modo local e conclua os
cadastros administrativos antes de liberar a LAN.

| Módulo | Execução ou dependência |
|---|---|
| Automação | `bash instalacao/debian.sh --automacao` prepara MQTT e inicia Mosquitto, Home Assistant e ESPHome. Cadastre o administrador em `ha.home.arpa`. Use `mosquitto:1883`, usuário `ha`, segredo em `secrets/mosquitto/ha_pass.txt` e tópicos `homeassistant/#` e `homelab/#`. |
| Cloudreve | `bash instalacao/debian.sh --arquivos`. Conclua o primeiro cadastro em `drive.home.arpa` conforme o [guia](docs/services/cloudreve/INSTALL.md). |
| Fail2Ban e gateway | [Ativação local](stacks/FAIL2BAN.md). Requer Node 24, npm, serviço Fail2Ban funcional e jails configuradas. Preserve o arquivo gerado. Não altere o SSH automaticamente. |
| Impressão e scanner | Após confirmar a LAN e o USB, use a [instalação Epson](stacks/epson/README.md). CUPS e AirSane possuem portas próprias. |
| LightNVR | [Guia do NVR](stacks/lightnvr/README.md). Confirme o disco montado pelo UUID real, a configuração e o guardião antes de iniciar gravações. |
| MikroDash e Nasnet | Confira os destinos reais e credenciais nos guias de [MikroDash](stacks/management/mikrodash/README.md) e [Nasnet](stacks/management/nasnet-panel/README.md). Não reutilize endereços históricos sem validação. |
| DoorIA | Exige a base externa em `/opt/dooria`, revisão `68c155a`, patches, credenciais e revisão das portas. Consulte [Validação](VALIDACAO.md). |
| Backups e alertas | Defina destino, retenção, senha do Restic e teste de restauração. Ative apenas timers correspondentes aos serviços presentes. Veja [Backups](backups/README.md). |

Os **20 containers** representam a instalação completa. No perfil parcial
use `--verificar` para o núcleo. Os monitores legados esperam a topologia inteira.

## 5. Liberar a LAN

O projeto usa `192.168.18.254/24` no servidor e `172.18.0.0/16` no Docker.
Confirme ausência de conflitos, reservas DHCP, firewall e nenhuma publicação
na WAN. A rede Docker não pode coincidir com uma VPN ou rota existente.
A etapa abaixo exige confirmação do operador. Execute somente com IP já
configurado e contas iniciais concluídas.

```bash
LIBERAR_LAN=192.168.18.0/24 bash instalacao/debian.sh --lan
```

A borda usa HTTPS em 443 e DNS em 53. As portas 80, 8082 e 8083 ficam
sem publicação neste perfil. O IP de origem é restringido pelo middleware
HTTPS e pela lista de clientes do AdGuard. Não use a migração do Pi-hole
em instalação limpa. De outro computador na LAN, confira os dois protocolos
DNS e o acesso HTTPS antes de mudar DHCP ou DNS dos clientes.

```bash
dig @192.168.18.254 home.home.arpa A +short
dig +tcp @192.168.18.254 scanner.home.arpa A +short
```

Ambos devem retornar `192.168.18.254`. Se precisar voltar ao modo local,
restaure primeiro o DNS anterior dos clientes. A reversão da borda não
desinstala pacotes, apaga volumes ou desabilita serviços opcionais do host.
