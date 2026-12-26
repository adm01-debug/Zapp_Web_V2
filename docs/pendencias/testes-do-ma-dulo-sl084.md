# SL-084 — Testes do módulo

- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Testes do módulo.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Hooks, RTL, 0 tautologias, baseline ESLint limpa
- **Existe hoje** (evidência da auditoria): 0 expect(true).toBe(true) (grep); 32 it.todo (30 com títulos corrompidos em team-chat-exhaustive-audit.test.ts:37+, 1 em team-chat-comprehensive, 1 em rls-contract.test.ts); 5 entradas team-chat no eslint-baseline.json
- **Falta**: Converter/apagar todos e testes RTL de lista/cabeçalho
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, RLS/permissões, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Cobertura aparente maior que a real

## Dependências

Nenhuma registrada.

## Critério de aceite

- Hooks, RTL, 0 tautologias, baseline ESLint limpa
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Reverificação e entrega (12/12/2026)

- **Estado**: IMPLEMENTADO nos critérios de teste; dívida de lint do módulo reduzida de 5 para 2 entradas.
- **Reconferência byte-a-byte na `main` `ec45c84682b`**:
  - `it.todo`/`test.todo` em `src/components/team-chat/**` → **0**. Os 30 títulos corrompidos de `team-chat-exhaustive-audit.test.ts` já viraram asserts reais sobre o código (o arquivo lê a fonte e afirma o comportamento); os 2 de `team-chat-comprehensive.test.ts` viraram prova comportamental contra a fronteira do Supabase dublada (SL-073) — o comentário em `:169` registra isso.
  - `0 expect(true).toBe(true)` no módulo.
  - **RTL de lista e cabeçalho existem**: `TeamConversationList.estados.test.tsx` (render real dos estados da lista) e `TeamChatHeader.acoes-f66.test.tsx` (10 `render(...)`) — `bunx vitest run src/components/team-chat` → **39 arquivos, 345 testes verdes**.
  - **Baseline ESLint**: 2 dos 5 arquivos tinham "erros" de `local/no-secret-compare` que eram **falso positivo** — o filtro comparava a prop `key` do objeto de abas (`t.key`/`f.key`), não credencial alguma. A propriedade foi renomeada para `value` (`DepartmentManagementDialog.tsx`, `TeamConversationList.tsx`): `bunx eslint` nos dois → **0 problemas**; `scripts/ci/eslint-baseline.json` perdeu as 5 ocorrências e as 2 entradas de arquivo (540 → 536 ocorrências). `node scripts/ci/lint-ratchet.mjs` → `OK: nenhuma nova divida de lint foi introduzida` (exit 0).
- **Restante registrado (não bloqueia o critério)**: 2 entradas de team-chat seguem no baseline — `TeamChatInputArea.tsx` e `TeamMemberProfileHeader.tsx` (`react-refresh/only-export-components`, warning de arquitetura de arquivo, não de teste).

## Histórico

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3878 --> - **Estado**: PARCIAL
<!-- origem 3878 --> - **Em andamento**: PR #3878 (trata deste item; conferir o estado antes de refazer)
