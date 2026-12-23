# Veredicto dos órfãos do reconciliador

Gerado em 13/12/2026 a partir de `docs/pendencias/_reconciliacao-ledger.md`.

O reconciliador (`scripts/qa/reconciliar-ledger.mjs`) lista arquivos de `src/` citados por cards
**abertos** do ledger que nenhum outro arquivo de produção importa. Um arquivo órfão não é
automaticamente lixo: pode ser (a) trabalho de outro agente que ficou pela metade, (b) duplicata de
uma implementação que já está montada, ou (c) falso positivo do detector. Este documento registra o
veredicto de cada um, com evidência, para que nenhuma sessão futura refaça a descoberta nem apague
trabalho alheio no escuro.

## 1. `src/components/CommandPalette.tsx` — DUPLICATA (manter no repositório)

- **Citado por**: E12 (preset órfão / placeholder da paleta).
- **O que é**: paleta de navegação com `<CommandDialog>` do shadcn, Recentes persistidos em
  `zapp-recent-modules`, grupos por categoria e filtro por papel (`useUserRole` + `filterNavItems`),
  escutando o evento `open-global-search`.
- **Por que está órfão**: a paleta realmente montada é `src/components/ui/command-palette.tsx`, usada
  por `src/components/keyboard/CommandPaletteHost.tsx` (lazy, em `GlobalKeyboardProvider`). Ela já tem
  os mesmos recursos: Recentes pela mesma chave `zapp-recent-modules`
  (`getRecentModuleIds`), grupos, busca fuzzy com destaque, ações do Talk X, busca de catálogo e
  contatos, e módulos filtrados pelo papel passados em `navigationCommands`.
- **Cobertura item a item**: Recentes → sim; grupos → sim; filtro por papel → sim; busca → sim
  (mais ampla: catálogo, contatos, Talk X); atalho e evento → `GlobalKeyboardProvider`; navegação →
  `onNavigate` do host.
- **Diferença real**: a duplicata mostra o id do módulo em monoespaçado (`#id`) ao lado do rótulo.
  É cosmético e não justifica duas paletas.
- **Veredicto**: não montar. `src/components/keyboard/__tests__/paleta-unica.test.tsx` fixa o
  invariante "uma paleta só"; ligar esta duplicaria o ⌘K. O arquivo fica no repositório (regra de
  zero perda) e a única parte de valor que ele tinha — o placeholder com exemplos — foi portada para
  o host montado em `claude/feat-e12-placeholder-paleta` (ver card E12).

## 2. `src/i18n/team-chat.ts` — CATÁLOGO SEM CONSUMIDOR (manter; não é regressão)

- **Citado por**: F92 / TC-86.
- **O que é**: 46 chaves de texto do Team Chat (`teamChatStrings`) + tipo `TeamChatStringKey`.
- **Estado**: nenhum arquivo importa o módulo; o Team Chat renderiza PT-BR inline nos componentes.
- **Veredicto**: não é funcionalidade faltando — é uma camada de tradução que nunca foi ligada.
  Ligar agora significa trocar dezenas de strings em componentes já testados, com risco de regressão
  visual e nenhum ganho de produto (o app é PT-BR único, sem troca de idioma). Fica documentado aqui
  como dívida de i18n consciente, não como pendência de funcionalidade.

## 3. `src/hooks/chat/index.ts` — BARREL (manter)

- **Citado por**: SL-206.
- **O que é**: `export *` de 21 hooks de chat.
- **Estado**: nenhum arquivo importa o barrel; os componentes importam cada hook pelo caminho direto.
- **Veredicto**: barrel não usado, sem funcionalidade própria. Não apagar (zero perda) e não passar a
  importar o barrel (mudaria o grafo de chunks sem ganho).

## 4. `src/hooks/team-chat/useTeamPresence.ts` — REALTIME POR CONVERSA (manter)

- **Citado por**: F73 / TC-66.
- **Estado**: a presença exibida na UI é server-authoritative, de `agent_presence` via
  `useAgentPresenceMap()`; este hook é um canal realtime por conversa, sem consumidor.
- **Veredicto**: já coberto por `useAgentPresenceMap` (cabeçalho do painel, grupos e lista de
  conversas — entrega de 13/12/2026 no card F73/TC-66). Fica no repositório; não montar duas fontes de
  presença.

## 5. `src/segments/segmentRules.ts` — DECISÃO DO DONO PENDENTE (não tocar)

- **Citado por**: X104. O card registra uma decisão anterior de **não** migrar as regras para o banco.
- **Veredicto**: aguarda decisão de negócio; nada a implementar sem ela.

## 6. `src/main.tsx` — FALSO POSITIVO

- **Citado por**: E47.
- **Motivo**: é o ponto de entrada do bundle (`index.html`), não é importado por nenhum módulo de
  `src/`. O reconciliador não tem como ver esse vínculo.

## Como usar

Antes de "terminar" qualquer item dos 8 órfãos, leia o veredicto acima. Só abra trabalho novo quando o
veredicto disser explicitamente que falta algo; os demais casos são duplicata, dívida consciente ou
falso positivo.
