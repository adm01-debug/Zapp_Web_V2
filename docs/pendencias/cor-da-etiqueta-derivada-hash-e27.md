# E27 — Cor da etiqueta derivada (hash)

- **Estado**: ENTREGUE
- **Prioridade**: P3
- **Anexo**: 05 · **Seção**: 3.6 Remoção de Etiquetas (100)

## Descrição e origem

Cor da etiqueta derivada (hash).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.6 Remoção de Etiquetas (100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Cor por etiqueta
- **Existe hoje** (evidência da auditoria): Cor literal única #6366f1 (src/services/inbox.service.ts:11)
- **Falta**: nada — a cor agora é derivada do nome da etiqueta.
- **Nota**: `src/lib/tag-colors.ts` expõe `getTagColor(nome)` (hash determinístico sobre 10 cores; etiqueta vazia cai na cor histórica `#6366f1`). Consumidores ligados: `src/services/inbox.service.ts:38` (`fetchInboxFilterTags`, filtro da inbox) e `src/components/inbox/useGlobalSearchData.ts:161` (sugestões de `#tag` na busca global) — antes os dois cravavam `#6366f1` em toda etiqueta. Teste: `src/lib/__tests__/tag-colors.test.ts` (determinismo, variedade, formato hex, vazio) e `src/services/__tests__/inbox.service.test.ts` ajustado. Verificado em 12/12/2026: 7 testes verdes, `tsc --noEmit` limpo, lint ratchet `novas=0`.

- **Verificação byte-a-byte**: feita em 12/12/2026 — nenhuma coluna nova no banco (cor é derivada), consumidores conferidos por grep.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Todas as etiquetas da mesma cor

## Dependências

Nenhuma registrada.

## Critério de aceite

- Cor por etiqueta
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3855 --> - **Estado**: PARCIAL
<!-- origem 3855 --> - **Em andamento**: PR #3941 (trata deste item; conferir o estado antes de refazer)
