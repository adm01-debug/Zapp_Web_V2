# X159 — "Checklist para retomar"

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)

## Descrição e origem

"Checklist para retomar".

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`PARCIAL`) vinha da auditoria de 12/10/2026 e **não foi
reverificado desde então**. A entrega foi feita depois, por outra sessão, e o documento
ficou para trás.

- **Lacuna que o documento declarava**: UI (RPC X026 no banco, sem tela)
- **Prova de hoje**: UI existe e está ligada: src/components/talkx/tracking/TalkXResumeChecklist.tsx renderizado em src/components/talkx/TalkXCampaignRunning.tsx:904 (hook useTalkXResumeChecklist na linha 715, import na 17-18), tela montada em src/components/talkx/TalkXView.tsx:574. Os 5 itens persistidos: ITEM_ORDER = ['segments','templates','limits','schedule','autoresponse'] em src/hooks/integrations/useTalkXResumeChecklist.ts:98, gravados pela RPC log_talkx_campaign_checklist (viva no banco: pg_proc, args p_campaign_id uuid, p_items jsonb) e verificação automática por talkx_campaign_resume_precheck (também viva). Testes: src/components/talkx/__tests__/TalkXResumeChecklist.test.tsx:140 e TalkXCampaignRunning.checklist.test.tsx:141.

Conferido com refutação adversarial: a afirmação "já está pronto" foi submetida a lentes
independentes (ligação ponta a ponta e cobertura do critério de aceite) e **nenhuma
conseguiu derrubá-la** (? voto(s), 0 refutação(ões)). Um item cujo componente
existisse sem estar ligado, ou cuja entrega cobrisse só parte do critério, teria voltado
para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: 5 itens persistidos
- **Existe hoje** (evidência da auditoria): RPC X026 no banco, sem tela
- **Falta**: UI
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Retomada sem roteiro

## Dependências

X156

## Critério de aceite

- 5 itens persistidos
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- [r4062] conseguiu derrubá-la** (é voto(s), 0 refutação(ões)). Um item cujo componente
