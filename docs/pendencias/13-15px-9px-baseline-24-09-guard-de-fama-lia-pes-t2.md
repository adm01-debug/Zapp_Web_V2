# T2 — 13/15px, 9px, baseline 24/09, guard de família/peso

- **Estado**: ? IMPLEMENTADO (14/12/2026)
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

## Verificação — 14/12/2026

- **7px/8px**: 0 usos (nenhum `text-[7px]` nem `text-[8px]` no relatório do medidor).
- **9px**: caiu de 103 (baseline de 22/09, `docs/tipografia/baseline-2026-09-22-pos.json`) para 78.
- **Baseline**: `docs/tipografia/baseline-2026-12-13.json` gerado pelo próprio medidor
  (`node scripts/qa/medir-tipografia.cjs --json docs/tipografia/baseline-2026-12-13.json`).
- **Guarda de família/peso**: `cssFontFamilyLiteral` 0, `pesoOrfao` 0, `tsxFontFamilyLiteral` 1 (teto 1) -
  as três medidas existem no `--check`.
- **O 9px que sobra** não fica sem guarda: é contado em `abaixoPiso` (T90, teto 238) e a troca por
  `text-3xs` continua nas fichas T3/T33/T34/T39/T88, porque muda a altura de linha.
