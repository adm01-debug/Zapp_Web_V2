Especialista: Íris (area-front-componentes)

## O que mudou e por quê
- `ContactKanbanView.tsx`: cabeçalho com título "Pipeline" e legenda curta, e estado vazio "Sem etapa comercial" quando não há contato — antes sobravam seis colunas vazias sem mensagem.
- `ContactMapView.tsx`: cabeçalho com título "Mapa" e legenda curta, e estado vazio "Sem coordenadas" no lugar da barra de resumo/mapa quando a página não tem contato.
- `ContactRegionMap.tsx`: aviso "Sem coordenadas" sobre a área do mapa quando não há bolha plotável nem endereço confirmado (antes o mapa ficava mudo).
- `ContactAnalyticsDashboard.tsx`: título com a fonte de display como as demais visões, estado vazio "Sem dados" no lugar dos cartões e 3 rótulos que usavam `text-[9px]` arbitrário (abaixo do piso) passando para `text-2xs` (token 11px).
- Os três avisos usam o mesmo desenho: ícone do lucide, borda tracejada `border-dashed border-border/60`, superfície `bg-card/40`, `text-caption` no texto de apoio. Nenhuma cor literal nova — só tokens do sistema (`text-primary`, `text-muted-foreground`, `bg-card`, `border-border`).
- Testes: os 4 arquivos de teste já existentes das visões ganharam o caso de vazio (mostra) e o caso com dados (não mostra, e o cabeçalho segue).

## Prova
- vermelho antes: `npx vitest run ContactKanbanAggregates ContactMapView ContactAnalyticsDashboard ContactRegionMap` → `Tests 6 failed | 19 passed (25)` (os identificadores e as frases de vazio ainda não existiam).
- verde depois: mesma corrida → `Test Files 4 passed (4); Tests 25 passed (25)`.
- vizinhos do módulo: `npx vitest run src/components/contacts/__tests__/` → `Test Files 36 passed (36); Tests 272 passed (272)`.
- tipos: `npx tsc --noEmit -p tsconfig.app.json` → sem saída (0 erro).
- lint: só o aviso pré-existente do import do client do Supabase em `ContactKanbanView` (0 erros; não introduzi ocorrência nova).

## O que NÃO fiz e por quê
- Não criei os tokens `--contacts-*` nem os componentes `ContactPhoto`/MiniCard: os itens que os definem (tokens de Contatos, modelo de exibição) não estão integrados na branch do dia e esses arquivos não estão na lista de arquivos do cartão. Harmonizei com os tokens do sistema que já existem e com o `Avatar` atual.
- Não removi as tags do Analytics: o cartão manda "preserve a lógica e dados; só estilos e estados vazios"; a remoção das tags tem trilha própria e cartões próprios.
- Não toquei nas animações por item existentes: ficam fora do título (harmonização visual + estado vazio) e mexer nelas inflaria o diff.
