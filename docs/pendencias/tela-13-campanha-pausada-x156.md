# X156 — Tela 13 "Campanha pausada"

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)

## Descrição e origem

Tela 13 "Campanha pausada".

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`PARCIAL`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: Ligar na rota
- **Prova de hoje**: src/components/talkx/TalkXView.tsx:56 importa TalkXCampaignPaused (lazyWithRetry); :340 openPaused define topView='paused' + writeScreenRoute(c.id,'paused'); :208/:212 restaura a tela pela URL; :527-533 renderiza <TalkXCampaignPaused campaignId=... onStatusChange=...>; :440 e :449 desviam campanha paused para essa tela. talkxRoute.ts:174/187/204 aceitam o screen 'paused'. A tela tem as duas ações: TalkXCampaignPaused.tsx:242 'Retomar campanha' e :253 'Encerrar campanha'. Teste de roteamento: src/components/talkx/__tests__/TalkXView.routing.test.tsx:9,35.

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Tela própria com Retomar/Encerrar
- **Existe hoje** (evidência da auditoria): TalkXCampaignPaused.tsx (185 l., testado) sem nenhum import
- **Falta**: Ligar na rota
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Pausada aparece como "em andamento"

## Dependências

X143

## Critério de aceite

- Tela própria com Retomar/Encerrar
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).