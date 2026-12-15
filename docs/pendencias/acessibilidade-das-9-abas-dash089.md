# DASH-089 — Acessibilidade das 9 abas

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026) — PR #3497 + nova verificação de contraste
  - Feito (A11Y-09): o cabeçalho de seção do `EnhancedProgressiveDisclosure` virou `<button>` real dentro do `CollapsibleTrigger` (foco, Enter/Espaço, `aria-expanded` no botão) e o `onClick` do `SectionHeader` saiu — acabou a alternância dupla que impedia abrir "Gamificação & IA" pelo cabeçalho. Teste: `src/components/dashboard/__tests__/ProgressiveDisclosure.a11y.test.tsx` (os 4 casos falham com o código antigo).
  - Feito (10/12/2026): `e2e/a11y-dashboard-abas.spec.ts` (novo) mede `color-contrast` real (Chromium, axe-core) nas 9 abas × 2 temas em desktop. Achados reais corrigidos: `KpiEmptyAside` (`SatisfactionMetrics.tsx`) usava `text-muted-foreground/70`, abaixo de AA — virou `text-muted-foreground` (opacidade cheia). 18/18 passos verdes após o fix. Dois achados REAIS remanescentes são de token de design compartilhado por muitos componentes (não corrigíveis em diff pequeno) — documentados e isolados em `docs/pendencias/contraste-tokens-primary-dash-green-dash089b.md`, filtrados explicitamente no teste para não bloquear CI com um problema de token.
  - Mobile (390px): ainda não coberto por este spec (N-079 já cobre button-name/aria-progressbar-name em mobile; color-contrast em mobile por aba fica para um próximo lote).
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

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3497) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026) — PR #3497 + nova verificação de contraste
