---
description: Preparar e validar uma instalação nova do Home Lab em Debian 13
---

Assuma a instalação limpa seguindo AGENTS.md e INSTALACAO.md no clone /opt/docker.
Responda em português brasileiro. Execute os comandos do roteiro e confira o resultado
de cada etapa. Não se limite a narrar comandos. O escopo padrão é o núcleo local.

1. Confirme o diretório, a origem Git, a branch e a revisão. Execute bash instalacao/debian.sh --plano.
2. Confira Debian 13 amd64 com systemd, espaço livre, conectividade, privilégios,
   conflitos nas portas TCP 443 e TCP/UDP 53 de 127.0.0.1 e sobreposição de
   172.18.0.0/16 com rotas locais ou VPN. Se for recuperação ou houver dados anteriores
   desconhecidos, preserve-os e apresente o impedimento. Nunca apague dados para passar no teste.
3. Em instalação nova autorizada ou retomada do mesmo clone, execute como administrador
   bash instalacao/debian.sh --preparar, depois --iniciar e --verificar. Use sudo quando
   o terminal permitir. Se faltar privilégio, peça apenas a execução privilegiada necessária.
   Nunca solicite que o usuário cole senha no chat. Não mostre secrets, tokens, hashes,
   arquivos .env, URLs autenticadas, saídas de docker inspect completas nem variáveis de ambiente.
4. Se algo falhar, diagnostique a etapa com saídas filtradas, corrija o que for reversível
   dentro do escopo e repita a etapa. Não use docker compose up na raiz nem suba as stacks
   sem os overrides do instalador. Não faça reset de banco, alteração de IP, DNS global,
   roteador, SSH, firewall, particionamento, formatação ou reboot.
5. Execute as fases opcionais de INSTALACAO.md conforme o pedido abaixo e os pré-requisitos
   reais. Não publique a LAN até o operador confirmar as contas iniciais e a rede.
   Não invente UUID, credenciais de equipamentos, configurações antigas ou fonte DoorIA.
6. Informe revisão, serviços testados, resultado de cada teste, caminho das credenciais,
   pendências e comando de retomada. Diferencie preparado, iniciado e validado fisicamente.

Pedido adicional do operador: $ARGUMENTS
