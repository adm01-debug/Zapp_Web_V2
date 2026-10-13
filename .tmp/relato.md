Especialista: Íris (area-front-componentes)

## O que mudou e por quê
- src/components/inbox/chat/ContactPresenceIndicator.tsx (novo): fonte ÚNICA da regra de
  presença, para o limiar não divergir entre cabeçalho e painel. Só afirma "Online" quando
  presence_status = 'online' E presence_updated_at está dentro dos últimos 2 min;
  havendo last_seen_at mostra "Visto por último há X"; sem sinal, estado neutro (ponto mudo
  com aria-label "Presença do contato não informada").
- src/components/inbox/chat/ChatPanelHeader.tsx: o ponto neutro fixo virou o indicador acima.
  "Digitando…" continua com prioridade (aparece só ele quando o contato está digitando).
- src/components/inbox/contact-details/ContactHeaderSection.tsx: linha de presença no painel,
  mesmo componente e mesmo limiar. Sem sinal não desenha linha nenhuma — o painel não tinha
  linha de presença antes, então o estado neutro atual (ausência) foi preservado.
- Testes: ChatPanelHeader.test.tsx (+4 casos) e ContactHeaderSection.test.tsx (+3 casos);
  os testes R2-INB-030 existentes continuam passando sem alteração de expectativa.

## Prova
- vermelho antes: `npx vitest run src/components/inbox/chat/__tests__/ChatPanelHeader.test.tsx src/components/inbox/contact-details/__tests__/ContactHeaderSection.test.tsx`
  com os 2 componentes restaurados da base (`git show HEAD:<arquivo>`) →
  `Test Files 2 failed (2); Tests 4 failed | 64 passed (68)` (os 4 são: online recente e
  last_seen no cabeçalho, online recente e last_seen no painel).
- verde depois: mesma execução com o diff aplicado →
  `Test Files 2 passed (2); Tests 68 passed (68)`
- guarda de cores cruas que varre src/components/inbox:
  `npx vitest run src/components/__tests__/coresCruasInboxCrm.test.tsx` →
  `Test Files 1 passed (1); Tests 16 passed (16)`

## Tempo real (item 2 do cartão)
- Nenhum canal novo. A inscrição realtime de `contacts` que a V2 já usa
  (`global-contacts-realtime`, em src/hooks/chat/useRealtimeMessages.ts) mescla a linha
  inteira de `contacts` dentro de conversation.contact, e fetchInitialConversations usa
  `select('*')`: os campos de presença chegam ao componente sem código novo.
  ("assinatura" aqui = inscrição realtime do Supabase, não assinatura criptográfica.)
- Não criei canal com nome aleatório.

## O que NÃO fiz e por quê
- Arquivos novos fora da lista literal do cartão: src/components/inbox/chat/ContactPresenceIndicator.tsx
  (componente) e src/components/inbox/chat/contactPresence.ts (regra pura). Foram indispensáveis:
  o cartão pede a MESMA regra (Online só com sinal recente até 2 min; "Visto por último há X")
  no cabeçalho do chat E no painel do contato, e o limiar de 2 min precisa existir em UM só
  lugar — duplicá-lo nos dois arquivos listados é exatamente o defeito que já me foi apontado
  (mudar um valor e esquecer o outro consumidor). A separação em .ts (lógica) + .tsx (componente)
  é exigida pelo lint `react-refresh/only-export-components`: com tudo no .tsx davam 1 ocorrência
  nova de lint (baseline=0). Ambos ficam na minha área (src/components/inbox/chat/), não mexem
  em banco, segurança nem em outro módulo, e são consumidos só pelos 2 arquivos do cartão.
- Não toquei banco/tipos gerados nem SQL: as colunas presence_status, presence_updated_at e
  last_seen_at vêm da migration do cartão pai e ainda não estão nesta base nem no
  ConversationContact escrito à mão. Leio os campos por uma interface local documentada
  (ContactPresenceFields) no arquivo novo, sem afrouxar typecheck nem proteção.
- Nada de DDL, Edge Function, RPC, dependência nova ou export/import em massa.
- Não alterei CompactContactHeader nem o cabeçalho em modo mobile (o cartão pede a linha de
  presença no cabeçalho do chat e no painel do contato).
