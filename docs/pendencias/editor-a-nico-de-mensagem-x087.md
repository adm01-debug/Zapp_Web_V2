# X087 — Editor único de mensagem

- **Estado**: ENTREGUE (editor único já existia; catálogo completado em 12/12/2026) — PR #3862
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)

## Descrição e origem

Editor único de mensagem.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Variáveis com padrão, comandos
- **Existe hoje** (evidência da auditoria): TalkXMessageEditor.tsx compartilhado
- **Falta**: Catálogo de variáveis completo
- **Verificação byte-a-byte**: feita em 12/12/2026 — o editor compartilhado (`TalkXMessageEditor.tsx`) já fazia contador, aviso de desconhecida e inserção no cursor. O que faltava era o catálogo bater com o motor: `kit/constants.ts:73` (`VARIABLE_KEYS`) não tinha `{{telefone}}` nem `{{data}}`, que `supabase/functions/_shared/messaging/personalize.ts:94-95` e `:131` resolvem de verdade — o operador que escrevia `{{telefone}}` via "Variáveis desconhecidas" e não tinha chip para inserir. As duas entraram na lista e em "Mais variáveis" (`useCampaignEditor.ts`). Testes: `TalkXMessageEditor.test.tsx` 14 verdes (2 novos); suíte `src/components/talkx`: 214 arquivos / 1830 testes verdes; tsc e lint limpos.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X020

## Critério de aceite

- Variáveis com padrão, comandos
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
- 12/12/2026 — catálogo alinhado ao kernel de personalização (`{{telefone}}`, `{{data}}`).
<!-- origem 3862 --> - **Estado**: PARCIAL
<!-- origem 3862 --> - **Em andamento**: PR #3862 (trata deste item; conferir o estado antes de refazer)
