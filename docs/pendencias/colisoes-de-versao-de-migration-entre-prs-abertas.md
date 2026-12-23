# Colisões de versão de migration entre as PRs abertas

- **Estado**: ABERTO
- **Prioridade**: P1
- **Medido em**: 21/12/2026, nas 100 PRs abertas de `adm01-debug/Zapp_Web_V2`

## Descrição e origem

A `main` está limpa: **1294 migrations, nenhuma versão repetida**. O risco está nas PRs
abertas — **9 versões são reivindicadas por 2 ou 3 PRs cada**. Mergear duas do mesmo grupo
põe dois arquivos com a mesma versão em `supabase/migrations/`, e o `Replay local das
migrations` passa a depender da ordem de leitura do diretório.

Levantado percorrendo os arquivos de cada PR aberta pela API do GitHub; o estado do ledger
veio de `supabase_migrations.schema_migrations` no banco oficial `tnnnlkbymytvtqngbbqh`.

## Como ler cada grupo

Duas situações diferentes, e a saída não é a mesma:

- **Versão já no ledger** — a migration rodou em produção sem arquivo no Git. A versão está
  reservada e o nome tem de bater com o do ledger. As PRs do grupo são reconstruções
  retroativas da mesma coisa: **escolher uma e fechar as outras**, sem renumerar
  (`docs/agentes/banco.md`, regra 10: "o ledger ao vivo é a verdade. Nunca renomeie um
  arquivo para outra versão para resolver colisão").
- **Versão livre** — nenhuma das PRs rodou em produção. Aí a colisão é de numeração: a que
  entrar por último precisa de **versão nova**, reservada por
  `supabase_migrations.reserve_migration_version`.

## Os 4 grupos cuja versão JÁ ESTÁ no ledger (statements vazio)

| versão | nome no ledger | PRs que a declaram |
|---|---|---|
| `20261209130000` | `l04_motor_de_fluxos_chatbot` | #3880, #4011 |
| `20261209181000` | `bot_pausa_quando_humano_responde` | #3880, #4242 |
| `20261212000100` | `tc005_membros_e_convites_por_rpc` | #4249, #4273 |
| `20261212070000` | `filaper_dispensa_alerta_de_fila` | #4102, #4249 |

Nos quatro o nome do arquivo bate com o do ledger nas duas PRs, então qualquer uma serve do
ponto de vista do registro — o que decide é qual reconstrução reproduz melhor o objeto vivo.
A #4273 se declara a recomendada do seu grupo e lista duas guardas
(`cannot_remove_self`, `member_not_in_department`) que a #4097 não tem.

## Os 5 grupos cuja versão está LIVRE

| versão | PRs | situação |
|---|---|---|
| `20261213150000` | #3893, #4055, #4139 | **pior caso: dois assuntos distintos** |
| `20261214090000` | #4044, #4093 | mesmo arquivo `rpc_departamento_reconstruivel.sql` |
| `20261215003000` | #4030, #4138 | mesmo arquivo `rpc_departamento_reconstruivel.sql` |
| `20261219201000` | #4207, #4230, #4234 | dois assuntos distintos |
| `20261219202000` | #4207, #4230 | mesmo arquivo `tc005_gestor_operacoes_do_departamento.sql` |

### `20261213150000` — o grupo que mais importa

- **#3893** e **#4055** criam o mesmo `filaper_profile_id_aponta_para_profiles.sql` (85 e 84
  linhas). A **#4055 é a única das duas que traz a tela**: além da migration, entrega
  `src/hooks/queues/useQueueAlertDismissals.ts`, `src/components/queues/QueuesView.tsx` e
  dois arquivos de teste. A #3893 é só a migration. Está `dirty` (conflito) contra `behind`
  da #3893.
- **#4139** usa a mesma versão para outro assunto: `dash022_eixo_fila_por_fila.sql` (SLA por
  fila no painel). Esta precisa de versão nova de qualquer forma.

O bug que as duas primeiras corrigem está **ativo em produção**, medido em 21/12:
`queue_alert_dismissals.profile_id` tem `default auth.uid()` e FK para `profiles(id)`, mas
**nenhum dos 11 perfis tem `id = user_id`** — toda dispensa viola a FK e é descartada. A
tabela tem 0 linhas e nenhum trigger de normalização. Na tela: o usuário dispensa o alerta
da fila e ele volta.

### `rpc_departamento_reconstruivel.sql` em 4 PRs, sob 2 versões

#4030 e #4138 usam `20261215003000`; #4044 e #4093 usam `20261214090000`. São quatro
reconstruções da mesma regra de departamento, e nenhuma das duas versões está no ledger.
Decidir junto com #4249/#4273/#4097/#4138, que tratam da mesma regra.

## Próximo passo

Escolher uma PR por grupo e fechar as demais. Para os 5 grupos de versão livre, a segunda a
entrar reserva versão nova antes do merge. Nada aqui se resolve renomeando arquivo.
