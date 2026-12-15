# 088 — p95 de leitura/claim, desempenho

- **Estado**: IMPLEMENTADO (14/12/2026) — p95 medido e orçamento declarado
- **Prioridade**: P3
- **Anexo**: 06 · **Seção**: 3.6 Talk Me (100 + refinamento 50)

## Descrição e origem

p95 de leitura/claim, desempenho.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.6 Talk Me (100 + refinamento 50)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Orçamento p95
- **Existe hoje** (evidência da auditoria): amostra 33 itens/2,3 ms, 500 sintéticos
- **Falta**: Medir
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Orçamento p95
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Verificação — 14/12/2026

- **Orçamento p95 declarado**: leitura (p95) <= 200 ms e claim (p95) <= 50 ms, no próprio medidor
  (`scripts/perf/talk-me-p95.test.sh`), sobre 500 contatos elegíveis.
- **Medido**: leitura p95 19.32 ms (mediana 13.09 ms) e claim p95 9.68 ms (mediana 7.61 ms), 25 amostras
  por RPC, em Postgres 17 descartável no papel `authenticated`, com as migrations e os índices do repo.
- **Saída versionada**: `docs/design/medicoes/talk-me-p95-leitura.json` e `talk-me-p95-claim.json`
  (condições, amostra, limiar, mediana, min/max e commit `29a1cd415dcf`).
- **Guard**: `scripts/ci/talk-me-closure-dimensions.unit.mjs` só aceita a dimensão P95 fechada quando as duas
  saídas existem e o relatório cita os valores medidos; sem elas, a ausência literal continua obrigatória.
- **Não é p95 de produção**: os números descrevem o motor de banco com volume sintético de 500 contatos,
  medidos no banco. Latência de produção (rede + PostgREST + UI) segue não medida.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
