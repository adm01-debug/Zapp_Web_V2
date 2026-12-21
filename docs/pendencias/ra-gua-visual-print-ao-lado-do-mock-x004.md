# X004 — Régua visual (print ao lado do mock)

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3512
  - Telas 13 (pausada) e 14 (relatório da concluída) entram na régua: `e2e/talkx-visual.spec.ts` abre cada uma pela rota `?campaign=&screen=`, e a 14 só captura depois de "Resumo da Campanha" aparecer (prova que não é skeleton nem erro). Cobertura: 16 de 17 telas; a 15 (importação CRM360) não se aplica — é do Singu.
  - `e2e/fixtures/talkx-demo.ts` passa a responder, por nome exato e só via POST, as RPCs de leitura que a fixture traz em `rpc` (relatório, heatmap, fila e progresso por segmento, benchmarks); escrita (start/pause/cancel) segue 403. Fixture 14 populada com a campanha concluída.
  - Fora: a tela 13 sai sem série por hora e sem benchmarks (a fixture 13 não traz `rpc`); o `lado-a-lado.mjs` não tem estado "não aplicável", então a 15 aparece como "não existe".
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.1 Talk X — Fase 0 · Régua e governança (X001–X005: 2 concluídos, 3 pendentes)

## Descrição e origem

Régua visual (print ao lado do mock).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.1 Talk X — Fase 0 · Régua e governança (X001–X005: 2 concluídos, 3 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Captura 1672×941 por tela em toda PR
- **Existe hoje** (evidência da auditoria): e2e/talkx-visual.spec.ts + .github/workflows/e2e-talkx.yml; pula as 16 fixtures vazias
- **Falta**: Cobertura 17/17
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sem prova visual de fidelidade fora da tela 01

## Dependências

X003

## Critério de aceite

- Captura 1672×941 por tela em toda PR
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026
Censo automatico do ledger contra a `main`: a PR citada no estado (#3512) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3512
<!-- origem 4062 -->   - Telas 13 (pausada) e 14 (relatório da concluída) entram na régua: `e2e/talkx-visual.spec.ts` abre cada uma pela rota `écampaign=&screen=`, e a 14 só captura depois de "Resumo da Campanha" aparecer (prova que não é skeleton nem erro). Cobertura: 16 de 17 telas; a 15 (importação CRM360) não se aplica — é do Singu.
