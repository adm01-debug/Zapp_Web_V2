# L-06 — Sequências de follow-up

- **Estado**: ENTREGUE — IMPLEMENTADO (05/12/2026)
- **Prioridade**: P1
- **Anexo**: 08 · **Seção**: 3.2 Automação, chatbot e atendimento automático

## Descrição e origem

Sequências de follow-up.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.2 Automação, chatbot e atendimento automático).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: FORGOTTEN #12, CSF 46
- **Existe hoje** (evidência da auditoria): CRUD (src/components/settings/FollowUpSequences.tsx:38,48,62) e histórico de execuções só leitura; nenhum produtor de followup_executions em functions/migrations
- **Falta**: executor com delay por passo
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Follow-up comercial automático não é enviado

## Dependências

Nenhuma registrada.

## Critério de aceite

- FORGOTTEN #12, CSF 46
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Veredicto (05/12/2026)

**Lacuna real confirmada e fechada.** `followup_sequences`, `followup_steps` e
`followup_executions` existiam desde `20260317214556`, com CRUD na UI, mas **nenhum produtor**:
nada inscrevia o contato e nada enviava os passos. O histórico na tela estava sempre vazio.

Entregue em `supabase/migrations/20261205170000_l05_l06_executores_automacao_followup.sql`:

| Peça | O que faz |
|---|---|
| `enroll_followup_sequence(contact_id, trigger_event)` | inscreve o contato nas sequências ativas do evento, apontando para o **primeiro passo** e já calculando `next_step_at` (`delay_hours`) |
| `trg_enroll_followup_on_close` | inscrição automática ao gravar em `conversation_closures` com `ticket_resolved` (evento padrão da tabela e único caminho de fechamento) |
| `run_followup_sequences(limit)` | envia os passos vencidos, avança `current_step`, agenda o próximo pelo `delay_hours` e conclui quando não há mais passo ativo |
| cron `followup-sequences-15min` | `10,25,40,55 * * * *` — é o "delay por passo" que a auditoria pedia |

Regras respeitadas:

- **Sem duplicidade**: uma inscrição `pending`/`running` por contato e sequência; reentrar devolve
  `inscritos: 0` e não reinicia os passos já entregues.
- **Sem concorrência entre réplicas**: `FOR UPDATE ... SKIP LOCKED` no laço.
- **Falha isolada**: um passo com erro não trava a fila — adia 1 h, conta em `falhas` e segue.
- **Só `service_role`** executa (`anon`/`authenticated` = `false`), com checagem `auth.role()`.
- **Envio pelo caminho oficial**: enfileira em `messages` (`status='pending'`); a entrega é do
  `claim_outbound_message` + Evolution, como qualquer mensagem do sistema.

### O que foi verificado

Em Postgres 16 descartável:

- fechar a conversa inscreve 1 vez (`status=pending`, `next_step_at` no futuro);
- antes do horário → `enviados: 0` (não antecipa);
- passo 1 → `enviados: 1`, `current_step=1`, `status=running` e próximo agendado;
- passo 2 → `current_step=2`, `status=completed`, `completed_at` preenchido;
- exatamente 2 mensagens enfileiradas (uma por passo), nenhuma duplicada;
- reentrada devolve `inscritos: 0` e o total de inscrições não muda;
- migration aplicada **duas vezes** → 0 erros, `cron.job` continua com 2 jobs.

**Bug pego no teste e corrigido antes do commit:** `v_proximo` guardava o registro do passo
anterior, então a sequência se dava por `completed` logo no passo 1, deixando o passo 2 parado
para sempre. Agora o registro é zerado antes de cada busca.

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (05/12/2026)

## Correcao de 26/12/2026 — o envio nunca saia

O "envio pelo caminho oficial" acima nao procede: a mensagem era gravada `pending` e sem `agent_id`, que nada entrega (`claim_outbound_message` exige `sending`), e `{name}` ia sem substituir. Corrigido pela edge `followup-dispatch` e pela migration `20261226120000_followup_entrega_pelo_servidor.sql` (aguarda merge, deploy e apply).
