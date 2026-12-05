# X146 — KPIs ao vivo com comparativos

- **Estado**: CONCLUÍDO (06/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)

## Descrição e origem

KPIs ao vivo com comparativos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)).

## Entrega (06/12/2026)

- `TalkXLiveKpiRow.tsx`: aceita `forecast?: { vs_pct }` e desenha o delta
  "vs. previsto" (linha 48/113/124); mini-gráficos de sparkline por KPI.
- Montado em `TalkXLiveMonitor.tsx:265` e `TalkXCampaignRunning.tsx:140` — comparação
  com o previsto chega de `forecast` calculado no servidor; sem previsão o delta não
  é inventado (aparece vazio).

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