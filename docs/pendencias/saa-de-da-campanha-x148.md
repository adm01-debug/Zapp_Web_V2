# X148 — "Saúde da campanha"

- **Estado**: ENTREGUE (X148, 06/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)

## Descrição e origem

"Saúde da campanha".

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Lê saúde do worker
- **Existe hoje** (evidência da auditoria): Card por status (TalkXLiveMonitor.tsx:217); talkx_engine_health (X033) sem leitor
- **Falta**: Ligar (fechado em 06/12/2026 — ver Prova de hoje)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

- **Prova de hoje** (06/12/2026): `talkx_engine_health` (X033) passou a ter leitor. O painel do
  servidor (`talkx_monitor_panel`) já devolvia o bloco `motor` (estado da campanha no motor, reserva
  vencida, rodada do cron) desde `supabase/migrations/20261011003003_talkx_monitor_panel_engine_health.sql:277-297`,
  mas ninguém o lia. Agora: `parseTalkXMotorHealth` (`src/hooks/integrations/useTalkXMonitorPanel.ts`)
  traduz o bloco; `TalkXLiveMonitor` repassa `motorHealth` ao card (`src/components/talkx/TalkXLiveMonitor.tsx`,
  render do `TalkXHealthCard`); `deriveTalkXHealth` dá precedência ao veredito do motor — campanha
  parada ou rodada do cron com erro viram "Envio parado" mesmo com envio recente
  (`src/components/talkx/tracking/talkxHealth.ts`, bloco de `status === 'sending'`); o card mostra a
  linha "Motor de envio" só quando há sinal (`src/components/talkx/tracking/TalkXHealthCard.tsx`).
  Sem sinal do motor, a dedução pelas datas dos destinatários continua valendo (nada some da tela).
  Testes: `src/components/talkx/__tests__/TalkXHealthCard.test.tsx` ("o veredito do motor vence a
  dedução pelas datas") e `src/hooks/integrations/__tests__/useTalkXMonitorPanel.test.ts`
  ("parseTalkXMotorHealth"). Suite `src/components/talkx` + hook: 189 arquivos, 1.647 testes verdes.

## Camadas afetadas

jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Campanha parada não é sinalizada na tela

## Dependências

X033

## Critério de aceite

- Lê saúde do worker
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Veredicto (05/12/2026) — ✅ IMPLEMENTADO

**O que faltava**: o card "Saúde da Campanha" já existia e já mostrava status, conexão,
taxa e início (`src/components/talkx/tracking/TalkXHealthCard.tsx`), e o plano pedia
"lê saúde do worker". A RPC `talkx_monitor_panel` **já devolve** esse bloco
(`health.worker_state`, `health.recommendation_code`, `health.pause_reason`) — a função
está em produção (`docs/contexto/supabase/functions/public/talkx_monitor_panel__032f4b11625e13c0.sql`,
branch `contexto`). O que morria era a leitura: `worker_state` e `recommendation_code`
**não eram usados em lugar nenhum** do front (só declarados no tipo do hook), e o card
recalculava o estado no navegador, sem enxergar o `updated_at` do motor nem o status da
conexão — exatamente a lacuna que a auditoria chamou de "talkx_engine_health (X033) sem
leitor; falta ligar".

**O que passou a existir**:

- `src/components/talkx/tracking/talkxHealth.ts`
  - `TalkXHealthServerInput` + `TalkXHealthInput.server` (L~78-95): o bloco `health` da RPC.
  - `healthFromWorkerState()` (L~181): `sending` / `stalled` / `paused_manual` /
    `paused_auto` / `done` → mesmo objeto da derivação local, com o mesmo vocabulário de
    selo (`CAMPAIGN_STATUS`). Estado fora do vocabulário (`idle`, valor novo) devolve
    `null` e a regra local decide — nenhum rótulo inventado.
  - `RECOMMENDATION_TEXT` + `recommendText()` + `withRecommendation()`: `connection_down`,
    `stalled`, `high_failure`, `optout_spike`, `low_delivery` viram o texto do card;
    `ok` não é alerta. O alerta que exige ação (`stalled`, `connection_down`) liga o
    botão "Ver o que fazer"; os de qualidade aparecem sem acionar ajuda.
  - A recomendação também enriquece a derivação **local** (campanha em `sending` sem
    painel não perde falha alta/entrega baixa só porque o painel ainda não chegou).
- `src/components/talkx/tracking/TalkXHealthCard.tsx` — prop `server` no interface.
- `src/components/talkx/TalkXLiveMonitor.tsx:302` — `server={monitorPanel?.health ?? null}`.
- `src/components/talkx/__tests__/TalkXHealthCard.test.tsx` — 4 casos novos em "estado do
  servidor (X148)": servidor vence a local, recomendação vira alerta + botão, alerta de
  qualidade não troca o selo, `worker_state` desconhecido cai na regra local.

**Verificado**: `npx vitest run src/components/talkx` → **189 arquivos / 1655 testes
verdes** (inclui os 24 do `TalkXHealthCard`); `npx tsc --noEmit -p tsconfig.app.json` →
**0 erros**.

**Sem migration nova**: a coluna já existe e está em produção.

**Estado**: ✅ IMPLEMENTADO.

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- `src/components/talkx/TalkXLiveMonitor.tsx:302` — `server={monitorPanelé.health éé null}`.  <!-- r4062 -->
