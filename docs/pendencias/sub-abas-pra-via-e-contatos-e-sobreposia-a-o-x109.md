# X109 — Sub-abas "Prévia e Contatos" e "Sobreposição"

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO (05/12/2026) — PR #3512 + esta PR
  - O painel de detalhes do segmento (`TalkXSegments.tsx`) ganha `SegmentAudienceTabs`: "Prévia e Contatos" (25 por página, Anterior/Próxima pelo cursor da RPC `talkx_resolve_audience` modo page, telefone mascarado no servidor) e "Sobreposição" (|A∩B| = A + B − A∪B, 3 contagens por par, só com a aba aberta, no máximo 10 segmentos).
  - **Fechamento (esta PR)**: as mesmas sub-abas entram no **construtor** (`TalkXSegmentBuilder.tsx`, `RailCard "Público do segmento"`) quando o segmento já tem id salvo; a sub-aba vai para o endereço (`segsuaba=overlap`, lida/escrita/limpa por `talkxSegmentsRoute.ts`, valor inválido → normaliza); Prévia com **25/50/100 por página** (`PREVIEW_PAGE_SIZES`), **busca** por nome/apelido/telefone/empresa sobre a página carregada (`useAudiencePage` 4º argumento) e **clique na linha abre a conversa** (`onOpenContact` → `openContactChat`); Sobreposição com **chips de escolha de até 3** segmentos (`OVERLAP_PICK_MAX`, `aria-pressed`).
  - Testes: `SegmentAudienceTabs.test.tsx` 12/12 (5 casos novos: busca, 25→50, clique no contato, sub-aba controlada, limite de 3), `talkxSegmentsRoute.test.ts` 8/8 (2 casos novos: ida/volta do `segsuaba`, valor inválido/duplicado); suíte `talkx` 127/127, `tsc` e `eslint` limpos.
  - **Pendente deliberado (exige banco, regra 8)**: a ação "Excluir do público" (`not_in_segment`) continua sem motor — `talkx_compile_segment_rules` (`20261011003001_talkx_segment_fields.sql`) não compila `in_segment`/`not_in_segment`; o botão só aparece se o chamador passar `onExcludeSegment`, e hoje ninguém passa. Também falta o "diagrama" visual da Sobreposição (hoje: lista com contagem e %).
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)

## Descrição e origem

Sub-abas "Prévia e Contatos" e "Sobreposição".

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Tabela paginada e overlap
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: Tudo
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Não se vê quem entra no segmento

## Dependências

X068

## Critério de aceite

- Tabela paginada e overlap
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO (05/12/2026) — PR #3512 + esta PR
