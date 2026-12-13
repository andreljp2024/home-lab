# Painel local do Fail2Ban

O gateway da raiz serve /fail2ban/ e GET /api/v1/fail2ban/status.
O navegador exige uma conta administrativa do gateway. O coletor local usa
fail2ban-client status e consultas de leitura por jail. Somente os nomes,
contadores e horário são gravados em /run/homelab-fail2ban/status.json.
A MaIA mantém sua consulta agregada conforme a política do gateway.

## Ativação no Debian

Use o checkout de homologação em /opt/docker. Confirme primeiro que
/usr/bin/fail2ban-client status funciona como root, que Node 24 está no
PATH do systemd, que Python 3 está instalado e que 127.0.0.1:3000 está livre.
Se o gateway já estiver ativo, use o serviço existente com acesso ao grupo
homelab-monitor em vez de iniciar uma segunda instância.

Prepare o código com npm ci --ignore-scripts e npm run build.
Como administrador, crie /opt/docker/secrets/gateway.env com permissão 600,
HOST=127.0.0.1, PORT=3000 e GATEWAY_ADMIN_PASSWORD definido com uma senha
forte e exclusiva. Não cole a senha no histórico do terminal.
Não coloque o arquivo no Git. Restrinja a escrita dos scripts executados
pelo systemd ao administrador. Os arquivos públicos do painel e do servidor
devem ser legíveis pelo usuário dinâmico do gateway.

```bash
cd /opt/docker
getent group homelab-monitor >/dev/null || groupadd --system homelab-monitor
install -m 644 systemd/homelab-fail2ban.{service,timer} systemd/homelab-gateway.service /etc/systemd/system/
systemctl daemon-reload
systemctl start homelab-fail2ban.service
systemctl enable --now homelab-fail2ban.timer homelab-gateway.service
systemctl status homelab-fail2ban.timer homelab-gateway.service --no-pager
```

No Debian abra http://127.0.0.1:3000/fail2ban/ com o usuário admin.
Para outro computador, use um túnel com a conta SSH já autorizada.
Exemplo no PowerShell, substituindo o usuário pelo da sua conexão.

```powershell
ssh -N -L 13000:127.0.0.1:3000 usuario@192.168.18.254
```

Mantenha o terminal aberto e use http://127.0.0.1:13000/fail2ban/ no PC.
Não abra a porta de administração na WAN. A interface independente usa
seu próprio login. O componente React aponta para a mesma origem e exige
que a aplicação completa seja recompilada e encaminhe também as rotas
do gateway. Os artefatos antigos em dist não foram recompilados.

## Leitura e diagnóstico

A coleta ocorre a cada 30 segundos. Depois de 90 segundos sem dados válidos
a API retorna 503 e o painel oculta os números. Campos ausentes aparecem
como traço. Os totais são contadores do Fail2Ban e podem reiniciar com o
serviço. Consulte journalctl -u homelab-fail2ban.service -n 30 para diagnosticar
falhas. O painel não altera jails, desbloqueia endereços nem instala o Fail2Ban.
Para desativar somente esta instalação, pare e desabilite homelab-fail2ban.timer
e homelab-gateway.service. Não interrompa o serviço fail2ban.
