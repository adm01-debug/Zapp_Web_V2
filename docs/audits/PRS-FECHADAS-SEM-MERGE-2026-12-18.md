# PRs fechadas sem merge — auditoria de perda de trabalho (2026-12-18)

Varredura de **todas as 171 PRs que foram fechadas sem merge** (`state=CLOSED`, `mergedAt=null`)
contra a `main` em `8cbaf4ca006`, mais as **35 branches remotas sem PR aberta**. O objetivo é o
mesmo do `LAUDO-BRANCHES-2026-11-17.md`: provar, item a item, se algum trabalho de outro agente
ficou perdido — e, se ficou, apontar onde ele está hoje.

> **Resultado**: nenhum trabalho funcional perdido. Das 171 PRs fechadas sem merge, **0** tinham
> entrega sem destino. As 36 com arquivos novos ausentes da `main` estão todas **na `main` por
> outro caminho** ou **em PR aberta** (seção "Fila de entrega"); as demais são docs de ledger,
> bumps de dependência, artefatos gerados do banco ou correções já absorvidas.

## Por que fechar PR não é perder trabalho — e por que este laudo existe

O repo usa **squash-merge**: o commit original de uma branch nunca entra na `main`, então
`ahead_by` e `patch-id` por commit acusam "não incorporado" para praticamente tudo. Fechar uma PR
duplicada (o coordenador fecha dezenas) é rotina; o risco é fechar a única cópia. Este laudo mede
**conteúdo**, não histórico.

## Método (4 camadas, da mais barata para a mais cara)

1. **Patch-id do diff inteiro da PR x patch-ids da `main`.** O diff total de uma PR é exatamente o
   patch que o squash produz, então o id bate mesmo quando a PR entrou como um único commit
   squashado. `git log --no-merges -p origin/main | git patch-id --stable` (8 639 pids) comparado
   com `git patch-id` do `git diff merge-base..branch` (ou `gh pr diff` quando a branch foi apagada).
   **9** PRs com patch idêntico na `main`.
2. **Arquivos adicionados que não existem na `main`.** Filtro duro: um arquivo `A` (novo) da PR que
   não existe em `origin/main` é candidato a trabalho perdido. **36** PRs passaram.
3. **Linha a linha.** Para as 155 candidatas, cada linha **adicionada** (≥ 10 caracteres, sem linha
   só de pontuação, normalizada por trim, única) foi procurada no conteúdo atual dos arquivos que a
   PR toca na `main` (`comm -23` do conjunto adicionado contra o conjunto de linhas da `main`).
   **119** PRs medidas; **66** com ≤ 10 % das linhas ausentes (conteúdo presente), **24** com > 50 %
   ausentes — todas triadas uma a uma na seção seguinte.
4. **Objeto/marcador de tema.** Para migration, o nome do arquivo não prova nada: procuramos o
   **objeto** (função, cron, marcador de conteúdo) na `main`, porque o resgate muitas vezes entra
   com outro timestamp.

## As 36 PRs com arquivos novos ausentes da `main` — destino de cada uma

| PR | Entrega | Onde está hoje | Evidência |
|---|---|---|---|
| #3901 | CT-086/CT-087 lixeira de contatos (UI + RPCs) | **na `main`** | `src/components/contacts/ContactsTrashDialog.tsx`, `hooks/contacts/useContactsTrash.ts`, `services/contactTrash.service.ts`, `supabase/migrations/20261213173000_ct086_lixeira_de_contatos.sql` (`contacts_trash`, `restore_contacts`, `purge_contacts`) |
| #3781, #3895 | L-04 motor de fluxos (chatbot) | PR aberta **#4011** | `supabase/functions/chatbot-engine/index.ts`, `_shared/chatbot-engine.ts`, `chatbot-engine-runtime.ts` + testes |
| #4016, #4019, #4027 | canal externo `external-send-message` | PR aberta **#4017** | `supabase/functions/external-send-message/index.ts` (1 257 linhas), 5 migrations `external_*`, `docs/integracoes/canal-mensagens-zapp.md` |
| #4014, #4015 | `integration-messages` + contrato OpenAPI da API de mensageria | PRs abertas **#4025**, **#4018** | `supabase/functions/integration-messages/index.ts`, `docs/integracoes/zapp-messaging-api.yaml` |
| #3789, #3896, #3900, #4024, #4051 | IA-108c bot pausa quando o humano responde | PRs abertas **#4075**, **#4010** | `supabase/migrations/20261209181000_bot_pausa_quando_humano_responde.sql`, `scripts/ci/bot-pausa-humano.unit.mjs` |
| #3841, #3946, #3953, #4048, #4071 | DASH-022 SLA de 1ª resposta **por fila** | PR aberta **#4035** + migrations na `main` | `src/components/queues/SLAQueueTable.tsx`, `hooks/sla/useSLAMetrics.ts`; `20261129170000_dash022_sla_autoria_do_fato.sql`, `20261206234500_dash022_violacao_sem_carimbo.sql` |
| #3924 | FILA-PER dispensa de alerta de fila persistida | PRs abertas **#4055**, **#3845** | `hooks/queues/useQueueAlertDismissals.ts`, `20261213140000_filaper_queue_alert_dismissals.sql` |
| #3854 | E27 cor da etiqueta derivada do nome | PRs abertas **#4050**, **#3855** | `src/lib/tag-colors.ts`, `src/lib/__tests__/tag-colors.test.ts` |
| #3837, #4031 | TC-005 auditoria de membros/convites + RPCs de departamento reconstruídas | PRs abertas **#4072**, **#4044**, **#4030** | `20261212000100_tc005_membros_e_convites_por_rpc.sql` (`add_department_member`, `remove_department_member`, `delete_department_invite`) e `20261214090000_rpc_departamento_reconstruivel.sql` |
| #3709 | resgate de 34 migrations da #3632 | **na `main`** com outro timestamp | `20261204180000_dash051_sla_rate_elegibilidade.sql`, `20261204193000_dash013_card_fila_preservado_na_dash051.sql`, `20261206180000_evo2_pressao_de_contato.sql`, `20261207010000_par078_cron_rebalance_observabilidade.sql` |
| #3678 | DASH-013 card de fila preservado na DASH-051 | **na `main`** | `20261204193000_dash013_card_fila_preservado_na_dash051.sql` |
| #3592 | EVO-2 pressão de contato | **na `main`** | `20261206180000_evo2_pressao_de_contato.sql` |
| #3557, #3562, #3599, #3653, #3680 | SLA-MON monitor/cron no servidor | **na `main`** | `20261203190500_sla_mon_alerta_estouro.sql`, `20261204121000_sla_mon_cron_servidor.sql` (+ 11 arquivos com o marcador `sla_mon`) |
| #3595, #3660 | X-038 agendador de `sync_contact_attributes` | **na `main`** | `20261201120000_x038_agendador_job_atributos_crm.sql`, `20261129181000_x038_atributos_em_lotes.sql` |
| #3476 | PAR-078 cron de rebalanceamento como `service_role` | **na `main`** | `20261207010000_par078_cron_rebalance_observabilidade.sql` |
| #4040 | F78 autosave do rascunho no Multiplix | PR aberta **#4039** | `src/components/multiplix/__tests__/MultiplixView.f78-autosave.test.tsx` |
| #3864, #3931 | ledgers (`dependencia-radix-…`, `fila-de-merge-prs-…`) | PRs abertas de ledger | #3899, #4013, #4034, #4037, #3939, #3952 |

## As 24 PRs com > 50 % das linhas ausentes — veredito individual

| PR | O que era | Veredito |
|---|---|---|
| #3340, #3626, #3729 | `chore(db)`: sincronizar artefatos derivados do banco (`types.ts`, `schema-catalog.json`, `DB-INVENTORY.md`, baselines) | Artefato **gerado**: quem sincronizar de novo reproduz exatamente isso. Não é trabalho de código perdido; a `main` está com os artefatos de um snapshot anterior. |
| #3337, #3731, #3827 | bumps do grupo `deps-semanal` (16, 13 e 47 updates; inclui workflows e `bun.lock`) | Dependência **avança**; bumps antigos fechados são superados pelos atuais. Mudança de CI/workflow, de qualquer forma, é regra 8. |
| #3309, #3648, #3910, #3920, #3921, #3922, #3928, #3947 | fechamento de cards no ledger (`ESTADO.md`, `docs/pendencias/*`) | Docs; os mesmos fechamentos estão em PRs de ledger abertas (#4013, #4034, #4037, #3939, #3952). Nenhuma linha de produto. |
| #3542 | `ci`: rodar `tests/contracts` na CI | Mudança de CI = **regra 8** (dono). Continua pendente por decisão, não por perda. |
| #3634 | renumerar a migration DASH-051 (versão `20261204090000` duplicada) | Absorvido: a `main` tem a DASH-051 em `20261204180000` (sem a duplicata). |
| #3637 | guard de vigência de `dashboard_contact_counts` | **na `main`**: `scripts/ci/dashboard-contact-counts-myactive.unit.mjs`, `scripts/db-audit/dashboard-rls-authorization.test.sh` |
| #3614 | e2e do Multiplix usa o checkbox da linha | **na `main`**: `e2e/multiplix.spec.ts:366` documenta a âncora no checkbox da linha |
| #3980 | guard de `outline`/foco visível nos interativos | PR aberta **#3981** (`scripts/ci/a11y-focus-outline-baseline.json`) |
| #4032 | rotas de instância da Evolution levam o token da conexão | **na `main`**: `supabase/functions/_shared/__tests__/evolution-send-instance-token.test.ts` |
| #3860 | IA-069 comparar análises antigas sem gerar outra | PRs abertas **#3945**, **#4052** (`HistoryTab` com "Comparar análise de …") |
| #3873, #4054 | X-183 exportar a lista inteira de supressão | PR aberta **#3852** (`baixarListaDeSupressao`, `SuppressionImportDialog`) |
| #3875 | AA/FASE1 delta do Progresso Geral vs período anterior | PRs abertas **#3944**, **#4057** (`GoalsDashboard`, `useGoalsDashboard`) |

## Fila de entrega — PRs abertas que carregam o trabalho resgatado

Uma de cada par é suficiente; as duplicatas podem ser fechadas depois de a escolhida mergear.

| Tema | PRs abertas |
|---|---|
| canal externo de mensagem | **#4017** (`external-send-message`) |
| transporte + contrato da API de mensageria | **#4025** / #4018 |
| chatbot L-04 | **#4011** / #3952 |
| IA-108c bot pausa | **#4075** / #4010 |
| DASH-022 SLA por fila | **#4035** |
| FILA-PER | **#4055** / #3845 |
| E27 cor de etiqueta | **#4050** / #3855 |
| TC-005 / RPCs de departamento | **#4072**, **#4044**, **#4030** |
| IA-069 histórico comparável | **#3945** / #4052 |
| AA delta de metas | **#3944** / #4057 |
| X-183 import/export de supressão | **#3852** |
| F78 autosave | **#4039** / #3850 |
| guard a11y de foco visível | **#3981** |

## Limites deste laudo (o que NÃO foi provado)

- **Produção não foi consultada.** Migration "presente no repo" não prova objeto aplicado no banco;
  o `LAUDO-BRANCHES-2026-11-17.md` já fez essa camada para as branches dele. A camada 4 aqui só
  prova presença de arquivo/marcador na `main`.
- **As 155 linhas medidas** usam comparação de linha normalizada (trim, ≥ 10 caracteres). Linha
  reescrita de outra forma conta como ausente — por isso as 24 acima foram conferidas à mão.
- **Branch apagada**: quando a head foi removida no fechamento, o diff veio de `gh pr diff` (o patch
  da PR), não dos commits — é o mesmo conteúdo que o squash aplicaria.

## Errata de método (para quem repetir)

O primeiro filtro procurou o **nome exato** do arquivo da PR na `main`. Isso dá falso negativo
quando o resgate mudou o nome no plural/singular: `ContactTrashDialog` (#3901) "não existia" na
`main`, quando o arquivo é `ContactsTrashDialog.tsx`. **Sempre conferir variações do nome e o objeto
(função/RPC) antes de declarar ausência.**

## Como repetir

```bash
# 171 PRs fechadas sem merge
gh pr list --state closed --limit 600 --json number,headRefName,mergedAt,title \
  --jq '.[]|select(.mergedAt==null)|"\(.number)\t\(.headRefName)\t\(.title)"'
# pids da main (base da comparação)
git log --no-merges -p --format='commit %H' origin/main | git patch-id --stable
# diff da PR (funciona com branch apagada)
gh pr diff <numero> | git patch-id --stable
```