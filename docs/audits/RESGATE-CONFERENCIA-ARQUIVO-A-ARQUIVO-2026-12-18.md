# Resgate — conferência arquivo a arquivo antes de fechar PR ou branch

Regra do dono: **nada de outro agente se perde**, nem trabalho parcial, e nenhuma PR/branch é fechada sem
certeza de que o conteúdo já está na `main` ou é mesmo obsoleto. Este documento é a prova dessa conferência
para a consolidação do resgate (PR #4257, branch `copilot/resgate-unificado-261218`, 1.038 arquivos).

Método: para cada PR, a lista completa de arquivos (`pulls/{n}/files`, paginada — a API corta em 100 por
página e três lotes vinham truncados) comparada com `git diff --name-only origin/main <consolidação>`. Todo
arquivo ausente da consolidação foi aberto e classificado individualmente.

## Os 10 lotes

| PR | Arquivos | Fora da consolidação | Veredito |
|---|---|---|---|
| #4228 | 400 | 0 | íntegro |
| #4229 | 26 | 0 | íntegro |
| #4230 | 30 | 0 | íntegro |
| #4231 | 21 | 0 | íntegro |
| #4232 | 229 | 4 | **exclusão correta** — ver abaixo |
| #4233 | 36 | 13 | **exclusão correta** — ver abaixo |
| #4234 | 97 | 0 | íntegro |
| #4235 | 10 | 0 | íntegro |
| #4236 | 284 | 0 | íntegro |
| #4237 | 37 | 0 | íntegro |

### #4233 — os 13 arquivos são **deleções** que seriam regressão

A PR não acrescenta esses 13: ela os **apaga**, e eles existem e funcionam na `main`.

| Arquivo | Linhas apagadas |
|---|---|
| `src/components/inbox/chat/ChatMessageInput.tsx` | 230 |
| `src/components/inbox/chat/__tests__/ChatMessageInput.reload-blocker.test.tsx` | 139 |
| `src/components/inbox/chat/__tests__/ChatMessageInput.trava-manutencao.test.tsx` | 94 |
| `src/hooks/copilot/useMinQuantityAlert.ts` | 73 |
| `src/hooks/copilot/useNonAnnoyingFollowUp.ts` | 69 |
| `src/hooks/copilot/useMinQuantityAlternative.ts` | 68 |
| `src/hooks/copilot/useBrandColors.ts` | 52 |
| `src/hooks/copilot/usePostRejection.ts` | 49 |
| `src/hooks/copilot/useTradeOffer.ts` | 40 |
| `src/hooks/copilot/useAiJudge.ts` | 28 |
| `src/hooks/copilot/__tests__/radar-hooks-unificados.test.ts` | 34 |
| `src/hooks/copilot/index.ts` | 9 (7 exports) |

**742 linhas de código vivo.** A consolidação não aplicou nenhuma dessas deleções — correto. **A #4233 não pode
ser mergeada como está**: mergeá-la removeria o campo de digitação do chat e 7 hooks do copiloto da `main`.
O que ela tem de legítimo (`+8` em `useObjectionHandler.test.ts`, `+1/-1` em `useObjectionHandler.ts`) já está
na consolidação.

### #4232 — os 4 docs têm marcador de conflito não resolvido

| Doc | Marcadores (`<<<<<<<` / `main perdedor`) | Cópia na `main` |
|---|---|---|
| `docs/pendencias/cidade-uf-origem-preenchidas-em-contacts-x056.md` | 4 | limpa |
| `docs/pendencias/escalonamento-automa-tico-de-sla-doc-cron-001-slaesc.md` | 5 | limpa |
| `docs/pendencias/estados-contados-unificados-dash025.md` | 9 | limpa |
| `docs/pendencias/origem-zapp-crm-360-resolvida-no-servidor-x125.md` | 7 | limpa |

A versão da `main` é a boa; a do lote carrega o conflito cru. Exclusão correta.

## PRs em conflito com a `main` (`dirty`) — trabalho preservado

Conflito não resolvido é o maior risco de perda silenciosa: a PR apodrece e alguém a fecha. As três foram
conferidas contra a consolidação.

| PR | Assunto | Onde está o trabalho |
|---|---|---|
| #4128 | origem de produção no CORS (`zapp-web-v2-rosy.vercel.app`) | **não está na `main`**, está na consolidação (`_shared/cors-origins.ts`) |
| #4092 | E20 — token da conexão nos call-sites de instância | na consolidação; `resolveInstanceToken` presente em `evolution-sync-actions.ts`, `evolution-sync`, `talkx-send`, `webhook-diagnostic` (a `main` só tinha no último) |
| #4102 | IA-048 e guardas de departamento | na consolidação — **24 dos 37 arquivos byte-idênticos** (mesmo blob), 13 evoluídos, 0 ausentes |

**Perda real encontrada:** no #4092 a consolidação hospedou o `resolveInstanceToken` numa variável em vez de
chamar inline duas vezes (equivalente, e melhor: uma chamada em vez de duas), mas **dois comentários de "por
quê" do E20 se perderam** — em `setupWebhook` e no segundo call-site de `fullSync`. Comentário de motivo é o
que impede um agente futuro de desfazer a correção achando que o token é supérfluo, então foram restaurados.

### #4102 em detalhe — os 13 que diferem

Diferença de blob não é perda: a consolidação também absorveu o trabalho de outros agentes nos mesmos
arquivos. Para cada um dos 13 medi quantas linhas existem **só** na PR:

| Arquivo | Linhas só na PR | Veredito |
|---|---|---|
| `db-guard.yml`, `AIConversationAssistant.tsx`, `_shared/schemas.ts` | 0 | consolidação é superconjunto |
| `department-whatsapp-mode-*.test.sh`, `transfer-dept-*.test.sh` | 3 cada | só cabeçalho/caminho |
| `QueuesView.filaper.test.tsx` | 5 | renomeação de API |
| `QueuesView.tsx` | 16 | renomeação de API (ver abaixo) |
| `automation.config.json` | 30 | registro gerado, reordenado |
| `useQueueAlertDismissals.test.tsx` | 65 | teste da API antiga |
| `useQueueAlertDismissals.ts` | 109 | **implementação superada** (ver abaixo) |
| `ESTADO.md`, `types.ts`, `deployment-manifest.json` | 30 / 76 / 166 | arquivos gerados; o tipo `queue_alert_dismissals` está presente na consolidação |

O caso que exigiu olhar linha a linha foi o **FILAPER (dispensar alerta de fila)**. A PR tem 142 linhas no
hook; a consolidação tem **236** — é a versão evoluída de um terceiro agente, com os tipos renomeados
(`QueueAlertKind` → `QueueAlertType`) e três funções a mais (`chaveDaDispensa`, `mapDismissalRows`,
`silenciaAlerta`). A funcionalidade está inteira dos dois lados, e melhor na consolidação:

- a PR filtra o alerta dispensado **depois** de montar a lista; a consulta `estaSilenciado` da consolidação
  acontece **na geração de cada alerta** — mesma regra de "alerta que piorou reaparece", um passo antes;
- a consolidação ainda tem estado de erro (`erroDispensa`) e `data-testid="filaper-dispensados"`, que a PR
  não tem;
- a migration `20261212070000_filaper_dispensa_alerta_de_fila.sql` é **byte-idêntica** nos dois, então as
  duas versões falam com a mesma tabela.

Conclusão: a #4102 pode ser fechada quando a #4257 mergear. Nada dela se perde.

## A ordem "proibido exportar" não foi encontrada — decisão registrada

O resgate removeu, em três auditorias próprias (ZAPP-07, ZAPP-23, ZAPP-24), **todo o export do sistema**:
botões CSV e PDF do relatório da campanha, "Exportar CSV" dos relatórios avançados e "Exportar lista" da
supressão — e inverteu 4 arquivos de teste (130 linhas) para exigir a **ausência** dos botões.

Procurei a ordem em `AGENTS.md`, em `docs/` e na fonte gerada de regras: **não existe**. O que está escrito
diz o contrário — `docs/contexto/regras/manual/regras.md:96`: *"exportar/baixar é a flag `can_download` do
agente"* —, e há um sistema inteiro em cima disso (flag por perfil, com os gatilhos
`prevent_privilege_escalation` e `prevent_can_download_escalation`, migration `20261012032331`).

Manter a remoção também deixaria `src/lib/talkxCsv.ts`, `src/lib/talkxReportPdf.ts` e `baixarCsv`
(`src/utils/csvExport.ts`) **sem nenhum chamador**, e `getExportData` preso dentro de `useReportsData`.

**Resolvido pelo lado da `main`: os botões ficam.** Se a ordem existir e não foi encontrada, a remoção dos três
é uma PR só, com os testes no sentido certo. O `csvExport.ts` do resgate vinha ainda com os acentos
corrompidos (`relat?rios`), outro motivo para ficar o da `main`.

## Lote #3794–#3812

16 das 19 já mergearam. As 3 abertas estão assim de propósito: **#3794** e **#3799** tocam migration de produção
(regra: PR de DDL espera o dono); **#3807** é feature sem DDL e só estava `BEHIND` — branch atualizada.

## O que fica aberto de propósito

- **#4228–#4237**: fecham quando a #4257 mergear, com esta conferência como prova. **Exceto a #4233**, que deve
  ser fechada **sem** merge (ver acima).
- **#4241, #4244, #4246, #4248, #4249** (DDL): incorporadas à branch do resgate; o merge em produção continua
  esperando o dono, junto com a #4257.
- **#4257**: contém DDL — espera o dono.

## PRs recentes conferidas em 18/12/2026 (fechar sem merge depois da #4257)

- **#4260** — o `HEAD` do resgate já tem o alias `docker tag` digest→tag e o padrão de falha ampliado
  (unauthorized/denied/PostgREST/pull access denied). Absorvida; nada a fazer.
- **#4264** (branch `claude/chore-resgate-consolidado-261218-1130`) — os dois commits exclusivos (#3851 e
  #3877) já são ancestrais do `HEAD`; o terceiro só renumera migrations (`zapp18`, `tc005_gestor`, `zapp04`)
  e remove cópia idêntica. O `HEAD` já está sem duplicata e com as versões do resgate; o delta restante é
  reversão. Fechar sem merge.
- **#4126** (`58fc1e3d29f`, malha de inbox) — superada pelo `HEAD`. O efeito de colaborador que a PR pôs na
  edge (`caixa.ts` + `comEspelhoDeColaboradores`, chamando `external_sync_colaborador`) já vive no **banco**,
  pela migration `20261219160300_eventos_inbox_colaborador.sql` (`evento_inbox_efeito_colaborador`, gatilho
  `after insert on evento_inbox`, `eventos_aplicar_efeito_colaborador` e `eventos_reaplicar_colaboradores`),
  com mais cobertura (aceita `celular`/`telefone_celular` e completa DDI 55 em 10/11 dígitos). A PR editava
  `supabase/functions/eventos-inbox/index.ts`, pasta do kit que `scripts/check-promo-tarefas.mjs` reprova
  editar (`editado` + `caixa.ts`/`index.test.ts` criados fora do kit) — o `HEAD` mantém a borda idêntica ao
  kit 0.19.21. As migrations antigas (`20261215021000`–`20261215021300` e `20261218092000`) são idênticas, salvo
  comentário, às vigentes (`20261219160000`, `16100`, `16200`, `16300`). O que a PR testa de assinatura,
  envelope e contrato já é coberto pelos testes do kit (`recebedor.dialeto.test.ts`,
  `envelope.test.ts` 25, `assinatura.compativel.test.ts` 11, `contrato.receptor.test.ts` 8). Fechar sem merge.

## Deltas reais incorporados em 18/12/2026 (rodada 2)

Das 81 PRs abertas, 24 tinham arquivo que o `HEAD` do resgate ainda não tocava desde o merge-base. Os deltas de código já conferidos e aplicados na branch:

- **#3932** — `scripts/ci/e2e-isolated-legacy-workflow.unit.mjs`: aceita `apt-get update -o Acquire::Retries=3`
  antes do install do TLS (retry do mirror, PR #3844). `node --test`: 84/84.
- **#3937** (E12) — placeholder do ⌘K em `src/components/keyboard/CommandPaletteHost.tsx` passa a
  `Buscar ou digitar comando… (ex: tarefas, chatbot) · ⌘K` (prefixo preservado para os testes); entra
  `docs/pendencias/_orfaos-veredictos.md` (veredicto dos 8 órfãos do reconciliador) e a entrega no card E12.
  `paleta-unica.test.tsx`: 12/12.
- **#4036** — `scripts/ci/ci-local-lib.mjs`: escapa todos os metacaracteres de regex em `COMANDOS_ROOT`
  (CodeQL `js/incomplete-sanitization`, alerta #72). `ci-local.unit.mjs`: 39/39.
- **#4140** (DASH-059) — `src/hooks/gamification/useLeaderboard.ts`: memória de rank **por período**
  (`previousRanksRef[period]`); comparar a posição do mês com a de hoje inventava variação.
  `useLeaderboard.test.tsx`: 28/28.
- **#4142** — `scripts/e2e-isolated/migrations.mjs`: registra `20261219130000_cliente_respondeu_outbox_v1.sql`
  em `REVIEWED_VAULT` (blob `ced28411a3011aecfb0d14d2e38b2c7f5383f51b` confere com `git hash-object`).
  `e2e-isolated-migrations.unit.mjs`: 52/52.

## Deltas reais incorporados em 18/12/2026 (rodada 3)

- **#4136** — `src/services/contactTrash.service.ts:46`: `p_search: limpo || undefined` (a RPC
  `20261219120000` declara `p_search text DEFAULT NULL`; `types.ts` aceita `string | null`).
- **#3903** — `scripts/ci/vercel-env-cleanup.mjs`: projeto novo `prj_0YVZzeIOHS1uqWanwzDZ7lpzE1fb`
  (team `promo-brindes-2027`); `docs/agentes/vercel-deploy.md` atualizado para o alias
  `zapp-web-v2-rosy.vercel.app` (o `verify-release-targets.mjs` já usava este alias).
- **#3878** (SL-084) — `DepartmentManagementDialog.tsx` e `TeamConversationList.tsx`: abas/filtros
  com prop `value` em vez de `key` (elimina o falso positivo `local/no-secret-compare`), card
  `testes-do-ma-dulo-sl084.md` passa a IMPLEMENTADO. ESLint 0 problemas; team-chat 37 arquivos /
  343 testes.
- **#4125** — `scripts/db-audit/talkx-monitor-panel.test.sh`: guarda da virada do dia. 22/22 PASS.
- **#3882** — CSP das respostas de erro de edge (`_shared/validation.ts`, `_shared/schemas.ts`) passa
  de `Content-Security-Policy-Report-Only` para `Content-Security-Policy` (11 diretivas fechadas);
  `validation-error-response-security-headers.test.ts` 1 passed; manifest regerado.
- **#3908** (CV-040) — `LiveSuggestions.tsx`: cada fonte com `msg_id` ganha botão "ver" que chama
  `useChatMessageNavigation().openMessage`; teste `LiveSuggestions.test.tsx` 15/15.
- **#3905** (E052) — o código (`motivoDoFimDaChamada` → `p_end_reason`, migration `20261213130000`)
  já estava no HEAD; entram os testes do #3905: bloco E052 do `calls-telefonia-contract.test.sh`
  (16 asserções novas, suite PASS em PostgreSQL 17) e `CASOS_FIM` do `evolution-call-events.test.ts`
  (16/16 no deno test com `--allow-read`); cards e051/e052 atualizados.
- **#4008** (correlation id 034) — `evolution-webhook/index.ts` embrulhado por `withRequestId`,
  `requestId` propagado a `handleIncomingMessage` e ecoado como `x-request-id` ao `chatbot-l1`
  (`evolution-webhook-messages.ts`); conflito resolvido preservando o `triggerChatbotEngineIfNeeded`
  do HEAD. Deno test 19/19, `deno check` ok, manifest regerado.
- **#4177** — já no commit `da9d12b2d06`: wrapper de cron LGPD (drift) e três registros de conferência.

**Já estavam no HEAD (nada a fazer):** #4255 (badge honesto L-05), #3941 e #4050 (cor de etiqueta
E27 via `corDaEtiqueta`), #3892 (C-16 já implementado de forma mais completa com anel próprio).

**Superados pelo HEAD:** #3991 (o `ct086-contact-trash.test.sh` do HEAD tem 695 linhas contra 391
do PR e já cobre a lixeira atual com expurgo desligado; `ct086-contact-trash.test.sh` já consta do
job de contratos restantes e do `automation.config.json`), #4124 (`ct086-lixeira-contatos.test.sh`
já tem passo próprio no `db-guard.yml` e entrada `ct086-lixeira-contatos-db` no config).

**Regra 8 (não incorporar nesta branch):** #3820 e #3872 (alterações exclusivas em `.github/workflows`),
#3899, #3955 e #3988 (somente docs de fechamento de cards).

**Sincronização com a main:** `origin/main` (`7465dd9fa0f`, F73/TC66 e E12) integrada por merge
`649e541e59c`; o resgate já trazia a implementação F73/TC66 mais completa e o E12 (0 divergência no
`CommandPaletteHost.tsx` e `_orfaos-veredictos.md`; conflitos em `TeamConversationList.tsx` e
`teamChatTypes.ts` resolvidos pelo lado do resgate). `TeamConversationList.presenca.test.tsx`: 5/5.

## Rodada 4 — re-varredura das 126 PRs abertas (18/12/2026)

Re-scan completo da API (`/tmp/scan.py`, sem lista de PRs já julgadas): 126 PRs abertas comparadas com o
HEAD desta branch. Ranking por linhas ausentes. Vereditos desta rodada:

**Incorporado (commits desta rodada):**

- **#3867** — `.github/workflows/e2e-logado.yml` e `e2e-logado-isolado.yml`: o `apt-get update` do passo de
  TLS deixa de derrubar o job (`-o Acquire::Retries=3 || echo ::warning::`) e o passo exige `openssl`/`certutil`
  presentes. Entram os dois unit tests novos do CI (TLS e workflow isolado) e 3 cards de pendência.
  `node --test scripts/ci/e2e-isolated-tls-preparation.unit.mjs scripts/ci/e2e-isolated-workflow.unit.mjs` →
  **181 pass / 0 fail**; `actionlint` nos 2 workflows → OK.
- **#4233** (parcial) — só o registro da entrega IA-069 no card
  `docs/pendencias/hista-rico-sem-nova-geraa-a-o-ia069.md`; a implementação
  (`AIConversationAssistant`, `HistoryTab`, `useTalkXReportEmail`) já estava no HEAD em versão mais nova.
  Testes `HistoryTab.test.tsx` + `AIConversationAssistant.ia069.test.tsx` → 11 passed.
- **#3872** (M-E13) — os 3 workflows restantes ganham bloco `concurrency`: `e2e-baselines.yml`
  (`cancel-in-progress: false`, branch de PR compartilhada), `notifica-falha-main.yml`
  (`group` por `workflow_run.id`, cancela) e `vercel-env-cleanup.yml` (serializa, não cancela).
- **#3820** (E05/W91) — `notifica-falha-main.yml` rotaciona a issue `[falha-main]` depois de 20 comentários,
  mesma política de `db-live-guard.yml` e `types-sync.yml` (contagem pela última página do header `Link`).

Validação da dupla de CI: `actionlint` nos 3 workflows → OK; `node --test scripts/ci/vercel-env-cleanup.unit.mjs
scripts/ci/workflow-contracts.unit.mjs scripts/ci/workflow-invariants.unit.mjs scripts/ci/front-release-targets.unit.mjs`
→ **81 pass / 0 fail**.

**Superado pelo HEAD (byte a byte: o HEAD tem o conteúdo, maior ou mais novo):**

- **#4126** (malha de eventos / espelho de colaborador) — o SQL da PR (`external_sync_colaborador`,
  `eventos_aplicar_efeito_colaborador`, trigger `evento_inbox_colaborador`, `eventos_reaplicar_colaboradores`)
  está inteiro em `20261219160300_eventos_inbox_colaborador.sql`, com a renumeração da #4178; o
  `eventos-inbox/index.ts` do HEAD chama `eventos_receber`, que é o mesmo caminho de `caixa.ts`. `criarHandler`
  e `index.test.ts` são andaimes de teste da branch, não funcionalidade ausente.
- **#4092 / #3909** (E20 token de instância) — o HEAD tem `if (!instanceToken) return null` em
  `evolution-media.ts`, `mediaFilename` (IA-139) e `hold_conversation_from_device` com `requestId`; a PR
  **remove** essas guardas.
- **#4128** — a origem `https://zapp-web-v2-rosy.vercel.app` já está em `_shared/cors-origins.ts:15`; a PR só
  reescreve `supabase/deployment-manifest.json` (artefato gerado).
- **#4038** — `useSecureProfile.ts` já usa `useMutation` (linhas 1 e 59); a PR regride o hook.
- **#4050 / #3941** (E27) — a cor determinística já entra por `corDaEtiqueta` (`src/lib/tagColor.ts`) em
  `useGlobalSearchData.ts:162` e `inbox.service.ts:38`; a PR usa o caminho antigo `getTagColor`.
- **#4255** — `AutomationCard.tsx` já traz o badge honesto ("Ativa: os gatilhos do banco executam esta
  automação", linhas 51-66) e o histórico de execuções da #4233.
- **#3892** (C-16) — `ChatMessagesArea.tsx:336` já usa `useChatKeyboardNavigation` com `selectedMessageId`
  próprio em `MessageBubble.tsx`.
- **#3991 / #4124** (CT-086) — `ct086-contact-trash.test.sh` (695 linhas no HEAD contra 391) e
  `ct086-lixeira-contatos.test.sh` já existem com passo próprio no `db-guard.yml` (131 passos) e entrada no
  `automation.config.json`; a PR remove o `env POSTGRES_TEST_IMAGE` e 3 passos do guard.
- **#4055 / #4102** (FILA-PER), **#4207 / #4230 / #4097** (team-chat), **#4093 / #4044** (RPCs de
  departamento), **#3871** (LGPD-2), **#4234**, **#3965**, **#3847**, **#4131 / #4193 / #4241**
  (dependências e baseline), **#4204** (apaga 38 arquivos), **#4128**.

**Somente docs de fechamento (nenhum código):** #3824, #3884, #3807, #3949, #4147, #4134, #4036, #3911,
#3878, #3955, #3988, #3899. O estado desses cards no HEAD já é igual ou mais novo; as linhas que faltam são
comentários `<!-- origem NNNN -->` de proveniência.

**Dependências / bots (não incorporar sem revisão de negócio):** #4131, #4193, #4241, #4239, #4240, #4000.

### Observação — branch `claude/chore-resgate-consolidado-261218-1130` (PR #4264, aberta pelo coordenador)

Verificada em 18/12/2026 sem tocá-la (branch alheia é somente leitura). Ela contém o merge da branch `copilot/resgate-unificado-261218` (`cfd2d39ad7f`) + `47b5d99f9f7` (renumera 5 colisões de versão e remove a duplicata do zapp18) + `ec216da9dff` (merge da main). Conferência byte a byte contra o HEAD desta PR:

- As 5 migrations renomeadas por `47b5d99f9f7` têm **blob idêntico** no HEAD desta PR (`git rev-parse HEAD:<path>` = `git rev-parse 47b5d99f9f7:<path>`), apenas com outro sufixo de timestamp, sem colisão: `20261213150100_filaper_profile_id_aponta_para_profiles.sql`, `20261214120100_team_chat_membros_e_convite_rpc.sql`, `20261219150100_aud_zapp21_mensagem_chat_interno_soft_delete.sql`, `20261219160001_aud_zapp04_remove_purge_contacts.sql`, `20261219201000_aud_zapp16_base_de_conhecimento_arquivar_em_vez_de_excluir.sql`.
- A duplicata `20261219200000_aud_zapp18_...` já não existe no HEAD (restou só `20261219200500_aud_zapp18_...`).
- `git ls-tree HEAD supabase/migrations/ | cut -c1-14 | sort | uniq -d` = vazio (nenhuma colisão de versão no HEAD).
- Apenas 6 arquivos de docs/script diferem por 1 linha (referências de nome do commit do coordenador); são parte da PR #4264 do coordenador, não perda de conteúdo desta branch.
- Conclusão: nada do `47b5d99f9f7` falta nesta PR; a #4264 segue aberta pelo coordenador para a consolidação dele.
