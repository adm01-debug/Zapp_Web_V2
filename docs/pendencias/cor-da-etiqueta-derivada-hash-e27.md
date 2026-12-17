# E27 — Cor da etiqueta derivada (hash)

- **Estado**: ENTREGUE
- **Estado**: PARCIAL
- **Em andamento**: PR #3941 (trata deste item; conferir o estado antes de refazer)
- **Estado**: IMPLEMENTADO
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
- **Falta**: ~~Cor derivada/token~~ ? fechado em 13/12/2026 (ver "Entrega")
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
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
## Entrega (13/12/2026)
- **`src/lib/tagColor.ts` (novo)** ? `corDaEtiqueta(nome)` deriva a cor de um hash
  FNV-1a do nome sobre uma paleta fechada de 10 matizes. A mesma etiqueta tem
  sempre a mesma cor, entre renders, sessoes e navegadores (`charCodeAt`, nao
  `Intl`/`localeCompare`). Nao precisa de coluna no banco nem de migration.
- **`src/services/inbox.service.ts`** ? sai o `TAG_COLOR = '#6366f1'` (valor magico)
  e o chip do filtro da inbox passa a usar a cor derivada.
- **`src/components/inbox/useGlobalSearchData.ts`** ? repetia o MESMO literal
  `#6366f1`; agora usa a funcao. Era a segunda copia da constante.
- **Contraste** ? a paleta nasceu com luminosidade 35% e reprovou no proprio teste
  (teal 3,86:1 e oliva 3,81:1 sobre branco, minimo AA e 4,5:1). Corrigida para
  30%: o pior matiz fica em 4,96:1. E o chip usa a cor como TEXTO
  (`GlobalSearch.tsx:208`), entao isso e requisito, nao estetica.
- **Testes** ? `src/lib/__tests__/tagColor.test.ts` (novo, 4 casos: estabilidade,
  espalhamento na paleta, nome vazio, contraste AA calculado pela formula WCAG);
  `inbox.service.test.ts` deixou de fixar o literal e agora prova que duas
  etiquetas diferentes NAO saem com a mesma cor. 12 testes verdes nos 3 arquivos.
- `npx tsc -b --force` limpo; `eslint` sem erro (1 warning herdado em
  `useGlobalSearchData.ts:4`, import do client do Supabase que ja existia antes).
**Fora do escopo deste card**: `TalkXSegmentBuilder`, `ContactAdvancedFilters` e
`ContactsTable` desenham etiqueta com o token do design system, nao com este
filtro ? nao foram tocados.