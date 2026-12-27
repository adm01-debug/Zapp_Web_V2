# Auditoria técnica — 20 dimensões — 2026-12-25

- **Escopo:** repositório `adm01-debug/Zapp_Web_V2` (código lido em `main` @ `d85cd2f7`; conferência final e publicação sobre `5c74bde0`, um commit depois, só de tela do chat), Supabase de produção `tnnnlkbymytvtqngbbqh`, GitHub (Actions, proteção de branch, alertas) e o projeto do front na Vercel.
- **Método:** re-auditoria sobre a de 28/11/2026. Seis frentes leram o código em paralelo (anexos A a F). Depois veio a conferência ao vivo: `SELECT` no banco de produção, API do GitHub e API da Vercel (anexo G e cabeçalho de cada anexo). Nenhuma escrita em produção. Nenhuma correção foi aplicada: as ações estão no plano.
- **Nota geral ponderada: 6,1 / 10** (28/11: 6,7).
- O roteiro pede "22 dimensões" e descreve 20. As 20 foram avaliadas.
- Este documento substitui `AUDITORIA_TECNICA_20_DIMENSOES_2026-11-28.md`. A versão anterior continua no histórico do git (`git show 5c74bde0:docs/audits/AUDITORIA_TECNICA_20_DIMENSOES_2026-11-28.md`); a comparação está no §7.

> **Repositório público.** Por decisão do dono, o relatório completo fica aqui, incluindo os achados de segurança ainda abertos. Não há valor de segredo nem dado pessoal: só arquivo, linha, contagem e data. O achado de acesso **P0-1** (§1, dimensão 2) deve ser fechado antes de qualquer outra coisa.

## Resumo para decisão

1. **A nota caiu de 6,7 para 6,1, e a maior parte da queda não é piora do sistema.** Esta rodada leu as 101 edge functions uma a uma e conferiu, controle por controle, se ele é imposto ou só declarado. A de 28/11 não tinha feito isso. Regrediu de fato: FKs sem índice (2 → 21), ciclos de import (11 → 13), previews por PR desligados (21/12) e o front publicado ficou fora da lista de origens aceitas pelas edges.
2. **As três lacunas mais graves:**
   - **Porta de entrada.** O cadastro público do Auth estava aberto na última medição (05/12) e uma conta externa foi criada nessa data. Conta sem papel nasce ativa, passa pelo porteiro das edges e alcança leituras do `evolution-api` (instâncias, grupos, participantes) e 27 tabelas de configuração. Nenhum dos 11 usuários tem 2FA, e a exigência de 2FA só existe na tela.
   - **Sem rede de segurança.** Restore de backup nunca ensaiado (0 de 7 itens do plano), PITR não comprovado, nenhum monitor externo, nenhum rastreador de erro, alerta só na tela, plantão de uma pessoa.
   - **Controles que não seguram.** Testes de RLS e E2E fora dos checks obrigatórios, cobertura não medida no CI, DDL de produção fora do pipeline, 7 segredos de servidor nas variáveis da Vercel, verificador de release medindo o endereço antigo, 284 PRs abertas — entre elas, correções de achados deste relatório.
3. **O que melhorou desde 28/11:** validação no servidor (49 edges com schema, eram cerca de 20; 376 `CHECK`, eram 263), deploy de edges com rollback, chaves de desligar a IA no servidor, dívida de lint (803 → 528), componentes órfãos (43 → 17), E2E logado saiu da produção.
4. **Caminho:** a Onda 1 (uma semana, quase tudo esforço baixo) fecha os achados de acesso e leva a nota para perto de 6,5. A Onda 2 (duas a três semanas) leva para perto de 7,6. A Onda 3, para perto de 8,7 (§4).

## 0. Inventário

| Item | Valor medido em 25/12/2026 |
|---|---|
| Stack | React 19 + Vite 8 + TypeScript 5.9 + react-query + Tailwind/shadcn; bun; Node ≥ 24; Supabase Cloud (Postgres 17.6); 101 edge functions em Deno; front na Vercel; Evolution GO em VPS |
| Integrações | Evolution GO (WhatsApp), ElevenLabs, Gmail/Google, Mapbox, CRM externo e Catálogo (bancos Supabase externos), Resend, telefonia SIP, malha de eventos com o kit `promo-tarefas` vendorizado. Bitrix24 saiu (nenhuma edge; 6 arquivos ainda citam). n8n não é central (1 tela e 2 referências) |
| Ambientes | Só produção. Previews da Vercel desligados desde 21/12. Postgres descartável no CI e pilha E2E isolada. **Sem homologação** |
| Código | 15.879 arquivos versionados, 346,8 MB. Produto: `src` com 2.056 arquivos e ~323 mil linhas; edges com 220 arquivos e ~69,6 mil linhas |
| Testes | 2.342 arquivos de unidade (17.277 casos), 279 de edge (3.067), 101 de contrato, 294 de banco em Postgres descartável, 57 specs E2E |
| Banco | 271 tabelas em `public` (RLS em 271), 583 policies, 730 funções (603 `SECURITY DEFINER`), 191 triggers, 950 índices, 366 FKs, 376 `CHECK`, 54 jobs de cron, 11 buckets, 1.317 migrations no ledger, 648 MB |
| Front | 621 hooks, 1.824 componentes, 171 pontos de carregamento sob demanda |
| Automação | 26 workflows do GitHub Actions; 98 execuções agendadas por dia |
| GitHub | Repositório público; 10.787 commits; 566 branches; **284 PRs abertas**; 19 issues; 0 releases |
| Último deploy | Front: Vercel `READY` em `5c74bde0` (25/12 06:07 UTC). Edges: `Deploy Edge Functions` com sucesso em 25/12 |
| Produção ao vivo | 11 usuários (2 entraram nos últimos 7 dias); 1 conexão de WhatsApp conectada e 1 desconectada; 104.726 mensagens (4.469 em 7 dias, 135 em 24 h; última em 25/12 00:18 UTC); 40.000 execuções de cron entre 23 e 25/12 com 0 falhas |

## 1. Análise das 20 dimensões

Cada dimensão traz nota, evidências, gaps e ações. O detalhe (tabelas item a item, métricas, comandos e o cartão de cada ação com critério de aceite) está no anexo indicado. Os códigos das ações (A1, T3, V2…) são os do anexo.

### 1. Arquitetura — 6 (28/11: 6) · peso 2 · Anexo A

- **Evidências**
  - Camadas reconhecíveis (`pages → components → hooks → supabase/edges`). A regra de lint que proíbe o client do Supabase em telas existe só como aviso (`eslint.config.js:42-61`): 112 de 1.207 arquivos de tela ainda importam o client, e há um atalho oficial que contorna a regra (`src/lib/supabaseHelpers.ts:22`).
  - **13 ciclos de import** (eram 11). O maior, de 8 arquivos, passa por `src/hooks/auth/useAuth.tsx:3`. Não há guarda de ciclo no CI.
  - Comunicação bem resolvida: outbox assinada por HMAC, cron com segredo, API externa com OpenAPI (`docs/integracoes/zapp-messaging-api.yaml`), kit vendorizado com lock e guarda (0 divergências de hash).
  - Handlers monolíticos: `handleEvolutionApi` com 1.688 linhas e complexidade ~399 (`supabase/functions/evolution-api/index.ts:95`); `handleCRMIntegrationRequest` com ~305 (`supabase/functions/crm-integration/index.ts:436`).
  - Porta de provedor de WhatsApp desenhada e sem uso (`supabase/functions/_shared/providers/`, 678 linhas, nenhum importador de produção); 21 arquivos de edge leem `EVOLUTION_API_URL` direto.
  - ADRs em duas pastas, com número repetido (três ADR-007, três ADR-009), índice incompleto e nenhuma decisão registrada desde 20/10. Seis decisões recentes estão sem ADR.
  - Três formas de chamar edge; o wrapper com id de correlação (`src/lib/invokeEdge.ts`) cobre 17 de 125 chamadas.
- **Gaps para 10:** zero ciclo e guarda no CI; regra de camada como erro e sem atalho; handlers decompostos; porta de provedor adotada ou removida; ADRs em uma pasta só; uma forma de chamar edge.
- **Ações:** A1 a A10. **Caminho:** 6 → 7 com A1, A3, A4, A6, A9 (dias); 7 → 8 com A2, A5, A10; 8 → 10 com A7, A8 e fronteiras de domínio impostas por lint.

### 2. Autenticação — 5 (28/11: 6) · peso 3 · Anexo C

- **Evidências**
  - A favor: login pela edge `auth-login`, com bloqueio atômico por conta, IP e e-mail (`supabase/functions/auth-login/index.ts:215-238,274-299`); o front falha fechado se a edge cai (`src/services/auth.service.ts:105-126`); reset de senha com aprovação de admin; 2FA por aplicativo e passkey implementados.
  - **P0-1 (é o "A-01" descrito de forma genérica em 28/11).** O cadastro público do Auth estava aberto nas medições de 14/11 e 05/12 (`docs/prod-readiness.md:1052,1488`; `docs/audits/backlog-reverificado-2026-12-05.md:2601-2603`), e a entrada por Google não restringe domínio (`src/hooks/auth/useAuthForm.ts:221-224`). O gatilho `handle_new_user` cria perfil **ativo** para toda conta nova. Sem papel, a conta ainda passa em `requireAuth`, que confere sessão, rede e `is_active`, não papel (`supabase/functions/_shared/validation.ts:501-586`). Ao vivo: existe 1 conta sem papel, criada em 05/12 por e-mail, de domínio externo, com perfil ativo e sem acesso registrado. O estado **atual** do botão de cadastro é **NÃO VERIFICADO** (§5).
  - **2FA:** 0 de 11 usuários com fator ou passkey. A exigência só existe na tela (`src/components/auth/ProtectedRoute.tsx:119-127`); nenhuma policy, função ou edge confere o nível `aal2`.
  - O bloqueio de login vale só para quem entra pelo app: o endpoint de senha do provedor não consulta o bloqueio (`docs/adr/ADR-006-login-lockout-server-side.md:79-85`). Sem captcha.
  - Senha mínima de 6 no provedor, sem classes de caractere (medição de 14/11, `docs/prod-readiness.md:1488`).
  - Sessão guardada em `localStorage` (`src/integrations/supabase/client.ts:26`); 701 sessões guardadas no banco, a mais antiga de 28/09; sem expiração por inatividade.
  - WebAuthn deriva o `rpId` do cabeçalho `Origin` (`supabase/functions/webauthn/index.ts:217-218`). E-mail de convite e de reset pelo SMTP padrão do provedor.
- **Gaps para 10:** cadastro fechado ou restrito por domínio; conta nova inativa até ter papel; 2FA obrigatória para admin e supervisor, conferida no servidor; bloqueio que vale em qualquer cliente; senha ≥ 10; expiração de sessão; SMTP próprio.
- **Ações:** A1 a A13 do Anexo C (§4.7); no §3: R1, R4, R5. **Caminho:** 5 → 6,5 fechando o P0-1 e a senha mínima (dias); 6,5 → 8 com 2FA no servidor, captcha ou hook de senha e expiração de sessão; 8 → 10 com SMTP próprio, token fora do `localStorage` e teste de corrida do refresh.

### 3. Autorização — 6,5 (28/11: 8) · peso 3 · Anexos C e G

- **Evidências**
  - A favor (ao vivo): RLS em 271 de 271 tabelas; 0 função `SECURITY DEFINER` executável por `anon` e 0 sem `search_path`; 17 views com `security_invoker`; só admin gerencia papéis; o estado da conversa só muda por RPC, imposto por gatilho.
  - **P0-3.** No `evolution-api`, as ações de leitura (instâncias, grupos, participantes, código de convite, checagem de números) são liberadas a qualquer usuário autenticado, por desenho (`supabase/functions/_shared/evolution-control-authz.ts:165-189`; `supabase/functions/evolution-api/index.ts:131-136,276-294`). "Autenticado" não é "da equipe": com o P0-1 aberto, vale para a conta externa.
  - **P1 latente — senha do tronco SIP.** `get-sip-password` devolve a senha compartilhada a qualquer perfil ativo; confere só `requireAuth`, não papel (`supabase/functions/get-sip-password/index.ts:101,150-169`). Pelos registros do repositório, o segredo `SIP_PASSWORD` não está configurado em produção e a função responde 503 (`docs/prod-readiness.md:169,202`; medições de 14/11 e 28/11). Vira P0 no dia em que a telefonia for configurada.
  - `copilot-live` lê tarefas do `contact_id` que vem no corpo, com `service_role`, sem conferir o dono (`supabase/functions/copilot-live/index.ts:107-116,126-138`).
  - `can_download` só é aplicado no navegador (`supabase/functions/get-call-recording/index.ts:139-159`).
  - 27 policies `SELECT … USING (true)` para qualquer autenticado (lista no Anexo G, §4) e 272 funções `SECURITY DEFINER` chamáveis por autenticado, sem prova por teste de que todas conferem o chamador.
  - 26 edges autenticam com `auth.getUser` sem conferir `is_active` nem política de rede; 72 de 101 usam `service_role`.
  - Os testes de RLS existem (155 trocam de papel no banco), mas não são check obrigatório; o "teste de fronteira" de unidade testa o próprio mock (`src/__tests__/rls-boundary.test.ts:93-102`).
- **Por que 6,5 e não 7:** com um achado P0 de autorização aberto em edge e outro esperando só a configuração da telefonia, "bom" não se sustenta.
- **Gaps para 10:** papel exigido em toda edge; segredo compartilhado só para quem usa; nenhuma leitura com `service_role` guiada por id do corpo; as 27 policies abertas revistas; teste de RLS obrigatório; matriz de permissão das funções `SECURITY DEFINER` provada por teste.
- **Ações:** B1 a B12 do Anexo C (§5.9); no §3: R2, R3, R8. **Caminho:** 6,5 → 7,5 fechando P0-3, o SIP e o `copilot-live` (dias; PR #4564 aberta); 7,5 → 8,5 com papel em `requireAuth`, policies revistas e teste de RLS obrigatório; 8,5 → 10 com a matriz provada.

### 4. Banco de dados — 6,5 (28/11: 7) · peso 2 · Anexo G

- **Evidências (medidas ao vivo)**
  - A favor: 366 FKs, 376 `CHECK` (263 em 28/11), 0 coluna `timestamp` sem fuso, dinheiro em `numeric`, 0 índice inválido, 0 constraint não validada; o *replay* das migrations é check obrigatório; limite de tempo por papel (3 s, 8 s, 120 s); 0 falha de cron em 40.000 execuções.
  - **21 FKs sem índice** (2 em 28/11); 49 policies reavaliadas linha a linha; 3 funções sem `search_path` fixo (2 em 28/11); 3 índices duplicados.
  - Resíduos: schema `_bkp_261023` (9 tabelas), 4 tabelas `_…`/`…_rb`, 1 tabela sem chave primária.
  - `messages.status` sem `CHECK` (82 linhas nulas, 7 valores). `email_attachments` com 84.790 linhas para 3.427 e-mails: 21% do banco é anexo regravado.
  - DDL de produção aplicado por agente via MCP, fora do pipeline com aprovação (`docs/agentes/banco.md:56-66`; `.github/workflows/db-migrate.yml:18-27`); o detector de divergência roda uma vez por semana (`.github/workflows/db-live-guard.yml:21`).
  - Restore nunca ensaiado (`docs/BACKUP-RECOVERY-STRATEGY.md:315-321`). PITR: não auditável nesta rodada; desligado em 05/12.
  - Log de consulta lenta desligado. 9 jobs por minuto num banco de 60 conexões; decisão de capacidade pendente desde outubro (`docs/ops/runbook-pg-cron-capacidade.md:73,123`).
- **Gaps para 10:** backup provado; DDL só por pipeline; zero FK sem índice, com guarda; `CHECK` de estado e de formato; resíduos removidos; consulta lenta registrada e revista; capacidade decidida; dicionário de dados.
- **Ações:** B1 a B9 do Anexo G (§8). **Caminho:** 6,5 → 7,5 com B1, B3, B4, B8 (dias, com aprovação do dono por serem DDL); 7,5 → 8,5 com B2, B5, B6, B7; 8,5 → 10 com DDL só por pipeline e revisão trimestral das consultas.

### 5. CI/CD — 6,5 (28/11: 8) · peso 1 · Anexo D

- **Evidências**
  - A favor: 161 de 161 actions fixadas por SHA; gate com 8 jobs; deploy de edges com manifesto, *smoke* e rollback (`.github/workflows/deploy-functions.yml:225-229,491,586-612`); proteção de branch `strict`, 4 checks, `enforce_admins` (conferida ao vivo).
  - Ao vivo: o front publica (3 últimos deploys `READY`, o último no `HEAD`), mas **6 deploys de produção seguidos ficaram `BLOCKED`** entre 24/12 23:17 e 25/12 03:09 UTC, sem motivo exposto pela API.
  - O verificador de release mede o endereço antigo e falhou em 10 de 10 execuções (`scripts/vercel/verify-release-targets.mjs:14`). Os domínios do projeto vivo (`app.zappweb.app.br`, `login.zappweb.app.br`, `zapp-web-v2-rosy.vercel.app`) **não estão na lista de origens aceitas pelas edges** (`supabase/functions/_shared/cors-origins.ts:13-27`). Como o login passa pela edge `auth-login`, a leitura do código indica que o login a partir desses domínios é recusado pelo navegador. É inferência de código e configuração; **não foi testado em navegador** (§5). PRs #4128 e #3898 abertas.
  - `E2E logado` falhou em 6 de 6 execuções na `main` em 25/12; o CI tem mediana de 28,3 min.
  - Preview por PR desligado desde 21/12 (`scripts/vercel/ignore-build.sh:6-13`).
  - `SUPABASE_DB_URL` de produção num job sem environment e com `pip` sem hash (`.github/workflows/contexto.yml:193,228`).
  - Cobertura não medida no CI; testes de banco e E2E fora dos obrigatórios (dimensão 17).
  - Sem versão, tag, release ou changelog vivo; Prettier nunca roda; título de PR (que vira o commit) não é validado no servidor.
  - `default_workflow_permissions = write`; 16 alertas de *code scanning* abertos.
- **Gaps para 10:** front verificado a cada merge no endereço certo; DDL por pipeline; preview ou substituto; checks obrigatórios cobrindo banco, E2E e cobertura; segredo de produção só em environment; versão e notas de release; nenhum vermelho herdado.
- **Ações:** C1 a C15. **Caminho:** 6,5 → 7,5 com C1, C3, C4, C5, C8; 7,5 → 8,5 com C2, C6, C9, C11, C12; 8,5 → 10 com identidade separada para agentes, homologação e rollback ensaiado.

### 6. Integridade de dados — 6 (28/11: 7) · peso 3 · Anexos E e G

- **Evidências**
  - A favor: o caminho central é idempotente — **0 `external_id` duplicado em 104.726 mensagens**, com índices únicos de deduplicação; máquina de estados da conversa imposta por gatilho; fila morta do webhook com reprocessamento; 1.020 exclusões de contato auditadas.
  - Em dado de produção: `email_attachments` com 84.790 linhas para 3.427 e-mails (falha de deduplicação; PRs #4470 e #4335 abertas); `crm_sync_outbox` com **491 itens mortos contra 190 concluídos**; `messages.status` sem `CHECK`, com 82 nulos; 1 mensagem presa em `sending` desde 14/11.
  - I-1: mensagem enfileirada pelo servidor (agendada, automação, follow-up) não tem entregador — só o navegador dispara a entrega (`supabase/migrations/20261205170000_l05_l06_executores_automacao_followup.sql:216-226,628-640`; `src/services/outbound-message.service.ts:479`). Latente hoje: `scheduled_messages` está vazia.
  - I-4: telefone sem forma canônica (`src/components/contacts/useContactsCRUD.ts:149`); 1 colisão em produção.
  - I-6: eventos secundários do webhook em "melhor esforço" — 29 escritas descartam o erro.
  - 10 escritas encadeadas do front sem transação; sem trilha de auditoria nas tabelas de configuração.
  - LGPD em dado: consentimento `unknown` em 100% dos 4.814 contatos ativos; histórico de consentimento vazio.
- **Por que 6 e não 6,5:** dois dos defeitos estão no dado de produção, são conhecidos e seguem sem correção mergeada.
- **Gaps para 10:** todo caminho de envio com entregador no servidor; `CHECK` de estado; chave canônica de telefone; filas mortas com dono e alerta; transação nas escritas encadeadas; trilha de auditoria de configuração; consentimento registrado.
- **Ações:** A6-1 a A6-14 (Anexo E) e B3, B8, B9 (Anexo G). **Caminho:** 6 → 7 com B8, B3, B9 e a mensagem presa (dias); 7 → 8 com I-1, telefone canônico e I-6; 8 → 10 com transações, trilha de configuração e consentimento.

### 7. Documentação — 6 (28/11: 7) · peso 1 · Anexo F

- **Evidências**
  - A favor: `AGENTS.md`, `docs/agentes/`, contexto gerado das três fontes, `ESTADO.md` e `DB-INVENTORY.md` com guarda de CI; comentários que explicam o porquê; `docs/PRONTO_PRODUCAO.md` reverificado em 18/12.
  - `README.md:9,64,124,175,332` descreve outro sistema (React 18, Vite 5, 20 edges, 55 migrations; o real é React 19, Vite 8, 101 e 1.309).
  - `CONTRIBUTING.md:35-36,58-69` contradiz `AGENTS.md:65,69` em quem mergeia, no nome da branch e nos checks.
  - `docs/agentes/vercel-deploy.md:7-9` e `AGENTS.md:91` descrevem projeto, plano e domínio que não são os vivos. É o documento que o agente lê antes de confirmar deploy.
  - `docs/INCIDENT-RUNBOOK.md:97,130-132` consulta colunas que não existem.
  - ADRs duplicadas e paradas; `CHANGELOG.md:8` parado em `[Unreleased]`; OpenAPI de 1 de 101 edges.
  - 4.063 arquivos `.md`; cópia do contexto dentro da `main` velha e incompleta (`.github/workflows/contexto.yml:344` contra `.gitignore:139`).
  - 26 de 47 citações do inventário de Realtime derivaram, e a guarda aceita erro.
- **Gaps para 10:** portas de entrada fiéis ao código, com guarda; mapa do que é vivo; referência das edges gerada; runbooks testados; dicionário de dados; notas de versão.
- **Ações:** D1 a D13. **Caminho:** 6 → 7,5 com D1 a D5 e a correção do `vercel-deploy.md` (dois dias); 7,5 → 8,5 com D6, D7, D8, D12; 8,5 → 10 com D9, D10, D11, D13.

### 8. Infraestrutura / DevOps — 5,5 (28/11: 6) · peso 1 · Anexo F

- **Evidências**
  - A favor: front em time pago da Vercel, com domínios próprios verificados; manifesto das 101 edges com hash; environments com revisor para DDL; imagem do proxy fixada por digest e sem root; pilha E2E isolada.
  - Sem infraestrutura como código: `supabase/config.toml` cobre só `verify_jwt`; configuração de Auth, API e rede, e a VPS, estão fora do versionamento.
  - Um ambiente só: sem homologação, previews desligados. Toda mudança de front e de banco estreia em produção.
  - Backup: 0 de 7 itens do plano (`docs/BACKUP-RECOVERY-STRATEGY.md:315-321`); nenhum workflow de backup; restore nunca testado.
  - **7 segredos de servidor nas variáveis de produção da Vercel** (ao vivo, criados em 13/12 pela integração Supabase↔Vercel; nomes no Anexo C). 19 segredos do Actions no nível do repositório; sem livro de rotação.
  - Sem monitor externo. A Evolution GO é ponto único de falha do canal, sem plano de perda da VPS.
- **Gaps para 10:** backup fora da plataforma e restore ensaiado; segredos só onde são usados, com rotação datada; homologação; configuração versionada; monitor externo; plano de perda da VPS.
- **Ações:** I1 a I14 (I1 já não se aplica como escrita: o plano é pago e há domínio; sobra apontar CORS e verificador). **Caminho:** 5,5 → 6,5 com I2, I3, I5; 6,5 → 8 com I4, I8, I9, I11, I12, I13; 8 → 10 com I6, I7 e dois restores registrados.

### 9. Logging / Monitoring — 6,5 (28/11: 6) · peso 1 · Anexo E

- **Evidências**
  - A favor: `Logger` estruturado em 70 de 101 edges; logger do front que oculta dado pessoal (`src/lib/logger.ts:46-54`); 0 `console.log` no front; `audit_logs` com 89.536 linhas.
  - L-1: o `Logger` gera o próprio id e só 3 de 101 edges leem `x-request-id` (`supabase/functions/_shared/validation.ts:51`). Não há como seguir uma requisição do front até a edge.
  - L-2: `evolution-webhook` com 153 `console.*` crus.
  - L-3: o endpoint `metrics` lê 3 tabelas vazias (`supabase/functions/metrics/index.ts:67-73`; confirmado ao vivo).
  - L-4: alertas só na tela; sem monitor externo (`docs/runbooks/slo.md:49-50`).
  - E-mail em log: `supabase/functions/gmail-webhook/index.ts:115,126,220`, `supabase/functions/send-email/index.ts:106` (PR #4454 aberta).
- **Gaps para 10:** id de correlação ponta a ponta; logger em 101 de 101; métricas reais; alerta que sai da tela; retenção definida; nenhum dado pessoal em log.
- **Ações:** A9-1 a A9-10.

### 10. Observabilidade — 5,5 (28/11: 5) · peso 1 · Anexo E

- **Evidências**
  - A favor: 30 flags com RPC (21 ligadas); chaves de desligar a IA lidas no servidor; War Room; view de SLO.
  - Sem rastreador de erro: nenhum SDK no código. O Sentry é só uma tela de demonstração (`src/components/integrations/SentryIntegrationView.tsx:42`), e `docs/DEPLOYMENT.md:198-199` afirma que ele existe. PR #4357 aberta.
  - Sem traces: `traceparent` é cabeçalho morto. Sem métricas por endpoint.
  - A view `slo_inbound_latency_daily` mede a primeira resposta, não a ingestão.
  - Web Vitals coletados e sem leitura desde 08/10.
- **Gaps para 10:** erro centralizado com release; SLO de ingestão com alerta; métricas RED; runbook ligado a cada alerta.
- **Ações:** A10-1 a A10-8.

### 11. Lógica de negócio — 6,5 (28/11: 7) · peso 1 · Anexo B

- **Evidências**
  - A favor: máquina de estados da conversa imposta no banco; limite diário de campanha no banco, com fuso; dinheiro em decimal; regras do dono escritas, com estado (`docs/contexto/regras/manual/regras.md`).
  - **Três regras do dono de 03/11 seguem sem implementação** (confirmado ao vivo): campanha nasce fora do horário comercial (`talkx_campaigns.business_hours_only` com padrão `false`; 0 de 10 campanhas usam; `src/components/talkx/TalkXCampaignScheduled.tsx:206`); não existe o arquivamento aos 30 dias; o QR Code de reconexão aceita supervisor.
  - Contato bloqueado não entra em nenhuma regra de envio: `blocked_at` só é gravado e auditado.
  - Telefone com quatro regras diferentes; estado da conversa com 6 valores no front e 4 no banco (`src/types/chat.ts:10-17`).
  - Feriado não existe para SLA nem para horário comercial.
  - 143 de 618 hooks sem teste, 42 deles com acesso a dados.
- **Ações:** L1 a L10. **Caminho:** 6,5 → 7,5 com L1, L2, L3 (decisão do dono e migrations pequenas).

### 12. Manutenibilidade — 5,5 (28/11: 5) · peso 1 · Anexo A

- **Evidências**
  - 577 funções acima de 15 de complexidade (393 no front, 184 nas edges; pico de 399); 93 arquivos de produto acima de 500 linhas.
  - Código morto sem detector: `no-unused-vars` desligado (`eslint.config.js:35`); 373 imports não usados.
  - Baseline de tipos com 93 entradas, pelo menos 17 já mortas (o próprio repositório registra 0 erros atuais desde 12/11, `PENDENCIAS.md:85`), e a catraca não reprova entrada morta (`scripts/ci/typecheck-ratchet.mjs:343-350`).
  - 39% dos arquivos e 64% do peso do repositório são resíduo de sessão ou cópia gerada.
  - Números soltos: 235 `staleTime` escritos no lugar; versão do app fixa no código (`src/integrations/supabase/client.ts:35`).
  - A favor: órfãos 43 → 17; lint 803 → 528; duplicação textual de 0,4% e 1,4%; 1,22 linha de teste por linha de produto.
- **Ações:** M1 a M13.

### 13. Operacionalidade — 6,5 (28/11: 6) · peso 1 · Anexo E

- **Evidências**
  - A favor: deploy de edges reproduzível e com rollback (`.github/workflows/deploy-functions.yml:50-52,143-144`); chaves da IA imediatas; pausa por instância; varredura de mensagens presas.
  - P-1: o runbook de incidentes consulta colunas que não existem (`docs/INCIDENT-RUNBOOK.md:97,130-132`).
  - P-2: a pausa de instância não é consultada por `external-send-message`, por `integration-messages` nem pelas respostas automáticas do webhook (`supabase/functions/_shared/evolution-webhook-messages.ts:1409`).
  - 21 arquivos de edge chamam terceiros sem prazo (`gmail-send`: 12 chamadas).
  - Rollback nunca ensaiado; migrations só para frente.
  - 82 leituras do front mostram lista vazia quando o que houve foi erro.
  - Plantão de uma pessoa, sem canal que acorde.
- **Ações:** A13-1 a A13-10.

### 14. Performance — 6,5 (28/11: 7) · peso 1 · Anexo F

- **Evidências**
  - A favor: 171 pontos de carregamento sob demanda; listas virtualizadas; mensagens paginadas; cache com padrões sensatos; limite de tempo por papel.
  - JS inicial de ~294 KB (teto do gate em 325; meta do roteiro em 250); folga do total de assets em 0,29%.
  - **8 telas truncam em 1.000 linhas sem avisar** (`src/hooks/business/useQueuesComparison.ts:65-68,86-90`; `src/components/inbox/useGlobalSearchData.ts:158`; `src/hooks/chat/useForwardMessage.ts:107-110`; demais no anexo); 183 leituras sem limite.
  - N+1 no webhook (`supabase/functions/_shared/evolution-webhook-handlers.ts:601-615`).
  - Arquivos estáticos de `public/` servidos sem cache (`vercel.json:22-25`).
  - Banco: 21 FKs sem índice; 49 policies por linha; `run_queue_rebalance_tick()` com 2,1 s de média.
  - Web Vitals sem leitura desde 08/10; EXPLAIN das consultas mais caras não foi feito (§5).
- **Ações:** P1 a P11.

### 15. Qualidade de código — 6,5 (28/11: 7) · peso 1 · Anexo A

- **Evidências**
  - A favor: 0 `console.log` e 0 TODO real no front; 0 `@ts-ignore`; 0 `catch` vazio; catracas no commit, no push e no CI.
  - Prettier configurado e nunca executado: 86,7% dos arquivos do front fora do formato.
  - Baseline de lint com 528 ocorrências; 194 vêm de uma regra própria imprecisa (`scripts/eslint/no-secret-compare.js:58-66`).
  - **Dado simulado ligado por padrão no chat** (`src/hooks/copilot/radarMockData.ts:19-22`). Confirmado: a variável que desliga não existe na Vercel.
  - `.gitleaks.toml:1-8` sem as regras padrão; efeito não verificado em execução (§5).
  - Convenção de commit sem validação no servidor; 230 `eslint-disable`.
  - `ChatInputArea` com 46 props (`src/components/inbox/chat/ChatInputArea.tsx:108`).
- **Ações:** Q1 a Q11.

### 16. Segurança — 6 (28/11: 7) · peso 3 · Anexo C

- **Evidências**
  - A favor: 0 segredo de servidor no `HEAD`; nenhuma edge com CORS `*`; webhooks com HMAC; HTML sanitizado; 0 alerta de dependência e 0 de segredo no GitHub, com *push protection* ligado; actions fixadas.
  - A cadeia de acesso das dimensões 2 e 3.
  - Limite por IP inerte em 32 edges: usa um trecho do cabeçalho que muda a cada chamada (`supabase/functions/_shared/client-ip.ts:4-11`; `supabase/functions/_shared/validation.ts:405-413`).
  - CSP só em modo relatório e com `unsafe-inline` (`vercel.json:50-51`; 4 scripts inline em `index.html:34,68,71,197`).
  - 7 segredos de servidor na Vercel; `CRON_SECRET` compartilhado por 8 funções; `integration-messages` com chave estática única e sem limite de taxa (`supabase/functions/integration-messages/index.ts:372-378`).
  - `evolution-sync` aceita do corpo a URL de webhook da instância, sem lista de hosts (`supabase/functions/evolution-sync/index.ts:132`; `supabase/functions/_shared/evolution-sync-actions.ts:227-231`). Exige papel de admin ou supervisor.
  - LGPD: encarregado "[A definir]", expurgo de 730 dias desligado contra a política escrita (`supabase/migrations/20261204190000_lgpd1_desliga_expurgo_730.sql:10-13`; `docs/LGPD-RETENTION-POLICY.md:392-409,418`), consentimento 100% `unknown`.
  - Bucket público `custom-emojis` aceita SVG; upload sem antivírus (PRs #4558 e #4555 em rascunho).
  - 16 alertas de *code scanning* (1 do CodeQL de severidade alta, aberto desde 14/11); `default_workflow_permissions = write`; sem teste de invasão.
- **Ações:** S1 a S13. **Caminho:** 6 → 7 com a Onda 1; 7 → 8 com CSP em bloqueio, limite por IP, segredos saneados e LGPD decidida; 8 → 10 com teste de invasão e rotação com calendário.

### 17. Testes — 6,5 (28/11: 7) · peso 2 · Anexo D

- **Evidências**
  - A favor: volume acima do padrão (17.277 casos de unidade, 3.067 de edge, 294 testes de banco em Postgres real); 0 `.only` e 0 `.skip`; guarda de rede nos testes.
  - **Cobertura não é medida nem imposta no CI** (`.github/workflows/ci.yml:354-356`; `scripts/ci/ci-artifacts.unit.mjs:200-203`).
  - Testes de banco, de RLS e E2E fora dos 4 checks obrigatórios; `E2E logado` vermelho hoje.
  - 93 suítes `supabase/tests/*.sql` nunca rodam no CI; a RPC `ingest_inbound_message`, coração do recebimento, só tem teste manual.
  - Teste de RLS que testa o próprio mock; 57 de 101 "contratos" só leem o código-fonte.
  - 14 `it.fails` documentam defeito conhecido e não corrigido; 145 hooks e 5 edges sem teste; nenhum teste de carga.
- **Ações:** T1 a T14. **Caminho:** 6,5 → 7,5 com T1, T2, T3, T5; 7,5 → 8,5 com T4, T6, T8, T12.

### 18. Tipagem — 6 (28/11: 6) · peso 2 · Anexo B

- **Evidências**
  - `strict: false` no app (`tsconfig.app.json:28`), com seis flags ligadas à mão; `tsconfig.strict.json` existe e ninguém o executa.
  - **0 de 87 edges usam o client tipado** (`createClient<Database>`): ~72 mil linhas com `service_role` sem nenhuma coluna conferida em compilação.
  - 228 `as unknown as` no front; 53% das asserções da amostra sem justificativa.
  - Baseline de tipos com 93 entradas, pelo menos 17 mortas.
  - Tipos gerados com 2 tabelas de atraso; a geração não roda no PR da migration.
  - A favor: 0 `@ts-ignore`; `noImplicitAny` e `strictNullChecks` ligados; `deno check` estrito no gate.
- **Ações:** T1 a T10 do Anexo B (§18.6).

### 19. Validação — 6,5 (28/11: 6) · peso 2 · Anexo B

- **Evidências**
  - A favor: 49 de 101 edges validam o corpo com schema; 376 `CHECK`; erro 422 estruturado em 39 funções; HTML sanitizado em todos os pontos; conferência de assinatura do arquivo no anexo do chat.
  - Os dois motores de campanha não têm schema (`supabase/functions/talkx-send/index.ts:225-241`; `supabase/functions/multiplix-send/index.ts:272-276`); 8 edges não validam nada.
  - Telefone sem forma canônica e sem `CHECK` de formato.
  - Front: 1 formulário com schema; `maxLength` em 29 de 232 arquivos com campo; texto sem teto no banco.
  - Upload: 2 de 20 pontos conferem conteúdo; o limite da tela (100 MB) não bate com o do bucket (25 MiB).
  - Nenhum schema compartilhado entre front e edge; três versões de Zod.
- **Ações:** V1 a V9.

### 20. Operações — 6 (28/11: 8) · peso 1 · Anexo D

- **Evidências**
  - A favor: `AGENTS.md` curto e com precedência explícita; definição de pronto ("mergeado + deploy confirmado + verificado"); higiene semanal automatizada; Dependabot semanal.
  - Documentos de processo se contradizem em pontos centrais (dimensão 7).
  - Nenhuma revisão independente: 0 aprovações por decisão (ADR-004) e agentes operando com a identidade do dono.
  - Quatro backlogs sem fonte única (`docs/pendencias/_ESTADO_REAL.md:3-5`); plano de 300 etapas com 0 marcadas.
  - Ao vivo: **284 PRs abertas**, 566 branches, 0 releases.
  - Decisões que só o dono toma sem prazo nem fila (§6).
  - Sem procedimento de hotfix; 1 post-mortem guardado; runbook de incidentes vencido (`docs/INCIDENT-RUNBOOK.md:348`); nenhuma comunicação de mudança.
- **Ações:** O1 a O10. **Caminho:** 6 → 7 com O2, O3, O4, O7 (quase só documentação); 7 → 8 com O1, O5, O8, O10.

## 2. Scorecard

Legenda: 🔴 abaixo de 5 · 🟡 de 5 a 7,9 · 🟢 8 ou mais.

| # | Dimensão | Peso | 28/11 | 25/12 | Pontos | Status | Gap principal |
|---|---|---|---|---|---|---|---|
| 1 | Arquitetura | 2 | 6 | 6 | 12 | 🟡 | 13 ciclos de import sem guarda; handlers de 1.688 linhas |
| 2 | Autenticação | 3 | 6 | 5 | 15 | 🟡 | Cadastro público; 2FA em 0 de 11 e só na tela |
| 3 | Autorização | 3 | 8 | 6,5 | 19,5 | 🟡 | Edges que conferem sessão, não papel |
| 4 | Banco de dados | 2 | 7 | 6,5 | 13 | 🟡 | Restore nunca ensaiado; 21 FKs sem índice; DDL fora do pipeline |
| 5 | CI/CD | 1 | 8 | 6,5 | 6,5 | 🟡 | Front publicado fora das origens das edges; verificador no alvo errado |
| 6 | Integridade de dados | 3 | 7 | 6 | 18 | 🟡 | Anexo de e-mail regravado; 491 itens mortos na fila do CRM |
| 7 | Documentação | 1 | 7 | 6 | 6 | 🟡 | Portas de entrada descrevem outro sistema |
| 8 | Infraestrutura / DevOps | 1 | 6 | 5,5 | 5,5 | 🟡 | Sem backup provado, sem homologação; segredos de servidor na Vercel |
| 9 | Logging / Monitoring | 1 | 6 | 6,5 | 6,5 | 🟡 | Sem id de correlação; alerta só na tela |
| 10 | Observabilidade | 1 | 5 | 5,5 | 5,5 | 🟡 | Sem rastreador de erro, sem traces |
| 11 | Lógica de negócio | 1 | 7 | 6,5 | 6,5 | 🟡 | 3 regras do dono de 03/11 sem implementação |
| 12 | Manutenibilidade | 1 | 5 | 5,5 | 5,5 | 🟡 | 577 funções complexas; 64% do peso do repo é resíduo |
| 13 | Operacionalidade | 1 | 6 | 6,5 | 6,5 | 🟡 | Runbook que não roda; pausa com três furos |
| 14 | Performance | 1 | 7 | 6,5 | 6,5 | 🟡 | 8 telas truncam em 1.000 linhas sem avisar |
| 15 | Qualidade de código | 1 | 7 | 6,5 | 6,5 | 🟡 | Dado simulado em produção; Prettier nunca roda |
| 16 | Segurança | 3 | 7 | 6 | 18 | 🟡 | Cadeia de acesso; limite por IP inerte; LGPD sem dono |
| 17 | Testes | 2 | 7 | 6,5 | 13 | 🟡 | Cobertura e RLS fora dos checks obrigatórios |
| 18 | Tipagem | 2 | 6 | 6 | 12 | 🟡 | Edges sem tipo de banco; `strict` desligado |
| 19 | Validação | 2 | 6 | 6,5 | 13 | 🟡 | Motores de campanha sem schema; telefone sem forma canônica |
| 20 | Operações | 1 | 8 | 6 | 6 | 🟡 | 284 PRs abertas; processo contraditório; sem revisão independente |
| | **Total** | **33** | | | **201** | | |

**Nota geral ponderada: 201 ÷ 33 = 6,1.** Em 28/11 a soma ponderada era 220, e a nota, 6,7. A média simples de hoje também dá 6,1.

Pesos do roteiro: ×3 para Segurança, Autenticação, Autorização e Integridade de dados; ×2 para Banco de dados, Tipagem, Validação, Testes e Arquitetura; ×1 para as demais.

Subiram 5 dimensões (Logging, Observabilidade, Manutenibilidade, Operacionalidade, Validação), ficaram iguais 2 (Arquitetura, Tipagem) e caíram 13.

## 3. Top 10 ações por retorno

Ordem por impacto sobre risco dividido pelo esforço. "PR aberta" quer dizer que há trabalho de outro agente esperando merge; os diffs dessas PRs não foram lidos nesta auditoria.

### R1 — Fechar a porta de entrada (P0-1)
- **Impacto:** Alto · **Esforço:** Baixo · **Tipo:** Config + Migration + Código
- **Arquivos:** painel do Supabase Auth (cadastro); migration nova para `handle_new_user`; `supabase/functions/_shared/validation.ts:501-586`; `src/hooks/auth/useAuthForm.ts:221-224`. PRs abertas: #4570, #4561, #4546.
- **Descrição:** desligar o cadastro público (ou restringir ao domínio confiável, inclusive no Google); conta nova fora do domínio nasce inativa; `requireAuth` passa a exigir papel; tratar a conta sem papel criada em 05/12.
- **Critério de aceite:** `/auth/v1/settings` devolve `disable_signup = true`; teste prova que sessão sem papel recebe 403 em `requireAuth`; nenhuma conta ativa sem papel no banco.

### R2 — Segredo do tronco SIP só para quem usa telefonia
- **Impacto:** Alto (quando a telefonia for ligada) · **Esforço:** Baixo · **Tipo:** Código
- **Arquivos:** `supabase/functions/get-sip-password/index.ts:101,150-169`.
- **Descrição:** exigir papel ou permissão de telefonia antes de devolver a senha; corrigir **antes** de configurar `SIP_PASSWORD` em produção.
- **Critério de aceite:** perfil sem a permissão recebe 403; teste cobre os dois caminhos.

### R3 — Leituras do `evolution-api` só para a equipe, e `evolution-sync` sem URL livre
- **Impacto:** Alto · **Esforço:** Baixo · **Tipo:** Código
- **Arquivos:** `supabase/functions/_shared/evolution-control-authz.ts:165-189`; `supabase/functions/evolution-api/index.ts:276-294`; `supabase/functions/evolution-sync/index.ts:132`; `supabase/functions/_shared/evolution-sync-actions.ts:227-231`. PR aberta: #4564.
- **Descrição:** o ramo de leitura passa a exigir papel; `webhookUrl` só é aceito se for o endereço do próprio `evolution-webhook`.
- **Critério de aceite:** sessão sem papel recebe 403 em toda ação; `webhookUrl` de outro host recebe 400 e nenhuma chamada sai para o provedor.

### R4 — Limite por IP que funciona e bloqueio que vale fora do app
- **Impacto:** Alto · **Esforço:** Baixo a Médio · **Tipo:** Código + Config
- **Arquivos:** `supabase/functions/_shared/client-ip.ts:4-11`; `supabase/functions/_shared/validation.ts:405-413`; painel do Auth (captcha, senha mínima).
- **Descrição:** as 32 edges passam a usar o IP real; captcha do Auth (ou hook de verificação de senha) para o bloqueio valer em qualquer cliente; senha mínima de 10 no provedor.
- **Critério de aceite:** a 11ª chamada do mesmo IP em 1 minuto recebe 429; pedido de senha sem captcha é recusado pelo provedor.

### R5 — 2FA obrigatória para admin e supervisor, conferida no servidor
- **Impacto:** Alto · **Esforço:** Médio · **Tipo:** Migration + Código + Processo
- **Arquivos:** policies e funções das ações de administração; `src/components/auth/ProtectedRoute.tsx:119-127`.
- **Descrição:** cadastrar o fator dos 5 administradores e supervisores; as ações de administração passam a exigir sessão de nível `aal2` no banco e nas edges.
- **Critério de aceite:** 5 de 5 com fator; sessão só com senha recebe 403 nas ações de administração.

### R6 — Backup que se prova
- **Impacto:** Alto · **Esforço:** Médio · **Tipo:** Config + CI + Processo
- **Arquivos:** painel do Supabase (PITR) ou workflow novo de dump diário cifrado; `docs/BACKUP-RECOVERY-STRATEGY.md:315-321`.
- **Descrição:** definir o quanto de dado se aceita perder (RPO) e cumprir; ensaiar um restore num Postgres descartável, com tempo medido.
- **Critério de aceite:** RPO escrito; ata do primeiro restore com contagens conferidas e tempo total.

### R7 — Segredos no lugar certo
- **Impacto:** Alto · **Esforço:** Baixo · **Tipo:** Config
- **Arquivos:** variáveis do projeto na Vercel; `.github/workflows/contexto.yml:228`; configurações do repositório; `.gitleaks.toml`.
- **Descrição:** remover os 7 segredos de servidor da Vercel e rotacionar; `SUPABASE_DB_URL` em environment protegido; permissão padrão dos workflows como leitura; `[extend] useDefault = true` no gitleaks.
- **Critério de aceite:** a lista de variáveis da Vercel não tem segredo de servidor; o Scorecard zera os alertas de permissão de token; o gitleaks acusa um segredo falso de teste.

### R8 — Gates que seguram de verdade
- **Impacto:** Alto · **Esforço:** Baixo a Médio · **Tipo:** Config + CI
- **Arquivos:** proteção de branch; `scripts/ci/github-settings-baseline.json`; `.github/workflows/ci.yml:354-356`; `.github/workflows/db-guard.yml`.
- **Descrição:** `Contrato DB offline` obrigatório; cobertura medida e com piso no CI; as 93 suítes SQL rodando no DB Guard; `E2E logado` verde.
- **Critério de aceite:** PR com teste de RLS vermelho não mergeia; `ingest_inbound_message` tem teste automático; PR que derruba a cobertura reprova.

### R9 — Saber antes do cliente
- **Impacto:** Alto · **Esforço:** Baixo · **Tipo:** Config + Código
- **Arquivos:** serviço de monitor externo; `src/main.tsx`; `supabase/functions/_shared/validation.ts:51`; `docs/runbooks/slo.md`. PR aberta: #4357.
- **Descrição:** monitor de 1 minuto para front, API do Supabase e Evolution GO; rastreador de erro no front e nas edges; alerta que sai da tela; `x-request-id` do front até a edge.
- **Critério de aceite:** queda simulada gera aviso em até 2 minutos; erro do front aparece no rastreador com a versão igual ao SHA.

### R10 — Front V2 conversando com as edges, e a fila de PRs destravada
- **Impacto:** Alto · **Esforço:** Baixo · **Tipo:** Código + Config + Processo
- **Arquivos:** `supabase/functions/_shared/cors-origins.ts:13-27`; `scripts/edge-deploy/allowed-origins.json`; `scripts/vercel/verify-release-targets.mjs:14-28`; `docs/agentes/vercel-deploy.md`; `AGENTS.md:91`. PRs abertas: #4128, #3898.
- **Descrição:** incluir os domínios do projeto vivo nas origens; apontar o verificador de release para eles; corrigir a documentação; triar as 284 PRs, começando pelas que corrigem acesso e dado.
- **Critério de aceite:** login pelo domínio publicado funciona; `front-release-targets` verde em 3 merges seguidos; menos de 50 PRs abertas.

## 4. Roadmap em 3 ondas

As notas projetadas são estimativa desta auditoria, não promessa.

### Onda 1 — Quick wins (até 7 dias) · nota projetada ~6,5

| Ação | Onde está o cartão |
|---|---|
| R1, R2, R3 — porta de entrada, SIP, leituras do `evolution-api` | §3 |
| R10 — CORS e verificador de release no alvo certo | §3 |
| R7 (parte) — permissão padrão dos workflows, gitleaks, `SUPABASE_DB_URL` em environment | §3 |
| Dado simulado do RADAR desligado por padrão (Q1) | Anexo A |
| Anexo de e-mail regravado (B8) e `CHECK` em `messages.status` (B3) | Anexo G |
| Índice nas 21 FKs e `(select auth.uid())` nas 49 policies (B1) | Anexo G |
| Campanha nasce em horário comercial (L1) | Anexo B |
| Runbook de incidentes com as colunas reais (A13-1) | Anexo E |
| README, CONTRIBUTING e `vercel-deploy.md` fiéis ao código (D1, D2) | Anexo F |
| Baseline de tipos podado (M4), cache dos estáticos (P3) | Anexos A e F |

### Onda 2 — Sprint 1 (2 a 3 semanas) · nota projetada ~7,6

| Ação | Onde está o cartão |
|---|---|
| R4, R5, R6, R8, R9 | §3 |
| Segredos fora da Vercel e rotação datada (R7, I5) | §3 e Anexo F |
| Pausa valendo para todo envio (A13-2) e prazo em chamada externa (A13-3) | Anexo E |
| Entregador no servidor para mensagem enfileirada (I-1) e fila morta do CRM (B9) | Anexos E e G |
| Schema nas 8 edges que não validam o corpo: os 2 motores de campanha e outras 6 (V2, V3) | Anexo B |
| Telefone canônico (V4) | Anexo B |
| Guarda de ciclos (A1) e de código não usado (M5) | Anexo A |
| DDL de produção pelo pipeline, com divergência diária (C2, C6) | Anexo D |
| Backlog único e fila do dono com prazo (O1, O2); hotfix (O4) | Anexo D |
| LGPD: encarregado, retenção e consentimento | Anexo C |
| Arquivamento aos 30 dias, QR só para admin, significado de "bloquear" (L2, L3) | Anexo B |

### Onda 3 — Sprint 2 (4 a 8 semanas) · nota projetada ~8,7

| Ação | Onde está o cartão |
|---|---|
| Ambiente de homologação (I6) e configuração do Supabase versionada (I7) | Anexo F |
| `strict: true` no app (T2) e client tipado nas edges (T3) | Anexo B |
| Contratos e schemas compartilhados entre front e edge (T8, V8) | Anexo B |
| Decompor os 4 maiores handlers (A7); decidir a porta de provedor (A8) | Anexo A |
| Teste de carga do recebimento (T10) e mutação nos módulos críticos (T13) | Anexo D |
| Limpeza do repositório: resíduos fora da `main` (M2, D11) | Anexos A e F |
| SLO de ingestão com alerta e runbook por alerta | Anexo E |
| Ensaios trimestrais de restore e de rollback (I4, A13-4) | Anexos F e E |
| Identidade separada para agentes e revisão automática obrigatória (O6) | Anexo D |
| CSP em modo de bloqueio (S2) e teste de invasão | Anexo C |

## 5. Não auditável nesta rodada

| Aspecto | Por quê | O que faltaria |
|---|---|---|
| Estado atual do cadastro do Auth, política de senha, captcha, SMTP | A Management API do Supabase não está ao alcance (o conector oficial não tem permissão neste projeto) | Token de leitura da Management API, ou conferência no painel |
| PITR, backups, plano e compute, restrição de rede, pooler | Idem | Idem |
| Segredos das edges em produção (se `SIP_PASSWORD` existe hoje) e lista de edges publicadas | Idem | Idem |
| Login pelo domínio publicado e cabeçalhos de segurança servidos (HSTS, CSP) | A rede desta sessão não alcança os domínios do front nem o do Supabase | Teste em navegador ou um job do CI que meça de fora |
| Qual front os atendentes usam hoje (V2 ou V3) | Não há registro de acesso por origem ao alcance | Web Analytics da Vercel ou log das edges por origem |
| VPS do Evolution GO (imagem, backup, disco, antivírus) | O conector da hospedagem está com o acesso expirado | Reconectar o conector |
| Motivo dos 6 deploys `BLOCKED` na Vercel | A API não devolve o motivo | Painel da Vercel |
| Causa das falhas do `E2E logado` | Registrado, não investigado | Leitura do relatório da suíte |
| Efeito real do `.gitleaks.toml` sem regras padrão | Não foi executado | Execução de prova com um segredo falso |
| Vulnerabilidades de dependência por `bun audit` e segredos no histórico do git | Não executados nesta rodada (clone raso). O GitHub mostra 0 alertas do Dependabot e 0 de *secret scanning* | Rodar no CI e ler o resultado |
| EXPLAIN das 20 consultas mais caras | As estatísticas foram zeradas no reinício de 22/12 | Nova medição depois de uma semana de uso |
| Restore real | Não existe ensaio | Ação R6 |

## 6. Decisões que só o dono toma

1. **Cadastro público:** desligar no painel do Auth e aprovar as migrations do R1 (são DDL de produção).
2. **2FA obrigatória:** para quem (admin e supervisor) e com que prazo.
3. **Backup:** PITR (custo mensal) ou dump diário externo (precisa de um bucket fora da plataforma).
4. **Monitor externo e rastreador de erro:** qual serviço, qual plano e para qual canal vai o alerta.
5. **LGPD:** nomear o encarregado; decidir a retenção (o expurgo de 730 dias está desligado contra a política escrita); registrar consentimento.
6. **Regras de negócio paradas desde 03/11:** campanha em horário comercial por padrão, arquivamento aos 30 dias, QR só para admin; e o que "bloquear contato" significa para envio.
7. **Capacidade do banco:** compute maior ou fundir os 9 jobs de 1 minuto.
8. **V2 e V3:** `zappweb.app.br` serve a V3; a V2 está em `app.` e `login.zappweb.app.br`. Qual é o endereço oficial da V2 e quando a V3 sai.
9. **Segredos na Vercel:** remover a integração que injeta os 7 segredos e rotacioná-los.
10. **Limpeza destrutiva:** apagar da `main` os ~223 MB de resíduo (fica em tag), o schema `_bkp_261023` e as tabelas residuais; e o destino das 284 PRs abertas.

## 7. Histórico e comparação com 28/11

| Tema | 28/11 | 25/12 |
|---|---|---|
| Nota ponderada | 6,7 | 6,1 |
| Tabelas / policies / funções | 216 / 524 / 520 | 271 / 583 / 730 |
| Edges | 94 | 101 |
| Migrations | 1.169 | 1.317 |
| Jobs de cron | 30 | 54 |
| Tamanho do banco | 518 MB | 648 MB |
| `CHECK` | 263 | 376 |
| FKs sem índice | 2 | 21 |
| Ciclos de import | 11 | 13 |
| Componentes órfãos | 43 | 17 |
| Baseline de lint | 803 (12/11) | 528 |
| Hooks sem teste | 135 de 541 | 145 de 621 |
| Usuários com 2FA | 0 de 10 | 0 de 11 |
| Mensagens em 7 dias | 11.691 | 4.469 (semana de Natal) |

**Gaps de 28/11 fechados:** teste instável do DB Guard; E2E logado contra a produção; `PRONTO_PRODUCAO.md` desatualizado.

**Gaps de 28/11 abertos:** A-01 (agora descrito por inteiro, P0-1); 2FA; senha mínima; PITR e restore; homologação; infraestrutura como código; `default_workflow_permissions = write`; changelog; resíduos no banco e no repositório; policies por linha.

**Correções à auditoria de 28/11** (ela errou a favor ou contra o sistema): "505 `console.log`" e "54 TODOs" eram erro de escopo (no front de produto são 0 e 0); "ESLint + Prettier" contou o Prettier que nunca roda; "piso de cobertura de 36%" não é imposto em lugar nenhum; Autorização 8 e Operações 8 não tinham lido as edges nem confrontado os documentos de processo entre si.

## 8. PRs abertas que tratam achados deste relatório

Citadas pelo título; o diff não foi lido aqui, então **não está verificado** se cada uma resolve o achado por inteiro.

| Achado | PRs |
|---|---|
| Porta de entrada (R1) | #4570, #4569, #4561, #4546 |
| Leituras do `evolution-api` (R3) | #4564 |
| Origens das edges e verificador de release (R10) | #4128, #3898 |
| Anexo de e-mail regravado (B8) | #4470, #4335 |
| Rastreador de erro no front (R9) | #4357 |
| Dado pessoal em log | #4455, #4454 |
| Tabelas abertas a qualquer autenticado | #4389 |
| Passkey com origem fixa; tokens do Gmail | #4544, #4543, #4547, #4548 |
| LGPD — direitos do titular | #4514, #4499, #4382 |
| Antivírus no upload (rascunho) | #4558, #4555 |
| Host do endpoint de IA | #4571 |
| Atualização de dependências | #4317 |

## 9. Nota final e maturidade

**6,1 de 10 — funcional, com lacunas relevantes.**

O Zapp Web V2 tem engenharia acima do que se espera de uma operação com um mantenedor e agentes de IA: RLS em todas as 271 tabelas, CI com oito portões e actions fixadas, 20 mil casos de teste, deploy de edges com rollback, máquina de estados no banco, mensagens sem nenhuma duplicata em 104 mil. O que o separa de um 8 não é falta de código, é falta de fechamento em quatro frentes: a porta de entrada (quem consegue uma sessão e o que a sessão alcança), a rede de segurança (backup provado, monitor, alerta), os controles que valem de fato (o que é obrigatório no merge, por onde o DDL entra, o que os documentos afirmam) e o fluxo de entrega (284 PRs abertas, inclusive as que corrigem o que este relatório aponta). As três ondas atacam essas frentes nessa ordem.

## Anexos

Pasta [`auditoria-tecnica-20-dimensoes-anexos/`](auditoria-tecnica-20-dimensoes-anexos/README.md):

| Anexo | Dimensões |
|---|---|
| [A](auditoria-tecnica-20-dimensoes-anexos/A-arquitetura-manutenibilidade-qualidade.md) | 1 Arquitetura · 12 Manutenibilidade · 15 Qualidade de código |
| [B](auditoria-tecnica-20-dimensoes-anexos/B-tipagem-validacao-negocio.md) | 18 Tipagem · 19 Validação · 11 Lógica de negócio |
| [C](auditoria-tecnica-20-dimensoes-anexos/C-autenticacao-autorizacao-seguranca.md) | 2 Autenticação · 3 Autorização · 16 Segurança (inclui a tabela das 101 edges) |
| [D](auditoria-tecnica-20-dimensoes-anexos/D-testes-cicd-operacoes.md) | 17 Testes · 5 CI/CD · 20 Operações |
| [E](auditoria-tecnica-20-dimensoes-anexos/E-integridade-logs-observabilidade-operacionalidade.md) | 6 Integridade de dados · 9 Logging · 10 Observabilidade · 13 Operacionalidade |
| [F](auditoria-tecnica-20-dimensoes-anexos/F-performance-documentacao-infraestrutura.md) | 14 Performance · 7 Documentação · 8 Infraestrutura |
| [G](auditoria-tecnica-20-dimensoes-anexos/G-banco-de-dados-ao-vivo.md) | 4 Banco de dados e a conferência ao vivo |
