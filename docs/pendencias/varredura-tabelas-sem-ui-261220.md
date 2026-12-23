# Varredura: tabelas vazias e lacunas de tela — 20/12/2026

Medido no banco oficial `tnnnlkbymytvtqngbbqh` (somente leitura) e no código da `main` em
`88001f32`. Complementa `docs/agentes/funcoes-orfas-superadas.md`, que cobre as decisões de 09 e
10/12; este arquivo cobre a varredura que faltava: as tabelas **vazias**.

## Por que esta varredura existe

O inventário de 09/12 cobriu views (15), funções (318), edges (29) e as **63 tabelas com dado**.
Ficou de fora exatamente onde a lacuna mora: tabela com estrutura completa e **zero linhas** —
ninguém escreve porque não há tela que escreva.

Números medidos em 20/12:

| Medida | Valor |
|---|---|
| Tabelas em `public` | 269 |
| Com zero linhas (contagem real, não `reltuples`) | 167 |
| Sem nenhuma referência textual em `src/` e `supabase/functions/` | 51 |
| **Lacunas de tela reais** | **5** |

`reltuples = -1` significa "nunca passou por ANALYZE", não "vazia": 200 tabelas davam esse sinal.
A contagem usada aqui é real, via `query_to_xml(format('SELECT count(*) ...'))`.

## Correção de método — o grep literal mente

`grep -r "from('<tabela>')" src/` produz **falso-negativo** para tabela escrita por RPC ou por
`fetch` direto ao REST. Casos confirmados nesta varredura:

| Tabela | Como é escrita de verdade |
|---|---|
| `team_message_mentions` | RPC `notify_team_mentions`, chamada em `src/hooks/team-chat/useTeamChatMutations.ts:43` |
| `voice_command_logs` | o próprio front, por `fetch` ao REST |
| `outbox_events` | edges, por POST REST em `supabase/functions/_shared/ai-usage.ts:791` |
| `talkx_ai_requests` | edge `talkx-ai`, insert por variável (`TABELA_TRILHA`) |
| `city_whitelist` | a própria UI de Segurança, hook `useCityWhitelist` |
| `talkx_help_views` | a própria UI, `src/components/talkx/help/recordTalkXHelpView.ts` |

Quem repetir esta auditoria: busque também o nome puro da tabela, a RPC que a escreve
(`pg_get_functiondef` de todas as funções de `public`) e os gatilhos (`pg_trigger`).

## As 5 lacunas de tela

### 1. `regras_tarefa` — alta

O motor de regras do módulo Tarefas. Única policy é `regras_tarefa_ler` (SELECT,
`authenticated`); `relacl` é `authenticated=r`. Nenhuma policy de INSERT/UPDATE, nenhum caminho de
escrita. A função `tarefas_processar_evento` só **lê** (`for r in select * from
public.regras_tarefa where ativa and evento = p_tipo`).

**Efeito:** a edge `tarefas-inbox` grava o evento em `tarefa_inbox` e não cria tarefa nenhuma. O
motor inteiro fica inerte.

Definição: `supabase/migrations/20261219150000_promo_tarefas_agendado.sql:801` (comentário na 799:
"Dono: o sistema de destino").

**Tela que falta:** CRUD de regra (evento, condição em árvore todos/algum, `titulo_modelo` com
marcadores, `time_id`, quadro/coluna, responsável nos 7 tipos
`fixo|campo|fila|papel|chefe_imediato|rodizio|carteira`, `sla_horas_uteis`, `checklist_modelo`,
`chave_negocio`, conclusão, `campos_travados`, `ativa`).

**Estado em 20/12:** feita no repositório fonte e mergeada em
adm01-debug/Promo_Tarefas_Integra-o_Sistemas#69 (versão 0.19.24), como capacidade opcional do
adaptador. Chega ao Zapp por `vendor-sync`; o Zapp ainda precisa registrar `regras` no adaptador
para a aba aparecer, e o SQL precisa ser aplicado em produção (decisão do dono).

### 2. `tarefa_robos` — alta

Dois gatilhos próprios (`tarefas_robo_antes_de_gravar` BEFORE INSERT/UPDATE,
`tarefas_robo_guardar_versao` AFTER INSERT/UPDATE) que só existem para validar e versionar escrita
que nunca chega. As 6 funções que citam a tabela só leem. **`cron.job` jobid 70
(`select public.tarefas_robos_rodar()`, `* * * * *`, `active=true`) roda de minuto em minuto sobre
tabela vazia.**

Definição: `20261219150000_promo_tarefas_agendado.sql:3053`. Constraint
`tarefa_robos_acoes_validas` valida as 6 ações (`mover`, `avisar`, `atribuir`, `comentar`,
`cancelar`, `criar_tarefa`).

**Tela que falta:** CRUD de robô por quadro (gatilho `entrar_coluna`/`sair_coluna`/`criada`/
`comentario`/`campo_mudou`/`prazo_vencido`/`evento`, condição, até 10 ações, ligar/desligar) e o
painel de histórico que lê `tarefa_robo_execucoes`, `tarefa_robo_passos` e `tarefa_robo_versoes` —
as três já têm policy de SELECT para `authenticated`, ou seja, a superfície de leitura foi
desenhada para essa tela.

### 3. `queue_alert_dismissals` — alta

**A tela e o botão já existem; falta só a persistência.**
`src/components/queues/QueueAlertsDisplay.tsx:87-93` já renderiza "Dispensar alerta da fila X" e
chama `onDismiss`; `src/components/queues/QueuesView.tsx:142` liga isso a `setDismissedAlerts`, um
`Set` em `useState` (linha 62) filtrado em memória na 91. A dispensa some ao recarregar a página.

**Atenção:** há **3 PRs abertas** escrevendo o hook `src/hooks/queues/useQueueAlertDismissals.ts`
(#4230, #4102, #4055) e **4 PRs** com migration da tabela (#4249, #4246, #4055, #3893). Não abrir
PR nova: decidir entre as existentes.

### 4. `tarefa_modelos_aviso` — média

Só `tarefa_modelos_aviso_ler` (SELECT, `authenticated`). `tarefas_robo_acao` apenas lê. As colunas
`aprovado_por_id`/`aprovado_em` não têm nenhum caminho que as grave. O contrato
`tarefa.aviso@1` exige modelo aprovado
(`supabase/functions/_shared/promo-tarefas/contratos.gerado.ts:597`).

**Efeito:** sem modelo aprovado, a ação `avisar` do robô nunca publica o evento.

**Tela que falta:** modelos de aviso (sistema, nome, canal `interno|whatsapp|email`, texto até 2000
chars com marcadores) com botão de aprovar que carimba `aprovado_por_id`/`aprovado_em`.

### 5. `tarefa_times_dp` — baixa

De‑para departamento do DP V3 → `time_id`. Três colunas, poucas linhas. Só
`tarefas_aplicar_colaborador` lê. Comentário da migration (linha 1571): "Configuração da TI
(decisão do dono sobre a taxonomia); sem linha aqui o evento `colaborador.*` não troca o
departamento que a TI carregou".

**Resolve por seed em migration, não precisa de tela.** O conteúdo do de‑para é decisão de negócio.

## Onde essas telas podem ser escritas

As lacunas 1, 2, 4 e 5 são do módulo Tarefas, cuja cópia no Zapp é **vendorizada**:
`.promo-tarefas.lock` diz "Gerado pelo vendor-sync do adm01-debug/promo-tarefas. Não edite a cópia
nem este arquivo", e `scripts/check-promo-tarefas.mjs` recalcula o hash de cada arquivo e **reprova
(saída 1)** qualquer edição local de `src/vendor/promo-tarefas/`.

Logo: **não** escrever essas telas no Zapp. Elas pertencem ao repositório fonte e chegam aqui por um
novo `vendor-sync`. O lock registra a versão `0.19.8`, commit `067b234d`.

## As outras 46, classificadas

**Infra escrita por trigger, RPC ou cron (33)** — não precisam de tela própria. Vazias porque o
fluxo não rodou ou porque são transitórias:
`audio_meme_favorites`, `automation_executions`, `away_message_log`, `city_whitelist`,
`cliente_respondeu_outbox`, `contact_block_audit`, `contact_consent_history`, `edge_rate_limits`,
`evento_inbox`, `evento_publicacao_falha`, `mfa_backup_codes`, `outbox`, `outbox_entregas`,
`outbox_events`, `scheduled_report_attempts`, `search_events`, `searchbox_budget_alert_emails`,
`talkx_ai_requests`, `talkx_alerts`, `talkx_campaign_segments`, `talkx_conversions`,
`talkx_help_views`, `talkx_segment_versions`, `tarefa_inbox`, `tarefa_papeis_vagos`,
`tarefa_robo_execucoes`, `tarefa_robo_passos`, `tarefa_robo_versoes`, `tarefa_rodizio_posicao`,
`team_message_mentions`, `team_message_receipts`, `voice_command_logs`,
`voip_profile_credentials`.

**Órfãs de propósito (8)** — já registradas em `funcoes-orfas-superadas.md`, nenhuma deve ganhar
tela sem o dono reverter a decisão:
`agent_mini_game_xp_daily`, `campaign_ab_variants`, `campaign_contacts`, `copilot_usage`,
`department_invites`, `mfa_sessions`, `queue_positions`, `sicoob_contact_mapping`.

`queue_positions` segue em 0 porque não há atendente online para distribuir, não por falta de tela
(`docs/PRONTO_PRODUCAO.md`, reverificação de 18/12).

**Integração externa (5)** — escritas por evento que chega de outro sistema:
`acesso_papeis`, `acesso_usuario`, `cliente_respondeu_endpoints`, `tarefa_carteira`,
`tarefa_feriados`.

**Legado de rollback (1)** — `team_chat_media_acl_r2_db_020_rb`: nenhum objeto vivo a referencia.

## O que esta varredura não mede

Colunas individuais sem campo na UI, valores de enum sem opção na tela e as 102 tabelas **com dado**
que podem ter colunas não editáveis. Fica para uma varredura própria.
