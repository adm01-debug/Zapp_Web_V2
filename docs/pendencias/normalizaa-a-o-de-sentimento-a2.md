# A2 — Normalização de sentimento

- **Estado**: ✅ ENTREGUE (corrigido em 04/12/2026, PR #3630)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)

## Descrição e origem

Normalização de sentimento.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Uma só convenção
- **Existe hoje** (evidência da auditoria): Ver IA-021 (CRMAutoSync.tsx:29-44)
- **Falta**: Sync CRM canônico
- **Verificação byte-a-byte**: feita em 04/12/2026 — ver veredicto abaixo.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

CRM com sentimento inconsistente

## Dependências

Nenhuma registrada.

## Critério de aceite

- Uma só convenção
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Veredicto — conferido e corrigido em 04/12/2026: ✅ ENTREGUE

A auditoria viu duas convenções de sentimento: pt-BR canônico (`positivo|neutro|negativo|critico`)
e inglês legado (`positive|negative|neutral`, gravado por `ai-auto-tag` e `chatbot-l1`).
Os dois lados foram unificados:

**Sync do CRM (já estava correto).** O código antigo de `CRMAutoSync.tsx` que classificava por
palavra-chave e mandava `neutral` fixo foi **removido**; o enfileiramento agora vem do gatilho de
banco (`trg_enqueue_crm_sync_from_closure`). A tradução para o CRM passa por
`normalizeSentiment` em `supabase/functions/crm-integration/index.ts:10,47-52` — e, sem sentimento,
`p_sentiment` é **omitido** em vez de fabricar `'neutral'`.

**Painel de sentimento (corrigido nesta rodada, PR #3630).** `src/components/dashboard/useSentimentData.ts`
comparava o token cru com o pt-BR (`=== 'positivo'`) em 4 pontos, então linha legada em inglês não
entrava na taxa de negativo, na série diária nem no ranking por agente. Agora toda leitura passa por
`normalizeSentiment` (`@/lib/ai-vocabulary`) e `getSentimentLabel` também traduz (e ganhou "Crítico").

Verificado: `useSentimentData.test.tsx` **15/15** (2 casos novos, que falham no código antigo);
`src/components/dashboard` **300/300**; `tsc --noEmit` exit 0.

O lado da interface já tinha o caminho canônico em `src/lib/sentiment-level.ts` (`sentimentLevel`),
que traduz pt-BR e legado EN para o nível exibido.

**Estado real**: ✅ ENTREGUE.
