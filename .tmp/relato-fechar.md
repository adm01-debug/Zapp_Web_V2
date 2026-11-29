- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 79s;OK lint 2s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (10/10 10:59, gerados por máquina: valem mais que números escritos à mão)
```
 src/components/talkx/TalkXTemplateActionsMenu.tsx  | 101 ++++++
 src/components/talkx/TalkXTemplateEditor.tsx       | 112 ++++---
 .../talkx/TalkXTemplateStatusControl.tsx           |  94 ++++++
 src/components/talkx/TalkXTemplateTestDialog.tsx   | 183 ++++++++++
 src/components/talkx/TalkXTemplates.tsx            |  96 +++---
 .../talkx/__tests__/TalkXTemplateActions.test.tsx  | 371 +++++++++++++++++++++
 .../__tests__/TalkXTemplateEditor.race.test.tsx    |  14 +-
 .../TalkXTemplates.duplicarAtalho.test.tsx         |  14 +-
 .../__tests__/TalkXTemplates.gallery.test.tsx      |  11 +
 .../talkx/__tests__/TalkXTemplates.states.test.tsx |   5 +
 .../talkx/__tests__/TalkXView.templates.test.tsx   |   4 +
 .../talkx/__tests__/useCampaignEditor.test.tsx     |   4 +-
 .../__tests__/useTalkXTemplates.test.ts            |  10 +-
 .../useTalkXTemplates.testSendError.test.ts        |  92 +++++
 src/hooks/integrations/useTalkXTemplateActions.ts  | 122 +++++++
 src/hooks/integrations/useTalkXTemplates.ts        |  25 +-
 16 files changed, 1163 insertions(+), 95 deletions(-)
```
- Testes alterados neste cartão (9 arquivo[s]) rodados AGORA no seu commit: Test Files 9 passed (9);Tests 145 passed | 2 expected fail (147)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — diff grande (82643 caracteres): cartão deveria ser menor; padrão sensível: padrão:requireRole|isAdmin|

Especialista: worker (geral)

## O que mudou e por quê
- src/components/talkx/TalkXTemplateTestDialog.tsx: a decisão do override passou de
  `typeof contentOverride === 'string' && contentOverride.length > 0` para apenas
  `typeof contentOverride === 'string'` — o editor SEMPRE manda `contentOverride`
  (inclusive com o texto vazio), então o que decide é a PRESENÇA da prop e não ela ter
  caracteres. Editor vazio agora testa VAZIO (recusa com "Template vazio") em vez de cair
  em `template.content` (o texto salvo) e enviar o template antigo. `mediaUrl`, `mediaType`
  e `showVariants` continuam pendurados em `hasOverride` (nada mais mudou).
- src/components/talkx/__tests__/TalkXTemplateActions.test.tsx: novo describe
  "TL-122 refazer 2" com os três caminhos sobre a janela, e `fetchVariants` exposta no
  objeto `f` (hoisted) só para provar que NÃO é chamada no caminho de override.

## Pontos do revisor ([refazer 1])
- Ponto 1 (regra por presença da prop): `TalkXTemplateTestDialog.tsx:67` virou
  `const hasOverride = typeof contentOverride === 'string';`; mediaUrl/mediaType/showVariants
  seguem pendurados em `hasOverride`, sem outras mudanças. Prova: teste `contentOverride=""`.
- Ponto 2 (caminho vazio/espaços): `contentOverride=""` e `contentOverride="   "` → clicar em
  Enviar mostra `Template vazio`, `testTemplate` NÃO é chamado, não há combobox e
  `fetchVariants` NÃO é chamada. Prova: os 2 primeiros `it` do novo describe em
  `TalkXTemplateActions.test.tsx`.
- Ponto 3 (caminhos texto da tela e sem prop): `contentOverride="texto na tela"` envia o texto
  DA TELA (`templateContent: 'texto na tela'`); SEM a prop (cartão/lista) vale
  `template.content` (`templateContent: 'Conteúdo salvo do template'`). Prova: os 2 últimos
  `it` do novo describe.

## Prova
- vermelho antes: `npx vitest run src/components/talkx/__tests__/TalkXTemplateActions.test.tsx`
  (com a linha antiga `contentOverride.length > 0` reaplicada) → `Test Files 1 failed (1)` /
  `Tests 1 failed | 14 passed (15)`, falha em
  `src/components/talkx/__tests__/TalkXTemplateActions.test.tsx:337`
  (`expect(await screen.findByText('Template vazio'))`).
- verde depois: `npx vitest run src/components/talkx/__tests__/TalkXTemplateActions.test.tsx`
  → `Test Files 1 passed (1)` / `Tests 15 passed (15)`.
- sem regressão nos arquivos da unificação: `npx vitest run` em TalkXTemplateEditor.race,
  TalkXTemplates.duplicarAtalho, TalkXTemplates.gallery, TalkXTemplates.states,
  useTalkXTemplates.testSendError e useCampaignEditor → `Test Files 6 passed (6)` /
  `Tests 93 passed (93)`.
- critério 3: `npm run typecheck` (`tsc -b --force`) sem saída de erro, exit 0; `npx eslint`
  nos 2 arquivos → exit 0, sem avisos; o hook de commit rodou o lint-ratchet dos 2 arquivos
  → `baseline=0, atual=0, novas=0` / `OK: nenhuma nova divida de lint foi introduzida.`

## O que NÃO fiz e por quê
- AVISO DO JUIZ (não procede): o juiz barato apontou arquivos fora da lista (TalkXTemplateActionsMenu.tsx, TalkXTemplateEditor.tsx, TalkXTemplateStatusControl.tsx, TalkXTemplates.tsx, useTalkXTemplates.*). Esses vêm EXATAMENTE dos 2 commits de cherry-pick que o próprio cartão mandou reaproveitar (a branch/commit anterior já resolvido, pontos 1-6); a minha mudança nova (commit do defeito) toca só TalkXTemplateTestDialog.tsx e __tests__/TalkXTemplateActions.test.tsx, os dois da lista. Sem o cherry-pick o Critério de Pronto era inatingível (o arquivo de teste não existe na branch do dia).
- Não toquei em TalkXTemplateEditor.tsx nem TalkXTemplates.tsx (pontos 1-6 anteriores).
- Nenhuma asserção existente foi afrouxada/removida/pulada; a fixture só ganhou a exposição
  de `fetchVariants` para asseverar que NÃO é chamada.
- DESVIO do mecanismo do cartão: o cartão mandava só `git cherry-pick 0bf6baa11`, mas a base
  daquele commit (0aa7247a8, o "unificar ações") nunca entrou na branch do dia — as duas estão
  a 54 commits da base comum (cdf3e975e) e a branch do dia NÃO tem este recurso (não existe
  TalkXTemplateTestDialog.tsx/TalkXTemplateActions.test.tsx em a86686907). Cherry-pickar só o
  0bf6baa11 dá conflito modify/delete (o arquivo alvo nem existe na minha base). Fiz
  `git cherry-pick 0aa7247a8 0bf6baa11` (os 2 commits da branch TL-122) — aplicaram limpos, sem
  conflito — e só então apliquei a correção. Sem isso o Critério de Pronto era inatingível.
  Ninguém tocou nos arquivos do módulo talkx na branch do dia desde cdf3e975e, por isso não
  houve perda de trabalho do dia nesses arquivos.
