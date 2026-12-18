# T2 — 13/15px, 9px, baseline 24/09, guard de família/peso

- **Estado**: PARCIAL — piso de 12px travado no guard em 18/12/2026; migração visual dos 9/13/15px segue decisão do dono
- **Prioridade**: P3
- **Anexo**: 06 · **Seção**: 3.9 Correção de layout (30) e tipografia (100)

## Descrição e origem

13/15px, 9px, baseline 24/09, guard de família/peso.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.9 Correção de layout (30) e tipografia (100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: conforme plano
- **Existe hoje** (evidência da auditoria): 7px/8px zerados; 9px persiste; baseline-2026-09-24.json ausente
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Baixo

## Dependências

Nenhuma registrada.

## Critério de aceite

- conforme plano
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferência de 13/12/2026 (baseline tirada)

- **Baseline mais próxima do 24/09**: `docs/tipografia/baseline-2026-09-22.json` e `...-pos.json` (commit `7761a570`). A `baseline-2026-09-24.json` citada pelo item nunca existiu no repositório — `git ls-tree -r main` não a encontra em nenhum commit.
- **Baseline nova**: `docs/tipografia/baseline-2026-12-13.json`, gerada com `GIT_SHA=$(git rev-parse HEAD) node scripts/qa/medir-tipografia.cjs --json docs/tipografia/baseline-2026-12-13.json`. Mede **2106 arquivos**: 6518 usos nomeados e 542 arbitrários.
- **Distribuição arbitrária medida**: 9px → 78 usos (line-height herdado 13,5px, sem equivalente na escala) · 13px → 205 · 15px → 46 · 10px → 51 (já com equivalente `text-3xs`) · 11px → 109 (`text-2xs`).
- **Violações por chave**: `acima16px` 40 · `comEquivalenteExato` 180 · `tsxFontSizeInline` 2 · `tsxFontFamilyLiteral` 1 · as outras quatro em 0 (meia-medida, CSS meia-medida, CSS família literal, peso órfão).
- **7px/8px continuam zerados**, agora com trava de teste (`src/styles/__tests__/tipografiaMinima.test.ts`, `PISO_PX = 9`).
- **O que segue aberto e é decisão do dono**: 13px (205) e 15px (46) não têm degrau na escala — absorver em `text-sm`/`text-base` ou criar token novo; e os 78 usos de 9px só migram para `text-3xs` com autorização do dono, porque mexem na densidade visual de chips, heatmap e preview do TalkX.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL

## Verificação — 14/12/2026

- **7px/8px**: 0 usos (nenhum `text-[7px]` nem `text-[8px]` no relatório do medidor).
- **9px**: caiu de 103 (baseline de 22/09, `docs/tipografia/baseline-2026-09-22-pos.json`) para 78.
- **Baseline**: `docs/tipografia/baseline-2026-12-13.json` gerado pelo próprio medidor
  (`node scripts/qa/medir-tipografia.cjs --json docs/tipografia/baseline-2026-12-13.json`).
- **Guarda de família/peso**: `cssFontFamilyLiteral` 0, `pesoOrfao` 0, `tsxFontFamilyLiteral` 1 (teto 1) -
  as três medidas existem no `--check`.
- **O 9px que sobra** não fica sem guarda: é contado em `abaixoPiso` (T90; teto 242 no budget regenerado em 18/12/2026) e a troca por
  `text-3xs` continua nas fichas T3/T33/T34/T39/T88, porque muda a altura de linha.
