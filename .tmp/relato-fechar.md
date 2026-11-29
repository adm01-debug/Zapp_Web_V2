- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 47s;OK lint 2s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (17/10 15:01, gerados por máquina: valem mais que números escritos à mão)
```
 src/lib/__tests__/crossTabDrainLock.test.ts        | 167 ++++++++++++++
 src/lib/__tests__/productName.test.ts              |  15 ++
 src/lib/__tests__/serverLogin.test.ts              |  82 ++++++-
 src/lib/crossTabDrainLock.ts                       | 245 +++++++++++++++++++++
 src/lib/journey/__tests__/mappers.test.ts          |  65 ++++++
 src/lib/journey/mappers.ts                         | 110 ++++++++-
 src/lib/offlineQueue.ts                            |  66 +++++-
 src/lib/productName.ts                             |  20 ++
 src/lib/serverLogin.ts                             |  93 +++++++-
 src/lib/slaTimeline.ts                             | 102 ++++++++-
 src/pages/ChatPopup.tsx                            |   8 +-
 src/pages/ResetPassword.tsx                        | 146 +++++++++++-
 .../ChatPopup.rolagem-mensagem-nova.test.tsx       |  19 +-
 .../QueuesComparisonSLA.landmarks.test.tsx         |  10 +-
 .../__tests__/ResetPassword.acessivel.test.tsx     |  20 ++
 .../ResetPassword.redirect-cancelavel.test.tsx     |  20 ++
 src/providers/AppProviders.tsx                     |  11 +
 src/services/auth.service.ts                       |  35 ++-
 src/services/navigation.service.ts                 |  13 +-
 src/styles/utilities.css                           |  28 +++
 20 files changed, 1242 insertions(+), 33 deletions(-)
```
- Testes alterados neste cartão (8 arquivo[s]) rodados AGORA no seu commit: Test Files 8 passed (8);Tests 101 passed (101)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Passada adversarial da 1ª entrega: juiz indisponível (não bloqueou)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — diff grande (75479 caracteres): cartão deveria ser menor; padrão sensível: padrão:rateLimit|rate_limit

Especialista: worker (geral)

## O que mudou e por quê
Lote B05-misc-20 (src/lib, src/outros, src/pages). Direção por área da matriz: **base dia, "o que for só-da-origin entra inteiro"** (docs/plans/sync/dados/lotes.json + docs/DECISAO-MERGE-POR-AREA-SYNC22-2026-10-17.md §3/§4). Nada de `-X ours/theirs`, nada de merge real/push.
Medição que sustenta a escolha por path: `git log -1 --format=%ci <rev> -- <path>` põe a origin (025d0258dc "lote 880 cartões", 2026-10-16 15:59) mais nova que a dia (d723a90107, 2026-10-15 17:32) nos 19 paths, e `git diff dia origin -- <path>` é aditivo em 17 deles.

- **14 paths do lote entraram com o conteúdo da origin**: journey/mappers.ts + teste, offlineQueue, serverLogin, slaTimeline, ChatPopup, ResetPassword, ChatPopup.rolagem-mensagem-nova.test, QueuesComparisonSLA.landmarks.test, ResetPassword.acessivel.test, ResetPassword.redirect-cancelavel.test, AppProviders, auth.service, navigation.service.
- **1 path por fusão manual hunk a hunk**: `src/styles/utilities.css` — o hunk da origin apagaria o bloco mobile de área segura que só a dia tem (10-14: `.safe-area-top/.safe-area-bottom` + `@media (max-width:767px)`), e o da dia apagaria o `.alvo-toque-44` da origin. Ficaram os dois blocos (28 linhas).
- **3 conflitos que o auto-merge não resolve sozinho** (os demais hunks da dia eram só a versão antiga do mesmo arquivo, conferido por `git diff origin <arquivo>`):
  1. `src/pages/ChatPopup.tsx:148`: a origin tira `tags: contact.tags || []` do `Conversation`, mas a `src/types/chat.ts` da dia exige `tags` (`error TS2322: Property 'tags' is missing ... but required in type 'Conversation'`). Devolvi a linha, mantendo as mudanças da origin (`createStorageObjectId`, `formatDocumentTitle`).
  2. `src/services/outbound-message.service.ts` — fora do commit (item 2 abaixo).
  3. `src/pages/__tests__/Index.keyboard-dashboard-view.test.tsx` — fora do commit (item 4 abaixo).
- **5 arquivos só-da-origin trazidos por dependência** (o lote não compila sem eles — `error TS2307`): `src/lib/crossTabDrainLock.ts` (usado por offlineQueue), `src/lib/productName.ts` (usado por ChatPopup), os testes dos dois, e `src/lib/__tests__/serverLogin.test.ts` (o teste do 429 que a dia tinha ficou velho contra o serverLogin da origin; o da origin cobre o mesmo caso já corrigido).

## Prova (rodada agora, neste commit)
- antes: `npx tsc -b --force` → 3 erros (TS2307 x2, TS2322 x1); suítes dos módulos do lote com 4 arquivos vermelhos.
- depois: `npx tsc -b --force` → **exit=0, 0 erro**.
- depois: `npx vitest run <15 arquivos dos módulos do lote>` → **Test Files 15 passed (15) / Tests 170 passed (170)** (serverLogin, offlineQueue, crossTabDrainLock, productName, journey/mappers, navigation.service, ChatPopup x3, QueuesComparisonSLA, ResetPassword x2, auth.service.signIn).

## O que NÃO fechei e por quê (subconjunto mapeado, motivo medido)
1. **`.env.production` — não tocado.** A origin flipa `VITE_CRM_INTEGRATION_ENABLED=false→true`. O doc de decisão do merge marca como decisão manual do dono da Fase 9 e o cartão o exclui. Ficou `false`; precisa de sim/não do Joaquim antes de ligar.
2. **`src/services/outbound-message.service.ts` + `src/services/__tests__/outbound-message.service.test.ts` — o par ficou na dia.** Os dois lados ficam vermelhos: o teste da origin passa 15/16 e o único vermelho é "a fila é do usuário: trocar de atendente na mesma máquina não envia o texto alheio (fila offline)", que exige `userId` gravado no item da fila — **nenhum arquivo da origin escreve esse campo** (`git grep "userId:" a9b4d6c6fb -- src/lib src/services` só acha a declaração do tipo em `offlineQueue.ts:34`; `readAuthenticatedUserId` só existe dentro de `mediaVolumeStore.ts`). É contrato pendente da própria origin, não regressão da dia: esse teste não existe em `d723a90107`. O teste da dia, contra o serviço da origin, fica 4/16 vermelho (expectativas antigas de `invoke`, sem os cabeçalhos do `invokeEdge`). Fechar verde exigiria implementar a posse da fila por usuário — feature de produto, não resolução de merge.
3. **`src/lib/invokeEdge.ts` + `src/lib/__tests__/invokeEdge.test.ts` — fora**, como par só-da-origin do item 2 (sem consumidor na dia depois que o serviço voltou). O `invokeEdge.erro.test.ts` da origin já fecha vermelho sozinho (1 teste pendente: `expected FunctionsHttpError to be an instance of EdgeFunctionError`).
4. **`src/pages/__tests__/Index.keyboard-dashboard-view.test.tsx` — ficou na dia.** Os testes PE-30/PE-31 que a origin acrescenta dependem do `src/pages/Index.tsx` da origin (`unreadNotifications={unreadTotal.count}`), path só-da-origin **fora do lote** (a dia tem `unreadNotifications={0}` em `Index.tsx:124`). Sem a implementação junto, o teste falha `expected '0' to be '7'`.
5. **`src/services/__tests__/auth.service.signIn.test.ts` — ficou na dia.** O teste que a origin acrescenta (linha 68) espera a mensagem neutra ("Não foi possível entrar a partir desta rede…") e o `src/services/auth.service.ts:26` da própria origin devolve a detalhada ("Acesso bloqueado pela política de rede…"): a origin fecha vermelha no próprio teste. Não inventei mudança de texto de produto.

## Nota para o integrador
20 arquivos, 1.242 inserções / 33 remoções, 81.097 caracteres contra a dia. Os 20 arquivos são: 15 paths do lote + 5 só-da-origin listados acima. Nada de produção fora disso.
