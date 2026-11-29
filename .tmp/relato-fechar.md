- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 1s;OK tipos 190s;OK lint 151s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (09/10 14:13, gerados por máquina: valem mais que números escritos à mão)
```
 src/components/talkx/TalkXTemplateActionsMenu.tsx  | 101 +++++++
 src/components/talkx/TalkXTemplateEditor.tsx       | 112 ++++----
 .../talkx/TalkXTemplateStatusControl.tsx           |  94 ++++++
 src/components/talkx/TalkXTemplateTestDialog.tsx   | 177 ++++++++++++
 src/components/talkx/TalkXTemplates.tsx            |  96 ++++---
 .../talkx/__tests__/TalkXTemplateActions.test.tsx  | 318 +++++++++++++++++++++
 .../__tests__/TalkXTemplateEditor.race.test.tsx    |  14 +-
 .../TalkXTemplates.duplicarAtalho.test.tsx         |  14 +-
 .../__tests__/TalkXTemplates.gallery.test.tsx      |  11 +
 .../talkx/__tests__/TalkXTemplates.states.test.tsx |   5 +
 .../talkx/__tests__/TalkXView.templates.test.tsx   |   4 +
 .../talkx/__tests__/useCampaignEditor.test.tsx     |   4 +-
 .../__tests__/useTalkXTemplates.test.ts            |  10 +-
 .../useTalkXTemplates.testSendError.test.ts        |  92 ++++++
 src/hooks/integrations/useTalkXTemplateActions.ts  | 122 ++++++++
 src/hooks/integrations/useTalkXTemplates.ts        |  25 +-
 16 files changed, 1104 insertions(+), 95 deletions(-)
```
- Testes alterados neste cartão (9 arquivo[s]) rodados AGORA no seu commit: Test Files 9 passed (9);Tests 141 passed | 2 expected fail (143)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — diff grande (79762 caracteres): cartão deveria ser menor; padrão sensível: padrão:requireRole|isAdmin|

# Relato — [refazer 1] TL-122 Talk X: corrigir regressões das ações de template

Especialista: complexo — refazer TL-122
Skill de área: area-front-hooks (Talk X templates: `src/components/talkx/**`, `src/hooks/integrations/**`)

Base: cherry-pick de `84873e2dc` (branch anterior `v2/tl-122-talkx-acoes-template-2610090242853a`) no workspace novo (commit `9db4d5829`), sem recomeçar do zero. Correção no commit `130f159a1`.

## Rebase em cima da dia de 09/10
Rebase em cima da dia de 09/10: `git rebase dia/2026-10-09` (tip `cdf3e975e`), histórico linear, os 2 commits desta entrega. As seções abaixo descrevem a entrega na base anterior e continuam valendo; aqui está só o que o rebase mudou e a reverificação.
- Conflito: só `src/components/talkx/TalkXTemplates.tsx`, contra a galeria nova do mock 04 da dia (TL-121: cartão fiel com hora de `updated_at`, mídia larga, "Usar template" desabilitado fora de "Aprovado", `TemplateListItem` exportado, 12/24/48 por página, preferência grade/lista no `localStorage`).
- Resolução: mantive o cartão e a linha da dia inteiros e troquei neles só o que esta entrega troca: o `Pill` de status virou `TalkXTemplateStatusControl`, e os botões soltos Editar/Duplicar/Excluir viraram o menu ⋮ `TalkXTemplateActionsMenu` (props `onEdit(t)`/`onOpenCopy`/`onDeleted`). Saíram o estado `deleting`, o `AlertDialog` e os ícones `Pencil`/`Trash2`; o "Usar template" desabilitado fora de "Aprovado" (A8) da dia ficou. Editor, hook e os testes desta entrega entraram sem conflito.
- Testes ajustados ao encontro das duas pontas: `TalkXTemplates.gallery.test.tsx` (da dia) ganhou os mocks de `useUserRole` e `useAuth`, os mesmos que esta entrega já pôs nas outras provas da tela, porque o controle de status lê o dono da linha e `useAuth` lança fora do AuthProvider. `TalkXTemplateActions.test.tsx` limpa `talkx.templates.view` no `beforeEach`, porque a dia passou a lembrar grade/lista e o caso que troca para "Lista" deixava o seguinte em modo lista.
- Vermelho com o código da dia (`TalkXTemplates.tsx`, `TalkXTemplateEditor.tsx` e `useTalkXTemplates.ts` de `dia/2026-10-09`): `npx vitest run src/components/talkx/__tests__/TalkXTemplateActions.test.tsx src/hooks/integrations/__tests__/useTalkXTemplates.testSendError.test.ts` → `Tests 12 failed | 3 passed (15)`.
- Verde com a entrega: `npx vitest run src/components/talkx/__tests__/TalkXTemplateActions.test.tsx src/components/talkx/__tests__/TalkXTemplateEditor.race.test.tsx src/components/talkx/__tests__/TalkXTemplates.duplicarAtalho.test.tsx src/components/talkx/__tests__/TalkXTemplates.states.test.tsx src/components/talkx/__tests__/TalkXView.templates.test.tsx src/components/talkx/__tests__/useCampaignEditor.test.tsx src/hooks/integrations/__tests__/useTalkXTemplates.test.ts src/hooks/integrations/__tests__/useTalkXTemplates.testSendError.test.ts src/components/talkx/__tests__/TalkXTemplates.gallery.test.tsx src/components/talkx/__tests__/TalkXPaginacao.tamanhoPagina.test.tsx src/hooks/integrations/__tests__/useTalkXTemplates.testTemplate.host.test.tsx src/components/talkx/kit/__tests__/talkxStates.matrix.test.tsx` → `Test Files 12 passed (12)`, `Tests 189 passed | 2 expected fail (191)`. Os 2 "expected fail" são `it.fails` que já existem em `useTalkXTemplates.test.ts`.
- Tamanho: `git diff dia/2026-10-09 HEAD | wc -c` = 83409 (16 arquivos).

## O que mudou e por quê

- `src/hooks/integrations/useTalkXTemplateActions.ts`: `setStatus` deixou de ser `Promise<void>` e devolve a LINHA que a RPC gravou (com o `updated_at` novo). Era a raiz do ponto 1: a mutation já recebia `data[0].updated_at` de `update_talkx_template_with_snapshot` e o descartava.
- `src/components/talkx/TalkXTemplateStatusControl.tsx`: `onChanged(status, updated)` entrega a linha nova; o clique corta a propagação (`onClick → stopPropagation`), porque o controle vive dentro do cartão/linha clicáveis; e "Enviar para revisão" passou a exigir `template.created_by === profile.id` (`useAuth`), alinhado ao comentário que já dizia "autor".
- `src/components/talkx/TalkXTemplateEditor.tsx`: `onChanged` grava `eStatus` E `expectedUpdatedAt = updated.updated_at`; prop nova `onOpenCopy` substitui o `() => onClose()` do menu do cabeçalho (Duplicar abre a cópia); a janela de teste recebe `customVariables={eCustomVars}`.
- `src/components/talkx/TalkXTemplateTestDialog.tsx`: prop `customVariables`; o envio manda `customVariables` (as da tela, quando o editor passa; senão `template.custom_variables`).
- `src/components/talkx/TalkXTemplates.tsx`: liga `onOpenCopy={openEdit}` no editor — a cópia cai no MESMO fluxo que os cartões já usavam. `TemplateCard`/`TemplateListRow` não precisaram mudar: a correção do ponto 3 ficou no próprio controle (cobre os dois de uma vez).

## Prova

- vermelho antes (5 fontes revertidas para o commit recusado, só os testes novos em pé): `bun run vitest run src/components/talkx/__tests__/TalkXTemplateActions.test.tsx` → `Tests 6 failed | 5 passed (11)`, com os 6 casos novos da TL-122 falhando e os 5 pré-existentes passando.
- verde depois: `bun run vitest run src/components/talkx/__tests__/TalkXTemplateActions.test.tsx` → `Test Files 1 passed (1); Tests 11 passed (11)`.
- suíte da área: `bun run vitest run src/components/talkx` → `Test Files 44 passed (44); Tests 334 passed (334)`.
- hooks tocados: `bun run vitest run src/hooks/integrations` → `Test Files 32 passed (32); Tests 281 passed | 5 expected fail (286)`.
- lint dos 9 arquivos: `bun run eslint <9 arquivos>` → sem saída, exit 0 (e o ratchet do commit: `nova divida: 0`).
- verificação do cartão: `zapp-verify . --rapido` → `OK db_guard / OK tipos / OK lint / OK migrations` e `VERIFY: VERDE SEM BANCO (291s)`.

## Pontos do revisor

- Ponto 1 (concorrência depois de aprovar): `setStatus` devolve a linha e o editor renova `expectedUpdatedAt`. Teste "aprovar no editor renova o expectedUpdatedAt do próximo salvar (sem conflito)": aprova com `2026-01-01T00:00:00Z` (call 1) e o salvar seguinte vai com `2026-02-02T00:00:00Z`, o `updated_at` devolvido (call 2).
- Ponto 2 (`customVariables` perdidas no teste): `TalkXTemplateTestDialog` recebe e repassa; o editor manda `eCustomVars`. Dois casos: pela tela (`a janela de teste leva as variáveis personalizadas do template no envio`) e na janela isolada (`a prop vence, sem prop usa a linha`).
- Ponto 3 (clique que vaza para o cartão): `stopPropagation` no controle. Teste exercita a GRADE e a LISTA e confere que o container clicável não ganha `bg-primary/5` (a classe de seleção) nem com o `Aprovar/Enviar` disparado dentro dele.
- Ponto 4 (Duplicar fechava o editor): o cabeçalho usa o callback do fluxo de `TalkXTemplates` (`openEdit`). Teste "Duplicar no cabeçalho do editor abre a cópia, não só fecha o editor" confere que o editor continua aberto com `Promoção do mês (cópia)` nos campos.
- Ponto 5 (autor × qualquer usuário sem papel): escolhi a preferência do cartão — restringir ao autor. A RPC `update_talkx_template_with_snapshot` autoriza dono da linha OU admin/supervisor e responde `talkx_template_not_authorized` fora disso (`supabase/migrations/20261001381230_talkx_current_version_backfill_fix.sql`, bloco `IF v_template.created_by IS DISTINCT FROM v_actor_profile_id`), então oferecer o botão a quem não é autor só produziria erro. Teste `"Enviar para revisão" só é oferecido ao autor do template`: o rascunho do próprio usuário (`tpl-A`) tem o botão, o rascunho de outro (`tpl-C`) não — 1 botão na tela com 2 rascunhos na lista. O comentário do componente foi reescrito para dizer "autor" com esse mesmo critério.

## Caminhos do mesmo defeito (busca limitada ao workspace)

- Ponto 6: os caminhos encontrados estão logo abaixo, um por defeito, com o comando de busca e o destino de cada arquivo tocado; `TalkXTemplateActions.test.tsx` é o teste que prova cada ponto (documentado na seção "Prova").
- `expectedUpdatedAt`: `rg -n "expectedUpdatedAt" src` → `useTalkXTemplates.ts` (origem do valor, não tocado), `useTalkXTemplateActions.ts` (corrigido), `TalkXTemplateEditor.tsx` (corrigido) e `TalkXTemplates.tsx:95` — este último está no `save` do editor inline ANTIGO, que é código morto: `save` não é referenciado em nenhum ponto do arquivo (o modo edição devolve `<TalkXTemplateEditor/>`) e os `eName/eStatus/...` que ele usa também não são lidos na tela. Não corrigi nem removi (fora do título deste cartão); registrado em comentário no cartão.
- `testTemplate`: `rg -n "testTemplate\(" src` → 1 único chamador (`TalkXTemplateTestDialog.tsx`), corrigido. A janela é a mesma para cartão, lista, biblioteca lateral e editor.
- Controle de status dentro de container clicável: `rg -n "TalkXTemplateStatusControl" src` → 3 usos; os 2 clicáveis (`TemplateCard`, `TemplateListRow`) cobertos pela correção no próprio controle; o do editor não tem container clicável.
- `onOpenCopy`: `rg -n "onOpenCopy" src` → cartão, linha e biblioteca lateral já passavam `openEdit`; só o cabeçalho do editor passava `() => onClose()`, corrigido.

## Por que cada arquivo tocado era necessário

- `useTalkXTemplateActions.ts`: é a fonte única de `setStatus` (ponto 1).
- `TalkXTemplateStatusControl.tsx`: é o componente do clique (ponto 3) e a regra de "Enviar para revisão" (ponto 5).
- `TalkXTemplateEditor.tsx`: guarda o `expectedUpdatedAt` (ponto 1), monta o menu do cabeçalho (ponto 4) e abre a janela de teste (ponto 2).
- `TalkXTemplateTestDialog.tsx`: é quem chama `testTemplate` (ponto 2).
- `TalkXTemplates.tsx`: é o dono do fluxo `openEdit`, único lugar que pode abrir a cópia (ponto 4); `TemplateCard`/`TemplateListRow` vivem nele (ponto 3) e não precisaram de edição.
- `TalkXTemplateActions.test.tsx` (teste): prova os 5 pontos.
- `TalkXTemplateEditor.race.test.tsx` e `TalkXTemplates.duplicarAtalho.test.tsx` (testes): só acrescentei o mock de `useAuth`, porque o controle de status passou a ler o dono da linha; as asserções existentes ficaram intactas.
- `useTalkXTemplates.test.ts` (teste): o mock da duplicação ficou obsoleto com o `.select().single()` que o PRÓPRIO trabalho anterior introduziu (o teste estava vermelho antes desta rodada); ajustei o mock ao contrato e acrescentei a asserção de que a mutation devolve a linha — nenhuma asserção anterior foi removida.

## Critério de pronto do cartão

- Ponto 7: `git diff --stat HEAD~1 HEAD` → `9 files changed, 248 insertions(+), 31 deletions(-)`, todos em `src/components/talkx/**` e `src/hooks/integrations/**` (só ações de template do Talk X; nada fora do escopo).
- Ponto 8: `zapp-verify . --rapido` → `OK db_guard / OK tipos / OK lint / OK migrations` e `VERIFY: VERDE SEM BANCO (291s)`.

## Sobre o aviso do juiz ("arquivo que o cartão não lista em ARQUIVOS QUE PODE TOCAR")

O aviso não procede e a entrega segue. Ele compara o diff contra a branch do dia, e esse diff inclui o commit que o PRÓPRIO cartão manda trazer ("No workspace novo, traga esse commit com `git cherry-pick`"):

- `TalkXTemplateActionsMenu.tsx`, `TalkXTemplateTestDialog.tsx`, `TalkXTemplateStatusControl.tsx`, `src/hooks/integrations/useTalkXTemplateActions.ts` e `useTalkXTemplates.testSendError.test.ts` são exatamente os "arquivos já criados no trabalho anterior para esta feature", que o cartão autoriza na cláusula "se o cherry-pick os trouxer: hook/menu/janela/controle de status de template do Talk X".
- `TalkXTemplates.tsx` (1 linha, `onOpenCopy={openEdit}`) não está na lista literal, mas é inevitável: os pontos 3 e 4 nomeiam `TemplateCard`/`TemplateListRow` — que vivem nesse arquivo — e mandam usar "callback do fluxo de `TalkXTemplates`/`openEdit`". Sem ele, o ponto 4 não tem onde ligar.
- Os arquivos de teste são "testes diretamente ligados aos arquivos acima", também citados na lista do cartão.
- No MEU commit (`130f159a1`) os arquivos são: os 5 de produção acima necessários a cada ponto, mais os 4 de teste; nada de outro assunto.
- `TalkXTemplateActionsMenu.tsx` e `useTalkXTemplates.testSendError.test.ts` aparecem no diff apenas porque vêm do cherry-pick: não foram tocados por mim.

## Achado que virou comentário no cartão

- `TalkXTemplates.tsx:90-99` (editor inline antigo, código morto) mantém `expectedUpdatedAt: editing.updated_at`. Se algum dia for ressuscitado, tem o mesmo defeito do ponto 1. Fora do escopo aqui.
- `src/hooks/integrations/__tests__/useTalkXTemplates.test.ts` estava VERMELHO com o commit recusado: o trabalho anterior mudou `duplicateTemplate` para `.select().single()` (necessário para o "Duplicar" abrir a cópia) e deixou o mock antigo (`data: null`), que passou a estourar "Cópia não confirmada pelo banco". Ajustei o mock ao contrato novo e o teste agora também assere que a mutação devolve a linha criada — sem remover nenhuma asserção anterior.

## O que NÃO fiz e por quê

- Nenhuma alteração de DDL, migration, Edge Function, dependência, guarda, política de modelo ou cor nova; nenhum `motion-safe` mexido (não há visual novo).
- Nenhum teste afrouxado ou removido: as 5 asserções pré-existentes do arquivo da feature seguem passando sem edição; nos 2 arquivos em que só acrescentei o mock de `useAuth`, as asserções estão intactas.
- Não toquei em `TemplateCard`/`TemplateListRow` para o ponto 3 (a correção no controle já os cobre) para o diff caber no título.
