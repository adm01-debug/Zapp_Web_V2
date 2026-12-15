# X080 — Ações de linha persistidas

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.8 Talk X — Fase 7 · Visão geral (X077–X082: 0 concluídos)

## Descrição e origem

Ações de linha persistidas.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.8 Talk X — Fase 7 · Visão geral (X077–X082: 0 concluídos)).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`PARCIAL`) vinha da auditoria de 12/10/2026 e **não foi
reverificado desde então**. A entrega foi feita depois, por outra sessão, e o documento
ficou para trás.

- **Lacuna que o documento declarava**: Regras via useTalkXLifecycle
- **Prova de hoje**: A lacuna declarada (regras via useTalkXLifecycle) foi fechada: src/components/talkx/TalkXOverview.tsx:80 instancia useTalkXLifecycle, :108 monta useCampaignRowActions e :120 roteia as acoes de ciclo de vida para o controlador unico (`onLifecycle: (kind, campaign) => lifecycle.request({ kind, target: campaign })`); os dialogos sao renderizados uma vez em :572-573. Regras por status ficam em campaignRowActions (src/components/talkx/useCampaignRowActions.tsx:55-59). Pausar com motivo e obrigatorio e persiste: useCampaignRowActions.tsx:168-176 ("pausa sem motivo nao vai ao servidor") -> useTalkXLifecycle.tsx:257-258 -> useTalkX.ts:537-539 invoca a edge talkx-send com `action:'pause', reason`, que valida e grava (supabase/functions/talkx-send/index.ts:498-510 `p_pause_reason`); a funcao esta no manifesto (supabase/deployment-manifest.json:2883-2884). Duplicar/excluir usam RPC viva no banco oficial: SELECT em pg_proc devolve duplicate_talkx_campaign e delete_talkx_campaign. Teste: src/components/talkx/__tests__/useCampaignRowActions.test.tsx.

Conferido com refutação adversarial: a afirmação "já está pronto" foi submetida a lentes
independentes (ligação ponta a ponta e cobertura do critério de aceite) e **nenhuma
conseguiu derrubá-la** (? voto(s), 0 refutação(ões)). Um item cujo componente
existisse sem estar ligado, ou cuja entrega cobrisse só parte do critério, teria voltado
para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Duplicar/excluir com regra/pausar com motivo
- **Existe hoje** (evidência da auditoria): useCampaignRowActions.tsx em TalkXOverview.tsx:88
- **Falta**: Regras via useTalkXLifecycle
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Ações divergentes entre telas

## Dependências

X051

## Critério de aceite

- Duplicar/excluir com regra/pausar com motivo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- [r4062] conseguiu derrubá-la** (é voto(s), 0 refutação(ões)). Um item cujo componente
