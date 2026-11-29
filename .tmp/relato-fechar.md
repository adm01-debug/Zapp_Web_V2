- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 97s;OK lint 4s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (10/10 20:34, gerados por máquina: valem mais que números escritos à mão)
```
 src/components/talkx/TalkXCampaignPaused.tsx       | 125 +++++++++++++++++--
 src/components/talkx/TalkXView.tsx                 |  48 +++++++-
 .../talkx/__tests__/TalkXCampaignPaused.test.tsx   | 129 +++++++++++++++++--
 .../talkx/__tests__/TalkXView.routing.test.tsx     |  94 ++++++++++++++
 .../talkx/__tests__/talkxPausedPanels.test.ts      | 136 +++++++++++++++++++++
 src/components/talkx/tracking/talkxKeyMetrics.ts   |  73 +++++++++++
 src/components/talkx/tracking/talkxSentSummary.ts  |  63 ++++++++++
 7 files changed, 643 insertions(+), 25 deletions(-)
```
- Testes alterados neste cartão (3 arquivo[s]) rodados AGORA no seu commit: Test Files 3 passed (3);Tests 25 passed (25)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: integrar — sem risco detectado

Especialista: worker (mensageria) (area-mensageria)

CONCLUÍ. A tela própria da campanha pausada agora está roteada e nomeia quem pausou; nada ficou pendente
no escopo do cartão.

## O que mudou e por quê
- src/components/talkx/TalkXView.tsx: campanha `paused` passa a abrir a tela própria
  `TalkXCampaignPaused` (novo topView `paused` + `openPaused`); antes caía na genérica
  "Campanha em Andamento" (`TalkXCampaignRunning`). O desvio cobre as duas rotas: o clique na linha
  (`onView`) e a ação de linha que decide o destino por status em `useCampaignRowActions` (envia
  `sending` e `paused` no mesmo handler), resolvida reescrevendo `onViewRunning` no contêiner — sem
  tocar no hook.
- src/components/talkx/TalkXView.tsx: resolve `paused_by` (uuid) para nome pelo mapa `creators` já
  carregado da lista de perfis (sem consulta nova) e repassa como `pausedByName`.
- src/components/talkx/TalkXCampaignPaused.tsx: prop opcional `pausedByName` acrescenta "quem pausou"
  ao banner ("Pausada por <nome> em <data>"), mantendo o texto atual quando o nome não resolve.
- src/components/talkx/__tests__/TalkXView.routing.test.tsx (novo): trava o roteamento — `paused` na
  tela própria pelas duas rotas; `sending` na genérica (sem regressão).
- src/components/talkx/__tests__/TalkXCampaignPaused.test.tsx: trava "quem pausou" e mantém a data.

## Prova
- vermelho antes (TalkXView.tsx no estado da base via `git show HEAD:src/components/talkx/TalkXView.tsx`):
  `npx vitest run src/components/talkx/__tests__/TalkXView.routing.test.tsx` → `Tests  2 failed | 1 passed (3)`
  (os dois casos de `paused` falham; `sending` passa).
- verde depois: `npx vitest run src/components/talkx/__tests__/TalkXView.routing.test.tsx src/components/talkx/__tests__/TalkXCampaignPaused.test.tsx src/components/talkx/__tests__/talkxPausedPanels.test.ts` → `Test Files 3 passed (3); Tests 25 passed (25)`.
- módulo inteiro: `npx vitest run src/components/talkx` → `Test Files 91 passed (91); Tests 742 passed (742)`.
- `npx eslint` nos 4 arquivos → saída vazia (0 problemas).
- commit: `05f9186b7 feat(talkx): roteia campanha pausada para a tela propria e nomeia quem pausou (X156/T13)`.

## Decisões (fora do diff de propósito)
- Documento: `docs/talkx/TALKX_MULTIPLIX.md` não existe no workspace. X156/X157 só aparecem em
  `docs/talkx/PLANO_TALKX_V4_200_ETAPAS_2026-10-01.md` (linha sem coluna de status) e em
  `docs/talkx/v4/STATUS.md`, que é gerado por script e CI-checado ("Não editar à mão"). Como não há
  linha de status editável para X156, não houve edição de documento.
- Breadcrumb: não adicionado aqui. Nenhuma tela do Talk X usa breadcrumb hoje; criar só na pausada
  ficaria inconsistente — fica para um cartão de navegação à parte.
- Painéis X160 já estão no commit anterior `eeccb5436` (tracking/TalkXSentSummaryChart,
  TalkXKeyMetricsCard, talkxSentSummary, talkxKeyMetrics); não foram retrabalhados nesta rodada.

## Sobre arquivos fora da lista (aviso do juiz)
- O aviso cita `tracking/talkxKeyMetrics.ts` e `tracking/talkxSentSummary.ts`. NÃO vieram do meu commit:
  são do commit anterior da MESMA branch e do MESMO cartão,
  `eeccb5436 feat(talkx): paineis reais na tela de campanha pausada (T13/X160)`, que criou a camada de
  dados dos painéis X160 que `TalkXCampaignPaused.tsx` importa. O juiz enxerga o range inteiro
  (`dia..SHA`) e por isso os lista. Não revertí porque a tela não compila sem eles e é trabalho já
  legítimo deste cartão. O único commit novo desta rodada (`05f9186b7`) toca só `TalkXView.tsx`,
  `TalkXCampaignPaused.tsx` e os dois testes de `__tests__/`.
