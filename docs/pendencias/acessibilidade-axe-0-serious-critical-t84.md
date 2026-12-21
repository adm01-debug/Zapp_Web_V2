# T84 — Acessibilidade (axe 0 serious/critical)

- **Estado**: PARCIAL (reverificado 10/12/2026 — tela ociosa fechada; chamada ativa e medição 44px seguem abertas)
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.1 Telefonia — plano vivo T01–T100 (+ itens operacionais)

## Descrição e origem

Acessibilidade (axe 0 serious/critical).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.1 Telefonia — plano vivo T01–T100 (+ itens operacionais)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: axe real na tela ociosa e com chamada ativa; teclado/aria
- **Existe hoje** (evidência da auditoria): src/components/calls/__tests__/TelefoniaView.a11y.test.tsx (axe em jsdom, 3 estados); CallHistoryTabs.tsx:22-33 corrigiu aria-controls (A11Y-01)
- **Falta**: ~~axe em navegador real; contraste medido~~ — fechado para a tela OCIOSA (`e2e/a11y-telefonia.spec.ts`, novo, roda no projeto `chromium-a11y` já selecionado em `ci.yml:575`; medido 0 violações serious/critical de color-contrast/button-name, desktop e mobile). Alvos 44px (A11Y-09): `Button` compartilhado (`src/components/ui/button.tsx:15,36,40`) já aplica `ALVO_TOQUE_GROSSO`; sem medição pixel-a-pixel registrada. Falta real remanescente: tela de CHAMADA ATIVA (depende do motor SIP real; não há hoje hook de teste para forçar esse estado no navegador real — decisão de arquitetura, não diff de 1-3 arquivos).
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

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

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3853 --> - **Estado**: ENTREGUE (reverificado 10/12/2026 — tela ociosa fechada; chamada ativa e medição 44px seguem abertas)
<!-- origem 3853 --> - **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
<!-- origem 3853 --> - **Nota**: `e2e/a11y-telefonia.spec.ts` roda no projeto `chromium-a11y` (selecionado em `ci.yml:575`) e mede a tela de telefonia; a duplicata T-76 aponta para o mesmo spec.
<!-- origem 3853 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
<!-- origem 4013 --> - **Estado**: ENTREGUE (reverificado 10/12/2026 — tela ociosa fechada; chamada ativa e medição 44px seguem abertas)
<!-- origem 4013 --> - **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
<!-- origem 4013 --> - **Nota**: `e2e/a11y-telefonia.spec.ts` roda no projeto `chromium-a11y` (selecionado em `ci.yml:575`) e mede a tela de telefonia; a duplicata T-76 aponta para o mesmo spec.
<!-- origem 4013 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
