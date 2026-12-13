# Migração para AdGuard Home

Execute no Debian durante uma janela de manutenção com acesso local.
A troca interrompe o DNS por alguns instantes. Preserve os dados antigos,
o Compose anterior, os arquivos Traefik e uma cópia de /etc/hosts fora da
árvore atual. Confirme backup recuperável, IP 192.168.18.254 na LAN, rede
Docker proxy, Docker Compose com --wait, dig, curl, flock e Python 3.11 ou superior
com python3-bcrypt e python3-yaml. O procedimento pressupõe que o Pi-hole
está rodando com restart unless-stopped e sem um serviço externo que o recrie.

## Preparação

No host, com a nova árvore em /opt/docker, execute como root.

```bash
cd /opt/docker/stacks/adguardhome
python3 preparar.py --importar /opt/docker/data/pihole/config/pihole.toml
```

Defina uma senha exclusiva para admin. A configuração usa bcrypt e não é
sobrescrita pelo gerador. Confira as reescritas em
`/opt/docker/data/adguardhome/conf/AdGuardHome.yaml` sem publicar o conteúdo.
A origem é dns.hosts. O registro do quiosque deve ficar fora do DNS.
Os nomes antigos do painel importados continuam resolvendo até sua remoção
manual, sem rota web antiga. Listas personalizadas, grupos, regras dnsmasq,
reservas DHCP, CNAMEs e histórico não são convertidos. Revise e replique
as exceções necessárias antes da troca. Há um filtro padrão AdGuard.
Apenas para instalação nova, use --novo em vez de --importar e cadastre os
registros dos dispositivos antes de subir com docker compose up -d --wait.

## Conferência antes da parada

Após preparar o YAML, execute no diretório do stack como root.

```bash
bash migrar.sh --conferir
```

O comando baixa a imagem e executa a validação em container temporário.
Mantém o Pi-hole ativo e verifica a resolução de home.home.arpa por TCP e UDP.
Compara os nomes e endereços de dns.hosts com as reescritas ativas. Corrija
divergências no YAML preservando o original. Para repetir apenas a comparação,
sem Docker, use o comando de importação acima acrescentando --conferir.
A opção --ativar repete as verificações. Ambas usam o mesmo bloqueio
para impedir execuções simultâneas.

## Ativação e verificação

Remova da implantação a antiga configuração dinâmica pihole-redirect.yml.
Inclua adguard.home.arpa na linha 127.0.0.1 do /etc/hosts do quiosque.
Não altere o DNS global. Publique o menu e os scripts de manutenção atualizados.

```bash
cd /opt/docker/stacks/adguardhome
bash migrar.sh --ativar
```

O script valida a imagem e o YAML antes da parada. Após parar o Pi-hole,
falhas de inicialização, DNS ou acesso ao login acionam tentativa de reversão.
A reversão consulta home.home.arpa via UDP e TCP após religar o Pi-hole. O script retorna erro mesmo quando a recuperação funciona, pois a migração falhou. O teste local com curl -k não valida confiança TLS. Confira o certificado
no navegador. Em um cliente LAN consulte home.home.arpa e um domínio público
via 192.168.18.254. Entre em https://adguard.home.arpa e confira os filtros,
consultas e PTR da LAN via 192.168.18.1. A porta 3000 é interna à rede proxy.
O secundário público do DHCP pode contornar a filtragem e não conhece a zona local.
Nenhuma mudança automática no roteador, firewall ou DHCP.

Em Uptime Kuma existente, edite o monitor Pi-hole DNS para AdGuard Home DNS,
servidor adguardhome, porta 53 e nome home.home.arpa. Isso preserva o histórico.
O bootstrap atualizado serve para instalações novas. Execute
/opt/docker/monitoring/health-check.sh e confirme o backup das pastas conf e work.
Se o host possui rotinas externas referenciando o Compose antigo, atualize-as.

## Reversão

```bash
cd /opt/docker/stacks/adguardhome
docker compose stop adguardhome
docker start pihole
dig @192.168.18.254 home.home.arpa A +short
```

Restaure a revisão anterior do projeto, as configurações dinâmicas, monitor,
menu e /etc/hosts. Mantenha os dois diretórios de dados separados.

### Repetir uma tentativa

Após corrigir a causa da falha e confirmar o Pi-hole ativo, execute novamente
`bash migrar.sh --conferir`. Um container adguardhome em estado exited só
é aceito se o ID coincidir com o serviço do próprio projeto Compose. Um
container ativo ou de outro projeto interrompe a operação antes da troca.
