Especialista: iris

## Arquivo tocado (o cartão cita o caminho antigo)

O cartão lista `src/components/whatsapp/WhatsAppFlowsBuilder.tsx`. O arquivo mudou de pasta e hoje mora em `src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx` (confirme com `git grep -l WhatsAppFlowsBuilder -- src`). É o MESMO componente do cartão; não existe outro arquivo com esse nome. Editei o caminho real.

## O que mudou e por quê

`src/components/whatsapp-flows/WhatsAppFlowsBuilder.tsx`:
- `updateFlowScreens` (cartão cita `:117`): descartava o `error` do UPDATE e atualizava o estado ANTES de gravar, então falha virava sucesso falso. Agora grava PRIMEIRO; só aplica o estado quando o banco aceita; em erro mostra `toast` destrutivo "Erro ao salvar o flow" e a tela fica como estava.
- `fetchFlows` (cartão cita `:66`): `const { data }` ignorava o erro do SELECT — falha silenciosa virava lista vazia. Agora lê `error`, mostra `toast` destrutivo "Erro ao carregar os flows" e um bloco `role="alert"` visível; o vazio "Nenhum WhatsApp Flow" só aparece quando não há erro (novo estado `loadError`).
- Badge de status (cartão cita `:181`): decidia 'Publicado' só por `status`, que a tela nunca altera (não há ação de publicar nem Edge). Agora exige publicação real: `status === 'published' && published_at`; sem `published_at` mostra 'Rascunho'. Campo `published_at` adicionado à interface (já vinha do `select('*')`).

Teste novo: `src/components/whatsapp-flows/__tests__/WhatsAppFlowsBuilder.salvar.test.tsx` — renderiza o componente REAL e dispara os cliques do usuário.

## Prova

- comando vermelho (componente da base + teste novo): `npx vitest run src/components/whatsapp-flows/__tests__/WhatsAppFlowsBuilder.salvar.test.tsx`
- resultado vermelho: `Test Files 1 failed (1)`. `Tests 4 failed (4)`
- comando verde (após a correção): `npx vitest run src/components/whatsapp-flows/__tests__/WhatsAppFlowsBuilder.salvar.test.tsx src/components/whatsapp-flows/__tests__/WhatsAppFlowsBuilder.reabrir.test.tsx src/components/whatsapp-flows/__tests__/WhatsAppFlowsBuilder.deleteFlow.test.tsx`
- resultado verde: `Test Files 3 passed (3)`. `Tests 7 passed (7)`

O que o teste verde prova na tela: com a gravação pendente o editor segue "1 componentes" e só vira "2 componentes" depois que o banco aceita; falha do UPDATE gera toast destrutivo e a tela segue "1 componentes"; erro do SELECT mostra o bloco de alerta e "Nenhum WhatsApp Flow" não aparece; `status: 'published'` sem `published_at` fica 'Rascunho' e com `published_at` fica 'Publicado'. Os testes existentes (R2-API-050 reabrir e R2-API-053 deleteFlow) seguem passando.

## O que NÃO fiz e por quê

- Sem migration, Edge Function ou dependência nova: o cartão é de tela e o `published_at` já existe na tabela.
- Não alterei `COMPONENT_TYPES` nem outros comportamentos do editor.
