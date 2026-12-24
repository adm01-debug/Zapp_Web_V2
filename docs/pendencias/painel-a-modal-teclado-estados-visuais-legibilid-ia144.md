# IA-144 — Painel × modal, teclado, estados visuais, legibilidade

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3503
  - As 4 ferramentas de IA da conversa (ChatToolPanels) abrem o painel na hora, com "Carregando…" em `role=status` enquanto o chunk lazy carrega, e todas têm SectionErrorBoundary DENTRO do painel (erro não tira o "Fechar painel"/Esc). Ctrl/⌘+Enter da Ajuda dos Universitários só age com o foco dentro do painel (antes disparava também ao salvar notas). Fontes de 9px trocadas por `text-3xs` (10px) em UniversityHelp, AIConversationAssistant, HistoryTab e AIResponseCard.
  - Fora: a escolha painel lateral × modal é decisão de produto (hoje o modal é coerente: aria-modal + backdrop). Outros `text-[9px]` fora das ferramentas de IA não foram tocados.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Painel × modal, teclado, estados visuais, legibilidade.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: A11y e estados padronizados
- **Existe hoje** (evidência da auditoria): Estados de job padronizados; auditoria A11Y aponta botões sem nome
- **Falta**: Correções de a11y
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

Censo automatico do ledger contra a `main`: a PR citada no estado (#3503) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3503
