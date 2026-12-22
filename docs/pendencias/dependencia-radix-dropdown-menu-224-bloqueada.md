# Dependência Radix — `@radix-ui/react-dropdown-menu` 2.2.4 bloqueado por laço de foco no `FocusScope` 1.3.4

- **Estado**: BLOQUEADO (12/12/2026) — bloqueio técnico de fornecedor, não é pendência de código interno
- **Prioridade**: P2
- **Origem**: Dependabot semanal (PR #3827, absorvida por #3866) e bump isolado testado em 12/12/2026

## Descrição e origem

O Dependabot propõe `@radix-ui/react-dropdown-menu` 2.2.1 → 2.2.4 a cada semana. A PR é fechada e o pacote
fica pinado em 2.2.1. Este item registra **por que** o pin existe, com a evidência medida, para que nenhum
agente futuro libere o bump por engano (ele derruba 135 testes E2E e trava a suíte local).

> Origem: bissecção de dependências feita em 12/12/2026 na PR #3866 (45 bumps do lote semanal, um por vez).

## Estado real conferido

- **Estado reportado pela auditoria**: não existia item — descoberto durante a bissecção do lote de deps.
- **Existe hoje**: `package.json:64` fixa `"@radix-ui/react-dropdown-menu": "^2.2.1"` e o `bun.lock` resolve
  **2.2.1**. `node_modules/@radix-ui/react-focus-scope` na raiz é **1.3.1** (via `@radix-ui/react-dialog@1.3.1`).
- **Reprodução isolada**: partindo da `main` (`4a000ed14`), trocando **apenas** `@radix-ui/react-dropdown-menu`
  para `^2.2.4` e rodando `bun install`, `bunx vitest run src/components/queues/__tests__/QueuesView.editar.test.tsx`
  **não termina** (`timeout 100` → exit 124). Na `main`, o mesmo arquivo passa.

## Causa raiz medida (12/12/2026)

`dropdown-menu@2.2.4` não deduplica com o resto do grafo e instala uma árvore aninhada nova:

```
@radix-ui/react-dropdown-menu@2.2.4
└─ @radix-ui/react-menu@2.2.4
   ├─ @radix-ui/react-focus-scope@1.3.4      (raiz continua 1.3.1)
   ├─ @radix-ui/react-dismissable-layer@1.2.4
   ├─ @radix-ui/react-primitive@2.2.3
   └─ @radix-ui/utils@0.0.5                  (pacote novo)
```

Com o `focus-scope@1.3.4` aninhado, o menu entra em recursão infinita ao fechar/reposicionar o foco. Stack
capturado instrumentando `window.addEventListener('error')` (32 eventos antes da queda):

```
SyntaxError: Invalid regular expression: /at (?:(.+)\s+)?\(?…/: Stack overflow
    at reportException (jsdom/lib/jsdom/living/helpers/runtime-script-errors.js:52:25)
    at innerInvokeEventListeners (…/events/EventTarget-impl.js:363:9)
    at HTMLInputElementImpl._dispatch (…/events/EventTarget-impl.js:243:9)
    at exports.fireFocusEventWithTargetAdjustment (…/living/helpers/focusing.js:103:10)
    at HTMLDivElementImpl.focus (…/living/nodes/HTMLOrSVGElement-impl.js:58:16)
    at focus (@radix-ui/react-dropdown-menu/node_modules/@radix-ui/react-menu/node_modules/@radix-ui/react-focus-scope/dist/index.mjs:269:13)
    at Document.handleFocusIn (@radix-ui/…/react-focus-scope/dist/index.mjs:70:11)
```

Mecanismo: em `focus-scope@1.3.4` o `handleFocusIn` decide se o alvo está no escopo por **branches
registradas** (`FocusScopeBranchProvider`), não por `container.contains(target)` como em 1.3.1. Quando o
diálogo/menu aberto não tem branch registrada para o alvo, ele chama `focus(lastFocusedElementRef.current)`;
o `.focus()` dispara `focusin` de novo, que reentra no mesmo `handleFocusIn` → recursão até estourar a pilha.
O `DropdownMenu` renderiza `FocusScope` em modo `trapped`, então qualquer interação de foco nesse conteúdo cai
no caminho.

## Por que não dá para contornar fixando o `focus-scope`

Tentativas medidas e descartadas em 12/12/2026, todas no mesmo worktree descartável:

| Tentativa | Resultado medido |
|---|---|
| `"overrides": { "@radix-ui/react-focus-scope": "1.3.3" }` no `package.json` | bun 1.4.5 **ignora** overrides para a cópia aninhada — continua `1.3.4` instalado |
| `"resolutions": { "@radix-ui/react-focus-scope": "1.3.3" }` | idem, aninhada segue `1.3.4` |
| `@radix-ui/react-focus-scope@1.1.5` como dependência direta (para a raiz resolver 1.1.5) | quebra o app: `SyntaxError: The requested module '@radix-ui/react-focus-scope' does not provide an export named 'FocusScopeBranchProvider'` em `src/components/ui/alert-dialog.tsx:2` — `@radix-ui/react-alert-dialog` já usa a API 1.3.x |

Ou seja: o grafo Radix atual exige a API 1.3.x do `focus-scope`, e o laço é um defeito **upstream** na
implementação de branches do 1.3.4.

## Consequência operacional

- `@radix-ui/react-dropdown-menu` fica em **2.2.1** na `main` e nas PRs de dependência (#3866).
- Se o Dependabot reabrir o bump: fechar a PR citando este arquivo; **não** liberar o pacote.
- Quando o Radix corrigir o `focus-scope` (versão > 1.3.4 sem o laço), retomar: bump de `dropdown-menu`,
  `bun install`, e rodar `QueuesView.editar.test.tsx` + `src/components/queues/__tests__` +
  `src/components/multiplix` procurando `Maximum call stack size exceeded` ou processo que não termina.

## Camadas afetadas

Dependências / build

## Regras de negócio aplicáveis

Nenhuma.

## Raio de impacto

Nenhum em produção enquanto o pacote estiver pinado: 2.2.1 é a versão que roda hoje em homologação e
produção. O risco existe apenas se alguém liberar o bump sem rodar a suíte de `queues`.

## Dependências

Correção upstream de `@radix-ui/react-focus-scope` (> 1.3.4).

## Critério de aceite

- `@radix-ui/react-dropdown-menu@2.2.4` instalado e `bunx vitest run src/components/queues/__tests__` verde,
  sem `Maximum call stack size exceeded` e sem timeout;
- `🎭 E2E Tests` verde na PR do bump.

## Histórico

- **12/12/2026** — Bump testado isolado e bloqueado; causa raiz isolada até o `focus-scope@1.3.4`; pin 2.2.1
  mantido na #3866 com a bissecção documentada no commit `149cce8237e` e no comentário da PR.
