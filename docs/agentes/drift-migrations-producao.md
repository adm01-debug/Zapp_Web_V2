# Drift entre as migrations do repo e o banco de produção

Levantamento de 18/12/2026 contra o banco oficial `tnnnlkbymytvtqngbbqh`
(`supabase_migrations.schema_migrations` = 1.294 versões) × `supabase/migrations/`
da `main` (1.310 arquivos). Interseção: 1.284.

Leia junto com `docs/agentes/banco.md` — este arquivo é o registro do que saiu
daquele fluxo, não uma permissão para sair dele.

## Por que isso importa

O check obrigatório **"Replay local das migrations"** reconstrói o schema a partir
dos arquivos do repositório. Toda migration aplicada em produção sem arquivo faz
o replay montar um schema **diferente** do que está rodando — o guard passa a
validar uma realidade que não existe, e a próxima migration que dependa do objeto
ausente quebra só em produção.

## Aplicadas em produção SEM arquivo na `main` (10)

| Versão | Nome | Onde o arquivo vive |
|---|---|---|
| 20261209043000 | `x126_restaura_filtro_consent_revogado` | branch `claude/fix-x126-restaura-filtro-consent-revogado-261210-0100` |
| 20261209053000 | `058_lgpd_purge_cron_service_role_claim` | branch `claude/fix-058-lgpd-purge-cron-service-role-261210-0330` |
| 20261209073000 | `f12_r9_transfer_dept_dept_audit_is_admin` | branch `claude/fix-f12-r9-profiles-role-rpc-policy-261210-0920` |
| 20261209130000 | `l04_motor_de_fluxos_chatbot` | branch `claude/feat-l04-motor-de-fluxos-2612091205` |
| 20261209181000 | `bot_pausa_quando_humano_responde` | **recuperado** — PR #4242 |
| 20261210090000 | `r9_f12_get_department_whatsapp_mode_is_admin_or_supervisor` | branch `claude/fix-f12-r9-profiles-role-rpc-policy-261210-0920` |
| 20261210120000 | `w41_inline_visibility_predicate_search_contacts` | branch `claude/feat-w41-inline-search-contacts-predicate-261210-1200` |
| **20261212000100** | `tc005_membros_e_convites_por_rpc` | **era irrecuperável — reconstruído nesta PR** |
| **20261212070000** | `filaper_dispensa_alerta_de_fila` | **era irrecuperável — reconstruído nesta PR** |
| 20261212100000 | `ia108c_posse_pelo_eco_do_aparelho` | **recuperado** — PR #4242 |

### As duas que quase se perderam de vez

`20261212000100` e `20261212070000` rodaram em produção e **não existiam em
nenhuma branch**, com a coluna `statements` do ledger **NULL** — o SQL original
não foi guardado nem lá. Só sobrava o nome da migration. Foram reconstruídas a
partir do schema vivo (`pg_get_functiondef`, `information_schema.columns`,
`pg_constraint`, `pg_policy`, `information_schema.routine_privileges`) e
commitadas nesta PR. Se o banco tivesse sido recriado antes disto, o conteúdo
estaria perdido.

As outras 8 só existem em branches não mergeadas: **morrem junto com as branches**
se alguém limpar refs.

## Arquivos na `main` ainda NÃO aplicados em produção (26)

Entre eles `20261218090000` e a série `20261219120000`…`20261219160300`, mais os
antigos `20241231000000`, `20241231000001`, `20260611120000` e `20260612*`. Não
investiguei um a um: parte é migration recente aguardando o deploy normal, parte
pode ser arquivo que nunca chegou a rodar. Vale uma conferência à parte.

## Como evitar

O fluxo de `banco.md` (arquivo → PR → merge → deploy do código → apply) existe
exatamente para isso. Quando o DDL entra direto em produção, o arquivo tem que
ser commitado no mesmo dia — e, se o ledger guardar `statements`, dá para
reconstruir; sem isso, a única fonte é o schema vivo.
