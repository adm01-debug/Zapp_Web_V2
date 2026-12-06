# Talk X — matriz tela × estado (X055)

> Gerado por `node scripts/talkx/gen-estados.mjs`. Não edite à mão: rode o
> gerador. `node scripts/talkx/gen-estados.mjs --check` falha quando este
> arquivo divergir do código.

Cada célula traz o `arquivo:linha` onde a tela adota aquele estado do sistema.
`—` significa que a tela ainda não trata o estado (dívida conhecida, não
esquecimento).

Estado forçado para conferência visual (prancha `?view=talkx-kit`, só em DEV ou
com `VITE_TALKX_KIT=1`, lido de `src/components/talkx/kit/forcedState.ts`):
`?talkxState=empty` · `?talkxState=loading` · `?talkxState=error` · `?talkxState=crm` · `?talkxState=wa` · `?talkxState=perm`

| Tela | Vazio | Carregando (esqueleto) | Erro de consulta | CRM 360 indisponível | WhatsApp desconectado | Sem permissão |
|---|---|---|---|---|---|---|
| `src/components/talkx/TalkXAnalytics.tsx` | `335` | `333`, `418` | `330` | — | — | — |
| `src/components/talkx/TalkXAudienceFilters.tsx` | — | — | — | — | — | — |
| `src/components/talkx/TalkXCampaignPaused.tsx` | `169` | `166` | `162` | — | — | — |
| `src/components/talkx/TalkXCampaignRunning.tsx` | — | `182`, `476`, `589`, `873` | `176`, `309`, `472`, `583`, `869` | — | — | — |
| `src/components/talkx/TalkXCampaignScheduled.tsx` | `121` | `118` | `114` | — | — | — |
| `src/components/talkx/TalkXCampaignWizard.tsx` | — | — | — | — | `440` | — |
| `src/components/talkx/TalkXContactSelector.tsx` | — | — | — | — | — | — |
| `src/components/talkx/TalkXHelp.tsx` | — | — | — | — | — | — |
| `src/components/talkx/TalkXInteractiveEditor.tsx` | — | — | — | — | — | — |
| `src/components/talkx/TalkXLiveMonitor.tsx` | `224` | `222`, `290`, `368` | `218`, `286`, `364` | — | — | — |
| `src/components/talkx/TalkXMediaDropzone.tsx` | — | — | — | — | — | — |
| `src/components/talkx/TalkXMessageEditor.tsx` | — | — | — | — | — | — |
| `src/components/talkx/TalkXMessagePreview.tsx` | — | — | — | — | — | — |
| `src/components/talkx/TalkXOverview.tsx` | `457`, `526` | `450`, `452`, `509` | `442`, `514` | — | — | — |
| `src/components/talkx/TalkXScheduleTimeline.tsx` | — | — | — | — | — | — |
| `src/components/talkx/TalkXSegments.tsx` | `553`, `555` | `466`, `551`, `661` | `476`, `547` | `491` | — | — |
| `src/components/talkx/TalkXSettings.tsx` | — | `34` | `30` | — | — | — |
| `src/components/talkx/TalkXSuppression.tsx` | `655`, `657` | `653`, `737`, `901` | `649` | — | — | — |
| `src/components/talkx/TalkXTemplateApprovalControl.tsx` | — | — | — | — | — | — |
| `src/components/talkx/TalkXTemplateEditor.tsx` | — | `547` | `543` | — | — | — |
| `src/components/talkx/TalkXTemplateImportDialog.tsx` | — | — | — | — | — | — |
| `src/components/talkx/TalkXTemplateTestDialog.tsx` | — | — | — | — | — | — |
| `src/components/talkx/TalkXTemplates.tsx` | `435`, `439`, `446` | `387`, `433`, `475`, `509` | `429` | — | — | — |
| `src/components/talkx/TalkXView.tsx` | `466` | `63`, `463`, `596` | `459` | — | `750` | — |
| `src/components/talkx/TalkXWizardDelivery.tsx` | — | — | — | — | `105` | — |

## Resumo

- **Vazio**: 9 de 25 telas
- **Carregando (esqueleto)**: 12 de 25 telas
- **Erro de consulta**: 12 de 25 telas
- **CRM 360 indisponível**: 1 de 25 telas
- **WhatsApp desconectado**: 3 de 25 telas
- **Sem permissão**: 0 de 25 telas

## Como usar

1. `node scripts/talkx/gen-estados.mjs` regenera este arquivo.
2. `node scripts/talkx/gen-estados.mjs --check` (rc 0) prova que ele bate com o código.
3. Para ver o estado na tela de verdade: abra o módulo com
   `?view=talkx&talkxState=<valor>` (ex.: `error`) e confira contra
   `docs/talkx/references/17_Estados_do_Sistema_e_Modais.png`.

## Estado forçado — cobertura no código

O parâmetro `?talkxState=` e os valores acima vêm de
`src/components/talkx/kit/forcedState.ts` (`TALKX_FORCED_STATES`); o
`TalkXQueryBoundary` (`src/components/talkx/kit/states.tsx`) respeita o estado
forçado antes da consulta real. Implementação (arquivo:linha):
- `src/components/talkx/kit/forcedState.ts:10`
- `src/components/talkx/kit/forcedState.ts:63`
- `src/components/talkx/kit/forcedState.ts:72`
- `src/components/talkx/kit/states.tsx:9`
- `src/components/talkx/kit/states.tsx:374`

Estados sem nenhuma tela adotando: Sem permissão.
