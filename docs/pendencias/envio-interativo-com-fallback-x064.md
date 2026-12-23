# X064 — Envio interativo com fallback

- **Estado**: ENTREGUE — IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)

## Descrição e origem

Envio interativo com fallback.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: sendButtons/sendList/sendPoll + texto reserva
- **Existe hoje** (evidência da auditoria): Nada no talkx-send
- **Falta**: Edge
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Implementado (verificado no código)

- `supabase/functions/_shared/talkx-interactive-send.ts` — regra unica da Edge: `isTalkxInteractive`, `talkxInteractiveEndpoint` (`/message/sendButtons` ou `/message/sendPoll`), `talkxInteractivePayload`, `talkxInteractiveReserveText`, `isInteractiveRejection`, `talkxInteractiveOutcome`.
- `supabase/functions/talkx-send/process-recipient.ts` — `postTalkxInteractive` e o ramo `else if (sendInteractive)`: CTA quando a campanha tem `interactive`, fallback para `/message/sendText` com o texto reserva quando o provedor recusa. Campanha com midia continua mandando CTA como legenda.
- **4xx (menos 429) = recusa do interativo → fallback. 5xx = `outcome_unknown`**, para nao duplicar envio.

**Verificacao real**: `deno check` de `talkx-send/index.ts` limpo; `deno test --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/talkx-send/` = 105 testes verdes, incluindo `x119-interactive-send.test.ts` (endpoint, payload, numeracao do texto reserva, recusa 4xx vs 5xx).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Idem

## Dependências

X063

## Critério de aceite

- sendButtons/sendList/sendPoll + texto reserva
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO
