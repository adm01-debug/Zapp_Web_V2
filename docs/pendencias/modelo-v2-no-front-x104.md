# X104 — Modelo v2 no front

- **Estado**: PARCIAL
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)

## Descrição e origem

Modelo v2 no front.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: segmentRules.ts v2
- **Existe hoje** (evidência da auditoria): Modelo legado
- **Falta**: Migrar (reverificado 10/12/2026 — confirmado real e já registrado de forma independente pela reauditoria de 05/12/2026: `segmentRules.ts` (v2 tipado) é código órfão, sem nenhum import em produção; `RuleValueInput.tsx` tem comentário explícito de uma decisão ANTERIOR de NÃO migrar o valor para tipado. Migrar exige reverter essa decisão prévia — decisão de produto/arquitetura do dono, não um fix pontual.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X100

## Critério de aceite

- segmentRules.ts v2
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).