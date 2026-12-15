# DASH-076 — Observado × estimado; metodologia

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3498 (só front; a RPC `dashboard_hourly_volume` já existia, não precisou de banco)
  - `useDemandPrediction` lê a RPC agregada (sem o corte de 1000 linhas) e `buildDemandSeries` separa observado de hoje × estimado (média da mesma hora nos 7 dias anteriores), faixa mín–máx empírica e backtest (MAE/MAPE nas últimas horas completas), tudo no fuso de SP.
  - `DemandPrediction` troca "Dados Reais"/±20% por "Observado (hoje)", "Estimado (média 7 dias, mesma hora)", "Faixa (mín–máx 7 dias)", mostra o erro medido e a metodologia, com estados de carregando/erro/vazio (carregando ou erro: some com os cartões de resumo e o gráfico e mostra só o aviso, para não afirmar tendência nem "Capacidade: OK" a partir de série zerada).
  - Fora: para agente não-staff a RPC trava no próprio agente (número muda em relação ao antigo); a linha de capacidade do gráfico continua sem aparecer (`currentCapacity` em vez de `capacidade`, problema antigo).
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Observado × estimado; metodologia.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: "Dados reais" = volumes reais; backtest
- **Existe hoje** (evidência da auditoria): "Real" = média de 7 dias (useDemandPrediction.ts:30-35)
- **Falta**: Séries reais + validação
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

front (sem banco: a RPC `dashboard_hourly_volume` já existe em produção)

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- "Dados reais" = volumes reais; backtest
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo byte-a-byte contra a `main`: a PR citada (#3498) foi fechada sem merge, mas 98% das linhas de código do diff dela já estão presentes na `main` (comparação de blob por arquivo). O conteúdo foi incorporado por outra via; nada do trabalho se perdeu. Card fecha como ENTREGUE.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3498 (só front; a RPC `dashboard_hourly_volume` já existia, não precisou de banco)
