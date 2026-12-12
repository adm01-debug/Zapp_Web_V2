# DASH-089 — Acessibilidade das 9 abas

- **Estado**: IMPLEMENTADO (01/12/2026) — PR #3497
  - Feito (A11Y-09): o cabeçalho de seção do `EnhancedProgressiveDisclosure` virou `<button>` real dentro do `CollapsibleTrigger` (foco, Enter/Espaço, `aria-expanded` no botão) e o `onClick` do `SectionHeader` saiu — acabou a alternância dupla que impedia abrir "Gamificação & IA" pelo cabeçalho. Teste: `src/components/dashboard/__tests__/ProgressiveDisclosure.a11y.test.tsx` (os 4 casos falham com o código antigo).
  - Fora: o E2E das 9 abas com `color-contrast` (claro/escuro, desktop/390px) não foi escrito — sem navegador Playwright na sessão para rodá-lo; os achados A11Y-01/03/05/07/08/10–13 continuam sem reverificação.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Acessibilidade das 9 abas.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Teclado, nomes, contraste
- **Existe hoje** (evidência da auditoria): Ver §3.8 (A11Y)
- **Falta**: Correções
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

- Teclado, nomes, contraste
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).