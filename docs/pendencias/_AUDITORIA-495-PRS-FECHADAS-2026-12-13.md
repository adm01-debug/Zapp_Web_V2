# Auditoria das 495 PRs fechadas sem merge — 13/12/2026

Escopo: toda PR **fechada sem merge** do repositório (`gh pr list --state closed`, 495 unidades) foi
conferida contra `origin/main` (`7e05125eb4a5`, 13/12/2026 15:46) para responder a uma pergunta única:
**existe trabalho de outro agente de IA que se perdeu por ter sido descartado?** A resposta, com a
evidência abaixo, é **não** — nenhuma PR fechada sem merge carrega trabalho recuperável que a `main`
ou uma PR aberta ainda não entregue.

## Método (por que isto é possível)

`refs/pull/<n>/head` **sobrevive à exclusão da branch**, então toda PR fechada pode ser auditada byte a
byte mesmo depois do `git push --delete`:

```bash
git fetch origin +refs/pull/<n>/head:refs/audit/<n>
git merge-base origin/main refs/audit/<n>
```

Para cada PR foram comparadas as **linhas que ela adiciona** (`git diff -U0 <merge-base> <PR>`), uma a
uma, contra o conteúdo do mesmo arquivo na `main`. Três armadilhas foram tratadas explicitamente:

1. **`git diff --stat origin/main <branch>` mente** em branch antiga: o "−1600 linhas" é a branch estar
   atrás da `main`, não trabalho perdido. Por isso a comparação é linha a linha no arquivo final.
2. **Renomeação não é perda.** Uma implementação posterior pode entregar a mesma função com outro nome
   (`ContactTrashDialog` → `ContactsTrashDialog`, `list_deleted_contacts` → `contacts_trash`). Toda
   divergência de símbolo foi conferida à mão antes do veredicto.
3. **Valor derivado não é perda.** `supabase/deployment-manifest.json`, `types.ts` e catálogos mudam de
   número a cada release; divergência neles é ruído, não funcionalidade.

## Resultado por categoria

| Categoria | PRs | Veredicto |
|---|---|---|
| Incorporada (HEAD ancestral da `main` ou conteúdo final idêntico) | 81 | seguro |
| Só comentário/documentação divergem | 102 | sem comportamento a recuperar |
| Comportamento diverge em arquivo que **existe** na `main` | 209 | superada ou em PR aberta — tabela abaixo |
| Arquivo criado pela PR **ausente** da `main` | 103 | 74 são dossiês/artefatos; 29 caem nos itens abaixo |

### As 13 migrations que só existiam em PR fechada

Nenhuma delas foi descartada: cada uma reencontra um destino verificável.

| Migration órfã | PR fechada | Destino verificado |
|---|---|---|
| `20261213140000_filaper_queue_alert_dismissals.sql` | #3924 | **aberta #3845** — mesma `useQueueAlertDismissals`, mesmo card, mesmo DDL com carimbo `20261212070000_filaper_dispensa_alerta_de_fila.sql`; #3893 corrige a FK de `profile_id` |
| `20261213120000_ct087_lixeira_contatos.sql` | #3901 | **já na `main`** por outra implementação: `20261213173000_ct086_lixeira_de_contatos.sql` cria `contacts_trash`, `restore_contacts`, `purge_contacts`, `contact_trash_purge_after`; UI em `src/components/contacts/ContactsTrashDialog.tsx` |
| `20261209130000_l04_motor_de_fluxos_chatbot.sql` | #3895 | **abertas #3952 e #3781** — mesmo `chatbot-engine`, `chatbot-engine-runtime.ts`, `ChatbotHonestNotice.tsx` e `evolution-webhook-messages.chatbot-l1.test.ts` |
| `20261209181000_bot_pausa_quando_humano_responde.sql` | #3789 | **abertas #3896 e #3900** — arquivo idêntico, mesmo `scripts/ci/bot-pausa-humano.unit.mjs`; #3840 cobre o eco do aparelho |
| `20261129210100_par078_cron_rebalance_como_service_role.sql` | #3476, #3632, #3709, #3712 | **já na `main`** por outro caminho: `20261130170000_par078_grant_guard_exec_para_cron.sql` + `20261208141500_crons_service_role_claim.sql`; #3838 registra 288/288 execuções em produção |
| `20261206110000_slamon_cron_servidor.sql` | #3680 | **superada** por `20261203190000_slamon_monitor_no_servidor.sql`, que já está na `main` |
| `20261108180000_copilot_tick_trigger.sql` | #2831 | **já na `main`**: `20261115010000_copilot_live_motor.sql` cria `enqueue_copilot_tick_on_contact_message()` e o trigger `trg_copilot_tick_on_contact_message` (só o nome do trigger mudou) |
| `20261108180100_copilot_presence.sql` | #2831 | **obsoleta por desenho**: o motor RADAR entregue depois (`copilot_live_motor`, `copilot_sessions`, `copilot_insights`, `20261031110000_copilot_live_helpers.sql`) não usa presença; a tabela `copilot_presence` não tem consumidor em nenhuma tela da `main` |
| `20261108180200_copilot_retention.sql` | #2831 | idem — retenção de uma tabela que não existe |
| `20261026200300_fix-talkx-cron-startup-timeout.sql` | #2245, #2514 | objetos já existem na `main`; o ajuste está em `20261204*`/`20261208*` de crons service_role |
| `20261031180000_copilot_commit_tick_rpc.sql` | #2500 | `commit_copilot_tick` presente na `main` |
| `20261031150000_copilot_rls_supervisor_only.sql` | #2485 | RLS do copiloto na `main` usa `is_admin_or_supervisor()` |
| `20261101150000_multiplix_cron_retoma_instancia_pausada.sql` | #2476 | objeto presente na `main`; cron reescrito em `20261208141500_crons_service_role_claim.sql` |

### Arquivos de código ausentes da `main` que já têm destino

- **69 arquivos em `src/`**: cada um é de uma PR cujo assunto está numa PR aberta ou numa implementação
  posterior da `main` com outro nome. Conferidos à mão: `ContactTrashDialog`, `useContactTrash`,
  `csvExport`, `useQueueAlertDismissals`, `SLAQueueTable`, `RadarPhase6Panel`, `tag-colors`,
  `workItemAggregates`, `useInstancePauses`, `useCopilotSession`, `ConnectWhatsAppDialog` (virou
  `ConnectionsView` + `useConnections`), `WalletCard`/`useWallet` (módulo nunca ligado, retirado por
  decisão de produto), `PriorityChip`/`PriorityPill` (absorvidos por `promo-tarefas`).
- **5 arquivos em `supabase/functions/`**: todos os de #3895 e #2972, cobertos por #3952/#3781 e pela
  versão da `main` de `send-message-manual-resolution`.
- **74 arquivos em `analise-prs/`, `docs/`, `inventario/`**: dossiês de auditoria de rodadas anteriores —
  relatório, não funcionalidade.
- **3 workflows acidentais** (`node.js.yml`, `deno.yml`, `eslint.yml`, PRs #3016–#3018): templates do
  botão "Create workflow" do GitHub, sem `on:` nem job útil. Corretamente abandonados.
- **1 marcador** (`.claude-ci-retrigger`, #2851): arquivo de disparo manual de CI, não código.

### Divergências de comportamento com implementação posterior na `main`

Conferidas à mão, com o nome novo:

| Item | PR fechada | Onde está hoje |
|---|---|---|
| IA-069 filtro + comparação de análises | #3860 | aberta **#3945** (`ComparacaoPainel`, filtro por sentimento) |
| FASE1 delta do Progresso Geral + kebab | #3875 | aberta **#3944** (`progressoDoRecorte`, `rotuloPeriodoAnterior`) |
| E27 cor da etiqueta derivada do nome | #3667 | aberta **#3941** |
| DASH-022 SLA por fila | #3841 | abertas **#3946** e **#3953** |
| L-03 exportar relatório em CSV | #3915, #3920 | aberta **#3919** |
| Mensagem de erro real da Edge no Evolution | #3041 | **já na `main`** em `src/hooks/evolution/useEvolutionApiCore.ts:67` (`edgeErrorBodyMessage`) |
| E37 departamento ↔ conexão WhatsApp | #3667 | `20261206230000_e37_department_whatsapp_conexao.sql` na `main` |
| DASH-084 desfecho do envio e backoff | #3561, #3558, #3603 | `20261203200000_dash084_registro_de_falha_e_backoff.sql` na `main` |

## O que **não** foi verificado

- **Byte a byte** das 102 PRs de "só comentário/docs": a comparação foi por linha; formatação diferente
  no comentário (quebra de linha, acento) pode aparecer como divergência e não muda comportamento.
- **Estado do banco**: esta auditoria compara repositório, não `supabase_migrations.schema_migrations`
  ao vivo. O gate que faz isso é `scripts/db-audit/check-migration-drift.mjs`, e as 14 PRs de migration
  abertas são a fila real de aplicação.
- **As 553 branches já deletadas sem tag**: sem `refs/pull`, não há conteúdo a auditar além do que o
  ledger `docs/pendencias/` registra. Ver `_RECENSO-2026-12-13.md`.

## Regra para as próximas rodadas

PR fechada sem merge **não é** sinal de trabalho perdido: `refs/pull/<n>/head` guarda o conteúdo. Antes
de considerar qualquer item perdido, aplicar esta ordem:

1. `git merge-base --is-ancestor <sha> origin/main` → incorporada.
2. Comparar as linhas adicionadas contra o arquivo da `main` (não o `--stat`).
3. Se divergir, procurar o **assunto** na `main` e nas PRs abertas com outro nome — renomeação é o caso
   mais comum, não a exceção.
4. Só depois disso o ledger `docs/pendencias/` decide: item marcado IMPLEMENTADO/ENTREGUE/OBSOLETO está
   resolvido; PARCIAL/NÃO IMPLEMENTADO continua pendente.

## Resíduo: 14 arquivos de teste que existiam só em PR fechada

Contagem final de arquivos de teste (`__tests__`, `*.test.*`, `*.test.sh`) criados por PR fechada sem
merge e **ausentes da `main`**: 14, em 11 PRs. Nenhum deles é a única cópia de uma funcionalidade — cada
um cobre um assunto que já está na `main` ou numa PR aberta, com testes próprios:

| Teste órfão | PR fechada | Assunto hoje |
|---|---|---|
| `src/hooks/queues/__tests__/useQueueAlertDismissals.test.tsx` | #3924 | aberta **#3845** (leva o hook e o teste) |
| `src/components/reports/__tests__/AdvancedReportsView.exportCsv.test.tsx` | #3915, #3920 | aberta **#3919** |
| `src/utils/__tests__/csvExport.test.ts` | #3915, #3920 | aberta **#3919** |
| `src/lib/__tests__/tag-colors.test.ts` | #3854 | aberta **#3941** (E27) |
| `src/components/contacts/__tests__/ContactTrashDialog.test.tsx` | #3901 | `main` testa a lixeira em `ContactsTrashDialog` |
| `src/hooks/crm/__tests__/useContactTrash.test.tsx` | #3901 | idem |
| `scripts/db-audit/ct086-lixeira-contatos.test.sh` | #3901 | `main` tem `20261213173000_ct086_lixeira_de_contatos.sql` + #3956 |
| `supabase/functions/_shared/__tests__/chatbot-engine.test.ts` | #3895 | abertas **#3952** e **#3781** |
| `scripts/db-audit/l04-motor-de-fluxos.test.sh` | #3895 | idem |
| `scripts/db-audit/bot-pausa-humano.test.sh` | #3789 | abertas **#3896** e **#3900** |
| `src/components/reports/__tests__/ConversationHeatmap.paginacao.test.tsx` | #3102 | **superado**: a leitura truncada deixou de ser paginada no cliente e passou a ser contada no banco (RPC dia×hora, `ConversationHeatmap.rpc-dia-hora.test.tsx` na `main`) |
| `supabase/functions/_shared/__tests__/send-message-manual-resolution-compat.test.ts` | #2972 | **superado**: ponte temporária de PD-79 antes da migration; a `main` tem `send-message-manual-resolution.test.ts` |
| `src/components/talkx/report/__tests__/TalkXCampaignReportExport.test.tsx` | #2550 | **já na `main`**: `src/components/talkx/report/TalkXCampaignReport.tsx` exporta CSV |
| `src/hooks/integrations/__tests__/useTalkXSegments.estimativa.test.tsx` | #2269 | aberta **#3794** (X126) |

Correção de um falso positivo desta própria auditoria: os ~30 arquivos de teste da "onda 3" (#3712,
#3632, #3709) **não** estão órfãos — eles estão na `main` com blob idêntico (`AIAnomaliasTab.ia058.test.tsx`
= `0aa9e12d524c` nos dois lados). A busca por nome de símbolo falhava porque o nome do arquivo não é o
nome do símbolo; a conferência correta é por caminho + blob.
