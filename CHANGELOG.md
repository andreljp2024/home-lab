## 2026-12-15 — Corrigido estado documental do SSH (A2)

- `AGENTS.md` e `README-DOCUMENTATION.md` indicavam A2 concluído/resolvido, mas `PasswordAuthentication yes` segue ativo em LAN/VPN, `/home/andreljp/.ssh/authorized_keys` está vazio e `/root/.ssh/id_ed25519_admin` (privada) está no host. Corrigido para pendente, alinhado a `SECURITY.md`, `RESILIENCE.md` e ADR-020.

## 2026-12-15 — Retenção do restic por host entre mudanças de paths

- `restic forget` passa a usar `--group-by host`: o agrupamento padrão (`host,paths`) criava um grupo novo a cada mudança histórica do conjunto de paths, então snapshots antigos nunca expiravam. Em produção isso acumulou 35 snapshots / 14 GB; com a correção a retenção 7d/4w/3m passou a valer para o host (11 snapshots / 7,3 GB, `restic check` OK).
- Comandos de diagnóstico não devem fechar o pipe antes do fim de um `restic` (ex.: `grep -mN`), pois o SIGPIPE deixa lock obsoleto no repositório.

## 2026-12-13 — Teste integrado do núcleo local

- O CI executa as mesmas funções de inicialização e verificação do instalador em uma VM descartável, separadamente do preparo Debian.

## 2026-12-13 — Instalação limpa com OpenCode

- Comando de projeto, preparação para Debian 13, credenciais locais, certificados e rede proxy.
- Núcleo local, abertura separada da LAN, automação e arquivos opcionais. Testes de retomada e das portas publicadas.

## 2026-12-13 — Recuperação da instalação Epson

- A fila é criada depois de validar o scanner e o painel. O instalador bloqueia tentativas simultâneas e preserva instalações existentes.
- Reversão automática das etapas iniciadas, com seis testes em ambiente simulado e orientação para recuperar uma fila parcialmente criada.

## 2026-12-13 — Epson L3110 USB na LAN

- Integração de homologação com CUPS, SANE, Avahi, AirSane e Scanservjs 3.3.0 por digest.
- DNS, Homepage, Traefik, monitoramento, testes e procedimento de reversão. Aceite físico pendente.

## 2026-12-13 — Documentação de homologação

- README e índice reorganizados por serviço e tarefa, com acesso ao CI e ao painel Fail2Ban.
- Inventário, dependências, monitoramento e checklist pós-reinício alinhados ao AdGuard Home.
- Runbook com verificação de DNS, gravações e gateway no Debian. Separação entre testes de laboratório e estado observado no servidor.

## 2026-12-13 — Validação conjunta das stacks

- Verificação de portas publicadas, nomes duplicados, montagens do repositório e cobertura do monitoramento.

## 2026-12-13 — Pré-validação do DoorIA

- Validação offline por Git bundle e conferência opcional do clone com patches antes do build.
- Testes de divergência, pacote inválido e tag com o mesmo nome da revisão.

## 2026-12-13 — Correções da auditoria

- Backup do Home Assistant com cópia SQLite única e publicação atômica.
- Cloudreve e MikroDash recusam bancos sem tabelas antes da publicação e do Restic.
- Monitoramento de DNS, HTTP, saúde dos containers, gateway e coleta do Fail2Ban.
- Compilação e desenvolvimento com TypeScript estrito e validação das 13 stacks no CI.

## 2026-12-13 — Diagnóstico do painel Fail2Ban

- Conferência antes e depois da ativação no Debian, estado sem jails e teste de navegador no CI.

## 2026-12-13 — Painel Fail2Ban

- Painel web administrativo em /fail2ban/, API de leitura e coletor local sem divulgação de IPs.
- Estados parcial e indisponível, contadores por jail e filtro por nome. Ativação em stacks/FAIL2BAN.md.

## 2026-12-13 — Backup do PostgreSQL em Docker

- Rejeição de dumps sem tabelas públicas antes da publicação.
- Teste isolado com a imagem do Compose, dump truncado e preservação da cópia anterior.

## 2026-12-13 — Restauração PostgreSQL do DoorIA

- Rejeição de esquemas sem tabelas, restauração transacional e contagem na mesma fotografia do dump.
- Ensaio isolado com escrita concorrente no PostgreSQL 16 incluído no CI.

## 2026-12-13 — Correções da auditoria de homologação

- Validação de conteúdo dos snapshots LightNVR e UUID real da montagem.
- Alertas Restic, retomada do AdGuard Home e catálogo de consultas autorizadas da MaIA.
- Testes isolados de restauração e regressão. Ver VALIDACAO.md.

## 2026-12-13 — LightNVR 0.51.0 em homologação

- Imagem oficial por digest, validação do Compose no CI e procedimento de recuperação em stacks/lightnvr/README.md. Host ainda não atualizado.

## 2026-12-13 — Conferência antes da troca de DNS

- Comparação com dns.hosts, bloqueio de execução concorrente e teste de resolução após reversão.
- Modo --conferir para validar a preparação mantendo o Pi-hole em execução.

## 2026-12-13 — AdGuard Home

- Substituição do stack Pi-hole pela versão v1.0.2 fixada por digest. Importador, reversão e testes locais.
- Integração com Homepage, Traefik, quiosque, manutenção, Uptime Kuma e Restic. Ativação no host pendente.

## 2026-12-13 — Verificações de backup e instalação

- Conferência de três snapshots adicionais, retenção após verificação e rejeição de marca futura do LightNVR.
- Validação da base externa do DoorIA em diretório temporário e sete testes de backup.

## 2026-12-13 — Gateway independente em homologação

- Login configurável, sessões revogáveis e prontidão local.
- Tratamento de falhas do NineRouter e revisão dos indicadores de consulta.
- Testes isolados, integração contínua e exclusão de node_modules do Git.
- Escopo e pendências em VALIDACAO.md. Registros históricos sobre o host
  não representam validação da versão atual.

## [Produção Auditada] — 2026-12-10 — DoorIA homologação finalizada

- **Status:** 19/19 containers `healthy`; `NODE_ENV=production` validado com 18 tabelas PostgreSQL conectadas; todos os health checks `/api/v1/health/ready` PASS.
- **JWT/RBAC/Policy Engine:** implementado com HS256, roles `super_admin|admin_sistema|admin_condominio|sindico|morador|operador`; ferramentas read-only (`system.health`, `fail2ban.status`, `asterisk.status`, `lightnvr.cameras`, `mikrotik.health`); Policy Engine bloqueia ACIONAR_RELE/DESBLOQUEAR_PORTAS/ABRIR_GARAGEM/ACIONAR_ALARME com aprovação humana determinística.
- **SSH:** `PasswordAuthentication yes` em LAN/VPN via `Match Address` blocks (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `10.87.66.0/24`); chave `ed25519` obrigatória para WAN.
- **NineRouter:** API key migrada para `NINEROUTER_API_KEY` env var; fallback ativo em API 401.
- **Backups:** restic local cifrado com 30 snapshots, integrity check PASS; restrição bloqueada A1 (backup off-site sem destino autorizado).
- **XPE Go-live:** pendente — credenciais `CONDO_*` e `XPE_RTSP_PASSWORD` ainda não preenchidos em `secrets/dooria/app.env`.
- **Acesso WAN:** postura mantida LAN-only sem WAN (ADR-028); túnel Cloudflare `home.ai.slz.br` rejeitado por risco crítico.
- **Docs:** `SECURITY-AUDIT.md`, `FINAL-HOMOLOGATION-REPORT.md`, `PRODUCTION-READINESS.md`, `TEST-EVIDENCE.md`, `INTEGRATION-MATRIX.md`, `RESILIENCE-AUDIT.md`, `AUDIT-REPORT.md` — todas as fases do prompt2 finalizadas e sincronizadas no Git.

## [Bloqueado — A1] — 2026-12-10 — Backup off-site

- **Status:** restic local cifrado validado (30 snapshots, integrity check PASS); **falta destino off-site** real (não há credenciais/serviço autorizado). Recomendação em `backups/PLANO-EVOLUCAO.md`; nível de comprovação inexistente. Bloqueia evolução para produção "off-site 3-2-1 completo".

## [Bloqueado — A3] — 2026-12-10 — Acesso remoto externo (WAN)

- **Status:** postura **LAN-only, sem WAN** mantida (ADR-028). Túnel Cloudflare `home.ai.slz.br` rejeitado por risco crítico de segurança física (portaria, fechaduras, PIN de encomendas, convites QR, CFTV na internet pública). Caminho suportado: VPN (Etapa 08) — necessário novo ADR autorizando exposição WAN.

## [Concluído — SPIT 1-2] — 2026-12-10

- **SPIT 1:** Backend (`server.ts`), build TS, JWT/Hs256, RBAC (6 roles), Policy Engine, tool registry inicial.
- **SPIT 2:** Tool Registry expandido (5 ferramentas read-only); `toolCallsExecuted` retorno real na MaIA; testes de integração passando.