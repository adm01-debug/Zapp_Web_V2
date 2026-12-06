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