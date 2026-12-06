# X146 — KPIs ao vivo com comparativos

- **Estado**: ✅ ENTREGUE (X146, 06/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)

## Descrição e origem

KPIs ao vivo com comparativos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Mini-gráficos
- **Existe hoje** (evidência da auditoria): tracking/TalkXLiveKpiRow.tsx em Monitor e Andamento
- **Falta**: Comparativos/forecast
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X140

## Critério de aceite

- Mini-gráficos
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Prova de hoje (06/12/2026)

- **Banco** — `supabase/migrations/20261206200000_x146_forecast_estimativa.sql`: `talkx_monitor_panel`
  passa a devolver `forecast` com `per_minute` (ritmo de envio medido no recorte mais confiável entre
  5/15/60 min), `pct_vs_forecast` (ritmo medido contra o teto `talkx_campaigns.max_per_minute`) e
  `estimated_end` (`now + restantes / per_minute`, só com o motor enviando). Sem base, tudo `NULL`
  (regra A9 — nada de 0 inventado).
- **UI** — `TalkXLiveKpiRow.tsx`: o cartão "Destinatários Restantes" (tela 12) mostra "termina ~HH:MM"
  quando há hora prevista e fila; data inválida/ausente cai no "de N contatos". O cartão "Enviadas"
  já lia `forecast.vs_pct` — agora recebe o número de verdade em vez de `null` fixo.
- **Ligação** — `TalkXLiveMonitor.tsx` passa `estimated_end` junto do `vs_pct` no `TalkXLiveKpiPanel`.
- **Testes** — `TalkXLiveKpiRow.test.tsx`: 2 casos novos (hora prevista de hoje; data inválida não
  inventa hora). `npx vitest run src/components/talkx` → 189 arquivos, 1.646 testes verdes;
  `npx tsc --noEmit` limpo; `npx eslint` nos 3 arquivos limpo.
- **Observação**: a coluna `max_per_minute` existia desde `20261002551230_talkx_limits_ritmo.sql`, mas
  nenhuma conta da RPC a usava — era exatamente o "forecast fixo em null" da auditoria.
