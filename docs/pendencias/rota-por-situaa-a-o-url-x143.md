# X143 — Rota por situação + URL

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)

## Descrição e origem

Rota por situação + URL.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`PARCIAL`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: Rota
- **Prova de hoje**: screenForStatus existe em src/components/talkx/talkxRoute.ts:196-213 e já mapeia paused→'paused' e completed→'report' (não mais Andamento/Monitor). A rota por URL existe: parseTalkXScreenRoute (talkxRoute.ts:220), formatTalkXRoute/replaceTalkXRoute com history.replaceState (talkxRoute.ts:262-263) e o parâmetro ?screen= validado contra SCREENS (talkxRoute.ts:187). Está LIGADO: src/components/talkx/TalkXView.tsx:30 importa screenForStatus, :189 usa `parsedScreen.route.screen ?? screenForStatus(campaign.status)` e :204-212 despacha para scheduled/running/paused/report. Teste cobrindo: src/components/talkx/__tests__/talkxRoute.test.ts:237-246.

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: screenForStatus
- **Existe hoje** (evidência da auditoria): TalkXView.tsx:213-217: pausada → Andamento, concluída → Monitor; sem URL
- **Falta**: Rota
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Pausada e concluída abrem a tela errada

## Dependências

Nenhuma registrada.

## Critério de aceite

- screenForStatus
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Prova de hoje**: screenForStatus existe em src/components/talkx/talkxRoute.ts:196-213 e já mapeia paused→'paused' e completed→'report' (não mais Andamento/Monitor). A rota por URL existe: parseTalkXScreenRoute (talkxRoute.ts:220), formatTalkXRoute/replaceTalkXRoute com history.replaceState (talkxRoute.ts:262-263) e o parâmetro éscreen= validado contra SCREENS (talkxRoute.ts:187). Está LIGADO: src/components/talkx/TalkXView.tsx:30 importa screenForStatus, :189 usa `parsedScreen.route.screen éé screenForStatus(campaign.status)` e :204-212 despacha para scheduled/running/paused/report. Teste cobrindo: src/components/talkx/__tests__/talkxRoute.test.ts:237-246.  <!-- r4062 -->
