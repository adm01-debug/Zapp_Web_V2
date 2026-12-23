# M-E36 — Web Vitals reais × alvos

- **Estado**: PARCIAL (instrumenta??o entregue; resta ler dado real)
- **Prioridade**: P3
- **Anexo**: 07 · **Seção**: 3.2 PLANO_MELHORIAS_50_ETAPAS_2026-09-20 e PLANO_CORRECOES_50_ETAPAS_2026-09-16

## Descrição e origem

Web Vitals reais × alvos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.2 PLANO_MELHORIAS_50_ETAPAS_2026-09-20 e PLANO_CORRECOES_50_ETAPAS_2026-09-16).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Comparar Vercel Analytics com alvos
- **Existe hoje** (evidência da auditoria): src/lib/speed-insights.ts lazy; nenhum relatório de comparação
- **Falta**: ~~instrumentar~~ entregue; falta **ler os numeros reais** (ver "Reconcilia??o")
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Metas de desempenho sem dado real

## Dependências

Nenhuma registrada.

## Critério de aceite

- Comparar Vercel Analytics com alvos
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reconcilia??o (13/12/2026)

**Instrumentacao entregue** (era o que impedia qualquer comparacao):

- `src/main.tsx:41` liga o coletor; `src/lib/speed-insights.ts` injeta o
  `@vercel/speed-insights` em tempo ocioso; `src/lib/web-vitals.ts` mede
  LCP, FID, CLS, INP, TTFB, FCP e TTI **com alvos** (`getRating`) e unidade
  certa (CLS e adimensional). Ha teste em `web-vitals-coleta.test.ts`.

**O que ainda falta (e por que nao se fecha por codigo):** comparar os valores
reais com os alvos exige trafego de producao no painel da Vercel. Nao existe
script no repo que puxe `vercel.speed_insights.*` e gere relatorio de comparacao ?
antes da instrumentacao, esse numero era zero datapoints em 90 dias.

**Duplicata declarada**: este item e o mesmo de ``web-vitals-reais-a-alvos-sl229.md` e de `web-vitals-reais-e47.md`` (texto identico, mesma
origem). Quando os dados reais forem lidos, os dois fecham juntos.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3969 --> - **Estado**: PARCIAL
<!-- origem 3969 --> - **Falta**: Medir e ajustar
