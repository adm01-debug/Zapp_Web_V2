# X126 — 7 filtros de audiência

- **Estado**: ✅ ENTREGUE (X126, 06/12/2026)
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)

## Descrição e origem

7 filtros de audiência.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Os 7 do mock
- **Existe hoje** (evidência da auditoria): TalkXAudienceFilters.tsx:48-57: 5 ligados; funil e RFM desabilitados
- **Falta**: Projeção
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Filtros comerciais ausentes

## Dependências

X037–X040

## Critério de aceite

- Os 7 do mock
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Prova de hoje (06/12/2026)

- **Causa raiz**: `TalkXAudienceFilters.tsx` tinha `funnel_stage` e `rfm` com `field: null`, então os dois controles apareciam desabilitados ("sem dados ainda"); a whitelist de campos da RPC `talkx_audience_query` (`supabase/migrations/20261002391230_talkx_audience_rpc.sql:17`) não conhecia `relationship_stage` nem `rfm_segment`, embora as colunas já existissem na projeção `public.talkx_contact_attributes` (X037 e X040).
- **Banco**: `supabase/migrations/20261206210000_x126_filtros_funil_rfm.sql` recria `talkx_audience_query` com `relationship_stage` e `rfm_segment` na whitelist; o predicado compila contra a projeção via subconsulta correlacionada (`min(p.<col>) where p.contact_id = c.id`), sem JOIN que duplicaria linha na contagem. `REVOKE`/`GRANT` de `service_role` preservados.
- **UI**: `src/components/talkx/TalkXAudienceFilters.tsx` — `funnel_stage` → `field: 'relationship_stage'`, `rfm` → `field: 'rfm_segment'`, ambos em `CONTROLLED_FIELDS` e renderizados por `TextFilter` (texto livre; o valor vem do CRM, não há lista canônica no front).
- **Motor de segmentos**: `src/hooks/integrations/useTalkXSegments.ts` — `RuleField` e `RULE_FIELDS` ganham os dois campos (`kind: 'text'`, `category: 'comercial'`).
- **Testes**: `npx vitest run src/components/talkx/__tests__/TalkXAudienceFilters.test.tsx` → 18 verdes, incluindo "Estágio no funil e RFM escrevem regra nos campos da projeção" e "'Limpar filtros' apaga também as regras de estágio e RFM". Suíte `src/components/talkx` + hooks de integração → **190 arquivos, 1.681 testes verdes**. `npx tsc --noEmit` limpo.
- **NÃO VERIFICADO**: migration não rodou em banco (aguarda promoção a produção, regra 8).
