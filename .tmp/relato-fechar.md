Especialista: iris
- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 478s;OK lint 75s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (16/10 07:48, gerados por máquina: valem mais que números escritos à mão)
```
 .../__tests__/RealtimeContactUpdateE2E.test.tsx    | 92 ++++++++++++++++++----
 1 file changed, 76 insertions(+), 16 deletions(-)
```
- Testes alterados neste cartão (1 arquivo[s]) rodados AGORA no seu commit: Test Files 1 passed (1);Tests 3 passed (3)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — Jev inseguro sobre o relato

## O que mudou e por quê
- `src/components/inbox/__tests__/RealtimeContactUpdateE2E.test.tsx` (único arquivo do diff): rewrite em janela de falha exclusiva — 1 bloco `act` (target) + 1 `waitFor` (janela) por teste, pré-condições de seed fora da janela; teste 1 ganha seed com `conversation_sla` aberta + `delete` do embed no payload de UPDATE (replica o payload real) + asserção de preservação do SLA dentro da janela (mata o mutante merge→replace); teste 2 ganha janela para ausência do fantasma + contagem (mata o mutante upsert-fantasma); teste 3 novo cobre `new` nulo (mata o mutante que derruba o `?.` da guarda de id). Sem tocar produção, sem outro arquivo. Skill de área: nenhuma de código — só teste do produto reescrito (padrão `area-testes-do-produto`).

## Prova
- base (arquivo antigo, sem a correção): `bun x vitest run src/components/inbox/__tests__/RealtimeContactUpdateE2E.test.tsx` → `Test Files 1 passed (1); Tests 2 passed (2)`.
- verde depois (arquivo novo): mesmo comando → `Test Files 1 passed (1); Tests 3 passed (3)`.
- mutantes em `src/hooks/chat/useRealtimeMessages.ts` (prova local, restaura byte a byte, `RESTAURO: idêntico`):
  - M-skip (handler vira no-op): MORTO — vermelho `FAIL ... > UPDATE realtime em contacts atualiza nickname/job_title visíveis no DOM da lista, sem remontar a linha`.
  - M-replace (merge vira replace, perde o SLA): MORTO — vermelho o mesmo teste 1.
  - M-append (guarda idx<0 vira upsert e cria linha fantasma): MORTO — vermelho `FAIL ... > ignora UPDATE de contato fora da lista carregada (sem crash, sem linha fantasma) na árvore completa`.
  - M-guard (guarda de id perde o `?.`): MORTO — vermelho `FAIL ... > ignora UPDATE sem contato (new vazio) sem crash e sem mudar a lista`.
  - M-unwire (desliga `onUpdate` do canal contacts): MORTO — vermelho o teste 1.
  - M-revision (não incrementa `liveRevisionRef` no UPDATE): SOBREVIVENTE declarado (ver abaixo).
  - M-control (troca texto de log que nenhum teste observa): SOBREVIVENTE esperado (suite verde — prova que o corredor distingue).
- higiene: `bun x eslint <o arquivo>` → RC=0, zero achados.

## Pontos do revisor
- Ponto 1 (suite mata 0 de N mutantes; exclusive-failure-window): resolvido — cada teste tem 1 bloco `act` + 1 `waitFor` com todas as asserções do alvo dentro, seed fora; 5 de 5 mutantes-alvo morrem com o nome do teste no resumo e 1 sobrevivente fica declarado com motivo. Nota: nesta base o mock com 1 `.order` já carrega a lista (o serviço `fetchInitialConversations` é `.order().limit()` simples), então não mexi no mock — só na estrutura de janela + SLA + teste 3.

## O que NÃO fiz e por quê
- M-revision (`liveRevisionRef`, race com fetch em voo): matar exige orquestrar um `fetchConversations` em voo durante o UPDATE, o que este E2E não alcança (fetch só dispara em reconnect/envio); cabe a teste dedicado do hook. Não inventei cobertura.
- Juiz barato (`zapp-verify full`): não procede — a recusa deste cartão cobra só a reestruturação do teste em janela exclusiva (Ponto 1 acima, com mutantes medidos); produção não foi tocada e o diff tem 1 arquivo de teste.
- Juiz barato (arquivo fora de `ARQUIVOS QUE PODE TOCAR`): não procede — o próprio CORRIGIR do cartão manda `reescreva o arquivo` (o E2E `RealtimeContactUpdateE2E`), então a edição é o escopo, não fora dele.

## Arquivos (`git diff --name-only`, colado do comando)
- `src/components/inbox/__tests__/RealtimeContactUpdateE2E.test.tsx` (único; `git diff --stat`: 1 file changed, 76 insertions, 16 deletions; `git diff | wc -c`: 7313)

## Conclusão
CONCLUÍ: Ponto 1 resolvido — `bun x vitest run src/components/inbox/__tests__/RealtimeContactUpdateE2E.test.tsx` → `Test Files 1 passed (1); Tests 3 passed (3)`; 5 de 5 mutantes-alvo mortos com o nome do teste no resumo. O resíduo M-revision segue declarado nos termos do próprio cartão (`terceirize APENAS o resíduo declarado`).
