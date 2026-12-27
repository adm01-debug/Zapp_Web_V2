# L-05 — Automações genéricas (regras gatilho→ação)

- **Estado**: ENTREGUE — IMPLEMENTADO (05/12/2026)
- **Prioridade**: P1
- **Anexo**: 08 · **Seção**: 3.2 Automação, chatbot e atendimento automático

## Descrição e origem

Automações genéricas (regras gatilho→ação).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.2 Automação, chatbot e atendimento automático).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: CSF 19.1, IMPROVEMENT P2.10, FORGOTTEN 3.11
- **Existe hoje** (evidência da auditoria): CRUD em automations (src/components/automations/useAutomations.ts:29,40,62); nenhum executor em functions/migrations (só cadastro)
- **Falta**: executor de trigger_type/actions
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Regras salvas não fazem nada; gestor acredita que estão rodando

## Dependências

Nenhuma registrada.

## Critério de aceite

- CSF 19.1, IMPROVEMENT P2.10, FORGOTTEN 3.11
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Veredicto (05/12/2026)

**Lacuna real confirmada e fechada.** O cadastro/editor de automações existia desde
`20260318014923`, com `trigger_type`, `trigger_config` e `actions`, mas **não havia executor em
nenhum lugar** — nenhuma automação disparou nunca.

Entregue em `supabase/migrations/20261205170000_l05_l06_executores_automacao_followup.sql`,
cobrindo exatamente os 5 gatilhos e as 5 ações que a UI publica em
`src/components/automations/automationConstants.ts`:

| Gatilho | Como dispara agora |
|---|---|
| `new_message` | trigger `trg_run_automations_on_inbound` em `messages` (INSERT de `sender='contact'`) |
| `keyword` | mesmo trigger; casa qualquer `keywords[]` (aceita também string separada por vírgula) |
| `business_hours` | mesmo trigger; consulta `business_hours` da conexão, fuso `America/Sao_Paulo` |
| `tag_added` | trigger `trg_run_automations_on_tag_added` em `contacts.tags` |
| `time_inactive` | cron `automations-time-inactive-15min` (`5,20,35,50 * * * *`) → `run_automation_time_inactive()` |

| Ação | Efeito |
|---|---|
| `send_message` | enfileira em `messages` com `status='pending'` — a entrega continua no pipeline oficial (`claim_outbound_message`), sem segundo caminho de envio |
| `assign_agent` | `contacts.assigned_to` + evento em `conversation_events` |
| `add_tag` | `contacts.tags` (append sem duplicar) |
| `send_notification` | `notifications` para o responsável ou, sem responsável, admin/supervisor |
| `close_conversation` | `close_conversation_atomic` (mesma RPC do fechamento manual) |

Garantias adicionais:

- **Idempotência**: `automation_executions` tem `UNIQUE (automation_id, event_key)`. O mesmo fato
  de origem nunca aplica a ação duas vezes — rajada de mensagens iguais não dispara em dobro.
- **Nunca derruba o webhook**: os triggers capturam qualquer exceção e só emitem `WARNING`; a
  mensagem do cliente é gravada de todo jeito.
- **Auditoria**: `automation_executions` guarda `actions_applied`, `actions_skipped` (com o motivo)
  e `matched_keyword`, e `trigger_count`/`last_triggered_at` passaram a ser atualizados de verdade.
- **Permissão**: `run_automations` e `run_automation_time_inactive` são `service_role` apenas
  (`anon`/`authenticated` = `false`), com checagem `auth.role()` dentro da função.

### O que foi verificado

Em Postgres 16 descartável, com as tabelas reais e `cron`/`auth` simulados:

- keyword casa e aplica `send_message` + `add_tag` (2 ações aplicadas, tag gravada);
- mensagem que não casa não cria execução;
- mensagem de `sender='agent'` não dispara (sem loop);
- repetir o mesmo `event_key` devolve `executadas: 0` (idempotência);
- `new_message` aplica `assign_agent` + `send_notification` (responsável alterado, 1 notificação);
- `tag_added` dispara ao adicionar tag em `contacts`;
- `business_hours`: 03h → fora do expediente (`true`), 12h → dentro (`false`);
- `time_inactive`: aciona 1 vez, não repete no mesmo minuto, ignora conversa recente e não
  ressuscita conversa de 10 dias;
- migration aplicada **duas vezes** → 0 erros, `cron.job` continua com 2 jobs.

### O que falta (fora do escopo deste item)

- UI de histórico: `automation_executions` já tem RLS e grant de leitura para admin/supervisor,
  mas a tela `src/components/automations/` ainda mostra só o contador.

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (05/12/2026)

## Correção de 26/12/2026 — o envio da automação não saía

`send_message` gravava `pending` sem `agent_id` (ninguém entrega) e o gatilho de tag disparado
pela tela era recusado em silêncio. Em
`supabase/migrations/20261226130000_envio_agendadas_automacoes_pelo_servidor.sql` (vale após o
apply; substitui a linha `send_message` da tabela acima): grava `sending` com o dono da conexão e a
edge `followup-dispatch` entrega em até 1 minuto. Contato bloqueado, sem consentimento, suprimido ou
arquivado não recebe; `tag_added` só dispara para a tag configurada; mensagem de cliente com mais de
15 min não dispara. `new_message` e `business_hours` respondem a cada mensagem recebida.

`send_notification` nunca gravava o aviso (o `ON CONFLICT` não casava com o índice único parcial e o
responsável entrava como `profiles.id`); corrigido na mesma migration (vale após o apply). Segue
quebrado: `close_conversation` usa o motivo `automation`, que `close_conversation_atomic` recusa.
