# 146 — Painel × modal, teclado, estados visuais, legibilidade

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Painel × modal, teclado, estados visuais, legibilidade.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: A11y e estados padronizados
- **Existe hoje** (evidência da auditoria): Estados de job padronizados; auditoria A11Y aponta botões sem nome
- **Falta**: ~~Correções de a11y~~ — mesmo achado de IA-144 (já IMPLEMENTADO, PR #3503) sob outro ID — ToolPanel.tsx com dialog modal, foco preso, Suspense dentro do dialog, botões com aria-label. Testes: `npx vitest run src/components/inbox/__tests__/ToolPanel.accessibility.test.tsx src/components/inbox/chat/__tests__/ChatToolPanels.test.tsx` — 2 arquivos, 8 testes, 0 falhas.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Uso por teclado/leitor de tela falha

## Dependências

Nenhuma registrada.

## Critério de aceite

- A11y e estados padronizados
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
