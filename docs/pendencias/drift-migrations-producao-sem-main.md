# DRIFT — migrations aplicadas em produção sem arquivo na `main`

- **Estado**: NÃO IMPLEMENTADO (achado novo, 15/12/2026) — bloqueado por decisão do dono (regra 8)
- **Prioridade**: P1
- **Anexo**: 07 · **Seção**: 3.8 (governança de banco)
- **Dependências**: dono (merge das PRs listadas)

## O problema

Onze migrations existem no ledger de produção (`supabase_migrations.schema_migrations`, projeto
`tnnnlkbymytvtqngbbqh`) e **não têm arquivo em `origin/main`**. O banco está à frente do código: quem
reconstruir o ambiente a partir da `main` (o check `Replay local das migrations` da CI faz exatamente
isso) obtém um schema **diferente** do de produção; e se as branches forem apagadas, o registro do que
já rodou se perde — não há como refazer o banco nem auditar o que foi aplicado.

Comparação de 15/12/2026: ledger = **1.285** migrations; `origin/main` = **1.274** arquivos;
`main` sem estar no ledger = **0** (nada pendente de aplicar); ledger sem arquivo na `main` = **11**.

## As 11, e a PR que carrega cada uma

| Migration (produção) | PR | Estado da PR |
|---|---|---|
| `20261209043000_x126_restaura_filtro_consent_revogado` | #3794 | MERGEABLE / BEHIND |
| `20261209053000_058_lgpd_purge_cron_service_role_claim` | #3799 | MERGEABLE / BEHIND |
| `20261209073000_f12_r9_transfer_dept_dept_audit_is_admin` | #3817 | **CONFLICTING** |
| `20261209130000_l04_motor_de_fluxos_chatbot` | #4011 | MERGEABLE / BEHIND |
| `20261209181000_bot_pausa_quando_humano_responde` | #4051 | MERGEABLE / BLOCKED |
| `20261210090000_r9_f12_get_department_whatsapp_mode_is_admin_or_supervisor` | #3817 | **CONFLICTING** |
| `20261210120000_w41_inline_visibility_predicate_search_contacts` | #3824 | MERGEABLE / BEHIND |
| `20261212000100_tc005_membros_e_convites_por_rpc` | #3837 | MERGEABLE / BEHIND |
| `20261212070000_filaper_dispensa_alerta_de_fila` | #3845 | **CONFLICTING** |
| `20261212100000_ia108c_posse_pelo_eco_do_aparelho` | #3840 | MERGEABLE / BEHIND |
| `20261214120000_external_send_message` | #4017 | MERGEABLE / BEHIND |

## Prova de que o DDL está mesmo em produção (amostra conferida)

`#3799` (os expurgos LGPD por cron) — conferido direto no banco:

- `cron.job` dos jobs `lgpd-purge-talkx-dados` (55) e `lgpd-purge-voice-logs` (57) **já aponta** para
  `public.purge_talkx_expired_data_tick(1000)` e `public.purge_voice_command_logs_tick(30, 1000)`;
- as duas funções wrapper **existem** em `pg_proc`, `SECURITY INVOKER`, `search_path = public, pg_temp`,
  ACL só `postgres` e `service_role` — idênticas ao arquivo da PR;
- `cron.job_run_details`: jobs 55 e 57 falhavam com `ERROR: service_role_required` em 09, 10, 11 e 12/12
  e **passaram a `succeeded` em 13 e 14/12** — a correção está de fato no ar.

## O que o dono precisa decidir

Mergear as 10 PRs **não muda produção** (o DDL já rodou); elas só fazem o repositório voltar a descrever
o banco real. Sem isso, o próximo `db reset`/replay cria um schema divergente e a `main` fica
permanentemente mentindo sobre o estado do banco. Três delas (#3817, #3845 e a dupla citada acima) estão
com conflito e precisam de rebase feito pelo agente dono da branch — não por outro chat.

## Critério de aceite

- `ledger` de produção e `supabase/migrations/` da `main` com o mesmo conjunto de versões;
- nenhuma branch com migration aplicada podendo ser apagada sem deixar o arquivo na `main`.