# E052 — Webhook CALL completo + mapa de motivos

- **Estado**: IMPLEMENTADO (motivo do fim gravado em `calls.end_reason`) · PARCIAL (mapa de `ended`/`terminate` continua dependendo de decisão de negócio)
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.2 Ligações pelo WhatsApp — plano `meowcaller` E001–E100 (+ caminho oficial)

## Descrição e origem

Webhook CALL completo + mapa de motivos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.2 Ligações pelo WhatsApp — plano `meowcaller` E001–E100 (+ caminho oficial)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: offer/accept/terminate idempotente; mapa → end_reason
- **Entregue em 13/12/2026** (branch `claude/fix-e052-motivo-fim-chamada-261213-0320`): `handleCallEvent` agora passa `p_end_reason` à RPC. `CALL_STATUS_MAP` continua mapeando o **status** como antes (nenhuma linha existente regride), e o motivo cru do provedor vai separado, por `motivoDoFimDaChamada()` em `supabase/functions/_shared/notification-events.ts`:
  `reject` → `declined` · `timeout`/`missed` → `no_answer` · `busy` → `busy` · `failed` → `failed` · `ended`/`terminate` → `NULL` (deliberado, ver abaixo).
  Migration `supabase/migrations/20261213130000_e052_end_reason_na_chamada.sql` acrescenta `p_end_reason text default null` à RPC `record_incoming_call_event` (8ª posição), com validação no vocabulário do CHECK `calls_end_reason_check`. O `ON CONFLICT DO UPDATE` grava `end_reason = coalesce(excluded.end_reason, calls.end_reason)` — o evento de término sobrescreve, um evento posterior sem motivo **não apaga** o que já foi gravado.
  O overload de 7 argumentos é dropado na mesma migration (padrão PGRST203 de `20261004172554`); a de 8 nasce fechada: `anon`/`authenticated` sem EXECUTE, só `service_role`.
  `timeout` **não** é usado pelo webhook de propósito: `close_stale_calls` reserva esse valor para marcar que o fim veio do varredor, não do provedor.
- **Medido em PostgreSQL 17 descartável** (`scripts/db-audit/calls-telefonia-contract.test.sh`, 16 asserções novas, suite inteira PASS): `reject` grava `missed|declined`; `timeout` grava `no_answer`; nenhuma chamada nasce com `end_reason='timeout'` pelo webhook; motivo inválido recusado com `22023`; motivo vazio tratado como ausente; reaplicação idempotente preserva o motivo; sobrevive um único overload de 8 argumentos. `deno test` do handler: 15/15 verdes (5 casos novos de motivo + 4 fixtures com `p_end_reason`).
- **Falta**: (a) mapear `ended`/`terminate` para `completed`/`cancelled`/`cancelled_remote` — o provedor não diz quem desligou e errar contamina as métricas de Telefonia WhatsApp, então isso é decisão de negócio, não de código; (b) **G1** formalmente aberto (o pré-requisito G0 exige decisões escritas do dono) — esta entrega não depende dele e não foi bloqueada por ele; (c) `duplicata`: E051 e E052 são o mesmo item (diferem só no título e na redação do `Falta`) — os dois cards foram atualizados juntos, fundir a pedido do dono.
- **Sem mudança de UI**: `END_REASON_LABEL` (`src/lib/calls/callStatus.ts`) já é consumido por `src/components/calls/SelectedCallPanel.tsx:87` e cobre `declined`/`no_answer` — o painel passa a mostrar o motivo real sem tocar em componente.

## Camadas afetadas

banco, functions, integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

G1

## Critério de aceite

- offer/accept/terminate idempotente; mapa → end_reason
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3905 --> - **Estado**: PARCIAL
<!-- origem 3905 --> - **Em andamento**: PR #3905 (trata deste item; conferir o estado antes de refazer)
