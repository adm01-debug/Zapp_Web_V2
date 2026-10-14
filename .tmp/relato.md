Especialista: iris
Especialista: Íris (area-front-componentes)

## O que mudou e por quê
- `src/components/inbox/tabs/JourneyTab.tsx:169-176` (aba Journey = histórico/jornada do contato): o cartão do evento de transferência agora imprime `Nota: <texto>`. O hook `useConversationHistoryTimeline` já expunha `TimelineEvent.note` (cortado em 120) e `noteFull`; a tela lia os dois e não mostrava nenhum — era o defeito. O texto completo fica no `title` do elemento (o "detalhe" ao passar o foco).
- `src/components/contacts/ContactActivityTimeline.tsx:42-59` (`notaDoEvento`), `:141-142` e `:220`: a consulta de `conversation_events` JÁ selecionava `metadata` e o descartava. O helper recebe o `Json` da coluna (parâmetro `unknown`, estreitado para `{ note?: unknown }`) e usa o mesmo corte de 120 do hook do histórico; alimenta o `description` com `Nota: ...` e o `title` com o texto inteiro. Nota ausente/vazia (só espaços) → nenhuma linha nova.

## Prova
- vermelho antes (mesmas duas suítes, com a linha de render do JourneyTab e o `description` do ContactActivityTimeline removidos por patch, sem reverter teste):
  `npx vitest run src/components/inbox/tabs/__tests__/JourneyTab.test.tsx src/components/contacts/__tests__/ContactActivityTimeline.nota.test.tsx`
  → `Tests  3 failed | 11 passed (14)`
  FAIL em "mostra a nota da transferência: cortada em 120 na linha e completa no detalhe (title)", "corta a nota em 120 na linha e guarda o texto completo no detalhe (title)" e "mostra a nota curta inteira, normalizando espaços e quebras de linha". O teste "transferência sem nota não cria a linha Nota: (nada muda)" passou nos dois lados — é o que se espera dele.
- verde depois, mesmo comando + o teste do painel que consome este componente:
  `npx vitest run .../JourneyTab.test.tsx .../ContactActivityTimeline.nota.test.tsx .../ContactDetailPanel.activity.test.tsx`
  → `Test Files  3 passed (3); Tests  19 passed (19)`
- eslint nos 4 arquivos tocados: `0 errors`, 1 warning pré-existente (`no-restricted-imports` na linha 13 do ContactActivityTimeline — import que já estava no arquivo; não adicionei import novo).
- `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO (13s)` com `OK db_guard`, `OK tipos`, `OK lint`, `OK migrations`. A primeira execução deu `VERIFY: VERMELHO em tipos` por erro NOVO que eu tinha introduzido — `src/components/contacts/ContactActivityTimeline.tsx(134,37) error TS2345 - Argument of type 'Json' is not assignable to parameter of type 'Record<string, unknown> | null | undefined'`; corrigido alargando o parâmetro de `notaDoEvento` para `unknown` (commit novo) e a suíte re-rodada verde.
- Todos os números (arquivos, linhas, contagens) vêm do bloco FATOS MEDIDOS deste fechar.

FAIXA DO PAI: commits 046f00e51c do cartão t_3d31037c, aplicados como 32e00c7a1e neste workspace — não são deste cartão (o hook que expõe `note`/`noteFull` é dele). O commit de docs 99ed05672e do pai foi descartado no cherry-pick: tocava só `.tmp/relato.md` e conflitava.

## Critério de pronto
- "Transferir com nota e abrir o histórico como destinatário mostra a nota": `JourneyTab.tsx:173` (`Nota: {event.note}`) provado por `JourneyTab.test.tsx` no teste "mostra a nota da transferência: cortada em 120 na linha e completa no detalhe (title)" — renderiza o componente REAL e confere a linha e o `title` completo.
- A mesma exibição na linha do tempo de atividade do contato: `ContactActivityTimeline.tsx:140-141` provado por `ContactActivityTimeline.nota.test.tsx` (3 casos: nota longa cortada em 120 + `title` inteiro, nota curta com espaços normalizados, e transferência sem nota sem linha nova).
- "não pode quebrar o que já existe": os testes que já existiam nas duas suítes continuam passando (11 dos 14 na execução vermelho→verde; o painel do contato passou junto).
- `zapp-verify . --rapido` verde: roda dentro do próprio `hermes-tarefa-fechar` (bloco FATOS MEDIDOS).

## O que NÃO fiz e por quê
- Não criei o aviso de sistema no topo da conversa (item 2 do cartão): é opcional e exigiria mexer em `ChatPanel`/mensagens — fora do escopo mínimo deste cartão.
- Não toquei em `src/lib/journey/mappers.ts` nem nos componentes `journey/JourneyTimeline.tsx`/`JourneyEventCard.tsx`: a trilha de jornada do modelo novo veio no cartão pai e `JourneyTimeline` ainda não está ligado a nenhuma aba; a aba viva é a `JourneyTab`.
- Não mexi em banco, Edge Function nem migration: nada aqui depende de estado do servidor.
