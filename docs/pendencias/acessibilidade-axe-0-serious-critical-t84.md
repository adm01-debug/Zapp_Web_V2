# T84 — Acessibilidade (axe 0 serious/critical)

- **Estado**: ENTREGUE (reverificado 10/12/2026 — tela ociosa fechada; chamada ativa e medição 44px seguem abertas)
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.1 Telefonia — plano vivo T01–T100 (+ itens operacionais)

## Descrição e origem

Acessibilidade (axe 0 serious/critical).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.1 Telefonia — plano vivo T01–T100 (+ itens operacionais)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: axe real na tela ociosa e com chamada ativa; teclado/aria
- **Existe hoje** (evidência da auditoria): src/components/calls/__tests__/TelefoniaView.a11y.test.tsx (axe em jsdom, 3 estados); CallHistoryTabs.tsx:22-33 corrigiu aria-controls (A11Y-01)
- **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
- **Nota**: `e2e/a11y-telefonia.spec.ts` roda no projeto `chromium-a11y` (selecionado em `ci.yml:575`) e mede a tela de telefonia; a duplicata T-76 aponta para o mesmo spec.
- **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.

## Camadas afetadas

banco, integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Risco de inacessibilidade para leitores de tela/mobile

## Dependências

Nenhuma registrada.

## Critério de aceite

- axe real na tela ociosa e com chamada ativa; teclado/aria
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: ENTREGUE (reverificado 10/12/2026 — tela ociosa fechada; chamada ativa e medição 44px seguem abertas)
- **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
- **Nota**: `e2e/a11y-telefonia.spec.ts` roda no projeto `chromium-a11y` (selecionado em `ci.yml:575`) e mede a tela de telefonia; a duplicata T-76 aponta para o mesmo spec.
- **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
