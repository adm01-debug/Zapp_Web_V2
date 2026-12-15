# DASH-079 — Entradas vazias/NaN na previsão

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3497
  - Feito: `useDemandPrediction` lê a RPC agregada `dashboard_hourly_volume` (p_days 8, hoje descartado, média dos 7 dias anteriores) em vez do select cru de `messages` cortado em 1000 linhas; hora e rótulo no fuso do app (casam com o VolumeChart); `insights` devolve resumo neutro, sem NaN/±Infinity/TypeError, com entrada vazia ou ponto não finito. Teste: `src/hooks/business/__tests__/useDemandPrediction.test.tsx`.
  - Efeito: para atendente comum a previsão passa a refletir a carteira dele (mesma regra de escopo da RPC já usada pelo VolumeChart); para staff o número sobe por não truncar mais.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Entradas vazias/NaN na previsão.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Proteger cálculos
- **Existe hoje** (evidência da auditoria): Sem guardas (useDemandPrediction.ts:77-86); leitura de 7 dias corta em 1.000 msgs (:55-59)
- **Falta**: Guardas + RPC
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Previsão subestima volume

## Dependências

Nenhuma registrada.

## Critério de aceite

- Proteger cálculos
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3497) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3497
