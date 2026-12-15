# X050 — Trocar window.confirm

- **Estado**: ENTREGUE (reverificado em 12/12/2026)
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)

## Descrição e origem

Trocar window.confirm.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Nenhum diálogo nativo
- **Existe hoje** (evidência da auditoria): TalkXTemplateEditor.tsx:124,200,271,356 ainda usam window.confirm/confirm
- **Falta**: Trocar pelo kit
- **Verificação byte-a-byte**: feita em 12/12/2026 — não sobrou `window.confirm` no código (única menção são comentários de histórico em `kit/useTalkXConfirm.tsx:14` e `useTalkXLifecycle.tsx:25`). As telas confirmam pelo kit: `kit/useTalkXConfirm.tsx:49` (`confirmar(preset)` + `dialogo`, montado sobre `TalkXConfirmDialog`) usado em `TalkXTemplateEditor.tsx:34,96`, e `TalkXConfirmDialog` direto em `TalkXSuppression.tsx:949`, `TalkXLinksManager.tsx:253`, `TalkXSegments.tsx:477` e `TalkXOverview.tsx:667`.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Diálogo do navegador, sem padrão

## Dependências

X049

## Critério de aceite

- Nenhum diálogo nativo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

- 12/12/2026 — ledger fechado: `confirm()` do navegador já tinha sido trocado pelo diálogo do kit.

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: ENTREGUE (reverificado em 12/12/2026)
- **Verificação byte-a-byte**: feita em 12/12/2026 — não sobrou `window.confirm` no código (única menção são comentários de histórico em `kit/useTalkXConfirm.tsx:14` e `useTalkXLifecycle.tsx:25`). As telas confirmam pelo kit: `kit/useTalkXConfirm.tsx:49` (`confirmar(preset)` + `dialogo`, montado sobre `TalkXConfirmDialog`) usado em `TalkXTemplateEditor.tsx:34,96`, e `TalkXConfirmDialog` direto em `TalkXSuppression.tsx:949`, `TalkXLinksManager.tsx:253`, `TalkXSegments.tsx:477` e `TalkXOverview.tsx:667`.
## Histórico
- 12/12/2026 — ledger fechado: `confirm()` do navegador já tinha sido trocado pelo diálogo do kit.
