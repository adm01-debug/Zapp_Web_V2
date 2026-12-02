# Resgate de PRs e branches — Zapp Web V2 (02/12/2026)

`main` no início: `f3904f1` (PR #3521). 22 PRs abertas, 20 branches de agente + 4 de bot.
Nenhuma branch foi apagada. Nenhuma PR de outro agente foi editada, fechada ou force-pushed:
toda correção saiu em branch nova criada nesta sessão, com commit de merge preservando a origem.

## 1. Como cada PR foi tratada

### Entraram na fila serial de merge (auto-merge squash) sem precisar de código novo
Estavam só `behind` e com todos os checks verdes.

| PR | Entrega | Evidência |
|---|---|---|
| #3522 | Filas: distribuição, sticky, limite por atendente, transbordo e pausa (DIST-CFG, PAR-077) | checks verdes em `1cb5cfa`; 1 job vermelho depois do update por teste de horário da `main` (ver §4) |
| #3520 | Chat de equipe por código, catálogo sem carrinho, Talk X sem rascunho morto (C-03/C-17/C-11) | checks verdes em `d936ba5` |
| #3517 | Telefonia em Sheet <1280px, lista compacta no celular, gutter em Tarefas (T77, E15, A11Y-09) | checks verdes em `661cde7` |
| #3515 | Team Chat: presença real e saída de grupo com promoção de dono (F73/TC-66, F46/TC-004/TC-38) | checks verdes em `f4a0081` |
| #3514 | Multiplix: conexão de envio, capacidades da conexão, públicos salvos com exclusões (F60, F75) | checks verdes em `66006bc` |
| #3525 | Dependabot: 18 pacotes, **nenhum major** (conferido pacote a pacote no corpo da PR) | checks verdes em `ed20c18` |

### Corrigidas em branch nova (supersede), porque a branch de origem é somente leitura

| PR nova | Substitui | Causa corrigida |
|---|---|---|
| **#3529** | #3498, #3501, #3504, #3511, #3518 | Conflito das cinco no mesmo arquivo gerado `supabase/deployment-manifest.json` + 2 colisões reais de desenho (ver §2) + `docs/talkx/ESTADOS.md` desatualizado |
| **#3530** | #3516 | Conflito em `playwright.config.ts` (as duas pontas somavam specs ao mesmo `testIgnore`) — ficaram as duas |
| **#3531** | #3513 | `Contrato DB offline` / `Node CI Scripts` reprovavam porque `docs/talkx/ESTADOS.md` não havia sido regerado |
| **(inventário)** | destrava #3453 | `docs/DB-INVENTORY.md` não cobria `sla_violations` nem `conversation_ownership`, que existem no banco |

### AGUARDANDO O DONO — verdes/prontas, mas tocam ponto que a regra reserva para você

| PR | O que é | Por que precisa de você | Prova no banco oficial |
|---|---|---|---|
| **#3476** | cron de rebalanceamento de filas passa a rodar como `service_role` (PAR-078) | DDL em produção (fluxo `db-migrate.yml`) | **cron `run_queue_rebalance` (jobid 43) falhou 576 vezes em 48h** com `ERROR: authentication_required` em `resolve_contact_guard_actor()`; última falha 02/12 03:00 UTC. O rebalanceamento de filas está morto. |
| #3459 | `delete_contact`/`delete_contacts` passam a apagar os dados do Copiloto RADAR (CV-115, LGPD) | DDL em produção | `pg_get_functiondef` das duas funções **não** cita `copilot_sessions` hoje: excluir contato não apaga RADAR |
| #3458 | `auto-close-conversations` fecha conversa de verdade e roda por cron (PK-01) | DDL em produção + `scripts/db-audit/known-violations.json` | **nenhum cron** de `auto-close-conversations` existe no banco (0 jobs) |
| #3440 | expurgo e anonimização por prazo (LGPD-1) | DDL em produção | 7 funções de purge/anonimização já existem; a da LGPD-1 (`20261128190000`) **não** está no ledger |
| #3463 #3464 #3465 | Dependabot de actions (`codeql-action`, `actions-misc`, `ossf/scorecard-action`) | mexem em `.github/workflows` | vermelho atual é o teste `TalkXCampaignScheduled.start-guard` **já corrigido na `main`** pela #3528; basta atualizar a branch |

### Já resolvido na `main` por outro caminho — nada a recuperar

| Branch / PR | Conclusão | Evidência |
|---|---|---|
| `claude/fix-talkx-conversao-source-261128-2333` (sem PR) | o 422 do `POST convert` já não acontece | `supabase/functions/talkx-link/index.ts:281` usa `source ?? "api"` e o CHECK `talkx_conversions_source_check` aceita `api`; erro de source inválido vira 422 tratado (`index.ts:289-301`) |
| `claude/chore-desliga-bitrix-261128-2333` (sem PR) | decisão de negócio invertida: Bitrix continua ligado | `main` mantém o card e a `BitrixIntegrationView` (`IntegrationsHub.tsx:36,67`) e a #3519 ainda **amplia** a integração (L-25) |
| #3427 (fechada sem merge) | GRANT da trilha de teste do Talk X **está** aplicado | migration `20261127160000_talkx_test_sends_grant_read.sql` na `main` e no ledger; `has_table_privilege('authenticated','talkx_test_sends','SELECT') = true` |
| #3431 (fechada sem merge) | PD-79 reentrou pela #3433 | `supabase/migrations/20261127200000_pd79_outbound_post_started.sql` na `main` |
| #3428 (fechada sem merge) | reauditoria de Actions entrou pela #3403 | commit `f9097fe74` na `main` |
| #3466 (fechada sem merge) | grupo de deps mais antigo | substituída pela #3525 |
| #3453 (`automation/types-sync`) | artefatos do bot já estavam velhos (snapshot de 30/11 diz 434/243 execuções; o banco hoje tem 451/257) | o bot regenera; o que travava era o inventário, corrigido agora. `anon_execute = 0` nos dois — nenhuma permissão foi ampliada |

## 2. Colisões reais de desenho resolvidas (as duas pontas preservadas)

1. **`src/hooks/business/useDemandPrediction.ts`** — DASH-076 (#3498: observado × estimado, faixa
   tirada dos dados, backtest de erro) × DASH-079 (`main`: RPC agregada, `message_count` bigint que
   chega como texto, resumo imune a NaN/±Infinity). Ficou o desenho novo **com** o endurecimento
   da `main` (`paraNumero()` dentro de `buildDemandSeries`, filtro `Number.isFinite` no resumo) e o
   teste da `main` reescrito para o contrato novo, sem perder asserção.
2. **`src/components/ai/ChurnPredictionDashboard.tsx` + `churnRisk.ts`** — `main` tinha
   `CHURN_INDEX_METHOD` e o rótulo `source` ('Estimativa local'/'Servidor (mensagens)'); a #3504
   trocou `source` por `origin/originDetail/originAt` + `InfoOriginBadge`. Ficaram os dois: o selo
   de origem da #3504 **e** o texto do método e o rótulo da `main`, agora derivado de
   `originDetail` (`rotuloOrigem`), para os testes IA-006/IA-113 continuarem valendo.
3. **`src/components/talkx/TalkXWizardDelivery.tsx`** — X133 (`main`: `talkx_settings`, janela
   "não perturbe", teto diário por conexão) + X131 (#3511: duração vinda do resumo do servidor).
   As duas informações aparecem juntas no passo 3.
4. Blocos de teste aditivos em `send-scheduled-report/index.test.ts` e
   `AIConversationAssistant.ia048.test.tsx`: ficaram os dois lados.

## 3. Nada foi afrouxado

Nenhum diff mergeado por esta sessão adiciona `@ts-ignore`, `eslint-disable`, `.only`, `skip` de
teste, nem toca `.github/workflows`, `known-violations.json`, `replay-known-failures.json` ou
`github-settings-baseline.json`. Nenhum `--no-verify`: todo push passou por
`typecheck-ratchet` + `lint-ratchet` + `check-migration-drift`.

## 4. Achados fora do escopo das PRs (não corrigidos aqui)

1. **E2E logado morto na `main`** — CORRIGIDO na PR #3535 nesta sessão. O grupo `authenticated`
   falhava antes de rodar qualquer teste, em `restore-versioned-routine-owners`, com
   `[ownership] reason: sql-process-failed`: o SQL de `scripts/e2e-isolated/routine-ownership.mjs`
   levanta `isolated_owner_precondition_rejected` (`ON_ERROR_STOP=1` ⇒ psql sai != 0) quando o
   SHA256 de `pg_get_functiondef` de alguma das 8 rotinas cravadas difere. Último run verde na
   `main`: 29/11 10:33 UTC (`3a12cbb`); a `20261127200000_pd79_outbound_post_started.sql` entrou
   em 29/11 21:54 BRT (#3433) e redefiniu `claim_outbound_message` e `mark_outbound_post_started`
   sem atualizar os hashes. Para essas duas, o corpo da migration bate md5 exato com o de produção
   (`852df0ff…` e `3bf8b4ed…`), então os hashes novos são os do replay. O hash de
   `enqueue_outbound_message` foi **mantido**: nenhuma migration a tocou depois de 13/11 e o
   replay segue produzindo o valor de 14/11 (#3069). Produção devolve outro SHA para ela só porque
   guardou a função sem os comentários `--` (6.105 caracteres contra 8.433 no arquivo); normalizado,
   o md5 é o mesmo (`4aecf18dae10e4756e39fd2cfc0d2d2a`) — mesma lógica, mesma checagem de
   `send_messages`, sem efeito em produção. Até o primeiro run verde do `e2e-logado.yml` na `main`,
   os fluxos 1, 5, 6, 7 e 8 de `docs/PRONTO_PRODUCAO.md` seguem sem prova de E2E.
2. **Erro sem CORS no `talkx-link`** — as respostas 422 e 500 do `POST convert`
   (`supabase/functions/talkx-link/index.ts:299,302`) não mandam `getCorsHeaders(req)`, só o sucesso
   manda. Chamada de browser vê erro de CORS em vez da mensagem.
3. **Teste dependente de horário** — `src/hooks/analytics/__tests__/sentiment-vocabulario.test.tsx`
   datava as análises com `Date.now()` em constante de módulo; run que cruza a meia-noite de
   São Paulo zerava o balde "hoje" e derrubava a CI sem mudança de código (aconteceu no run
   46798234739). Corrigido na #3529 com relógio fixo.

## 5. NÃO VERIFICADO

- Deploy no Vercel: `api.vercel.com` responde `403 invalidToken` para esta sessão; a confirmação de
  deploy foi feita pelo run do workflow `front-release-targets.yml`, não pela API do Vercel.
- Artefato `routine-ownership.json` dos runs de E2E: download bloqueado pelo proxy de saída
  (`productionresultssa5.blob.core.windows.net` recusado), então os hashes reais observados pela CI
  não foram lidos — a conclusão do §4.1 vem do banco oficial e do código, não do artefato.

## 6. Prova byte a byte de que nada foi perdido na integração (#3529)

Método: para cada uma das 5 branches, todas as linhas **adicionadas** pela branch (diff contra o
merge-base com a `main`, ignorando `.md` e arquivos gerados) foram procuradas, uma a uma, no
conteúdo da branch integrada.

| Branch de origem | Arquivos da PR | Ausentes | Linhas adicionadas não encontradas |
|---|---|---|---|
| `claude/fix-dashboard-periodos-rotulos-261201-0458` (#3498) | 41 | 0 | 3 — as 3 substituídas de propósito em `useDemandPrediction.ts` |
| `claude/fix-ia-anexos-transcricao-261201-0531` (#3501) | 35 | 0 | 0 |
| `claude/feat-memoria-citacoes-origem-261201-0608` (#3504) | 30 | 0 | 3 — `findByText('80%'/'88%')`, virou `80/100`/`88/100` (formato da `main`, IA-006) |
| `claude/feat-talkx-crm-resumo-261201-0724` (#3511) | 21 | 0 | 1 — a mesma linha, agora somando o teto diário do X133 |
| `claude/fix-conexao-banner-chips-261201-0901` (#3518) | 23 | 0 | 0 |

As 7 divergências são, uma por uma, as reconciliações descritas no §2 — nenhuma perda acidental.
As 3 de `useDemandPrediction.ts`:
`const chave = ...` e `contagem.set(... + b.message_count)` viraram a versão com `paraNumero()`
(bigint como texto, DASH-079), e `d.actual !== undefined` virou
`typeof d.actual === 'number' && Number.isFinite(d.actual)`.
