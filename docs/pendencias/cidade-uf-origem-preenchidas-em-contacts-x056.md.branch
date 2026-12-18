# X056 — Cidade/UF/origem preenchidas em contacts
- **Estado**: ENTREGUE — IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)
## Descrição e origem
Cidade/UF/origem preenchidas em contacts.
> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)).
## Estado real conferido
- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Backfill + cobertura por atributo
- **Existe hoje** (evidência da auditoria): 0 ocorrências de talkx_backfill_contact_fields
- **Falta**: Backfill a partir da projeção
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Camadas afetadas
UI
## Regras de negócio aplicáveis
Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
## Raio de impacto
Filtro de localização quase sem dado
## Dependências
X037–X040
## Critério de aceite
- Backfill + cobertura por atributo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Implementado (2026-12-05)
`supabase/migrations/20261205180000_x056_cidade_uf_origem_em_contacts.sql` + edge `crm-integration`.
- **Causa raiz**: a projeção `talkx_contact_attributes` e `contacts` tinham as colunas
  `city`/`state`/`lead_origin`, mas nada as preenchia. A edge `crm-integration` (ação
  `attributesBatch`) pedia ao CRM só `id,relationship_stage,relationship_score,sentiment,source`
  e a RPC `talkx_apply_contact_attributes_batch` gravava 5 colunas, sem localização nem origem.
- **Correção**: a edge passa a pedir e enviar `city`/`state`; a RPC aceita `city`/`state` por linha
  (UF em `upper()`) e reflete `city`/`state`/`lead_origin` (do `lead_source`) em `public.contacts`
  com `COALESCE` — o valor do CRM vence e a ausência nunca apaga o existente. Índice
  `idx_contacts_city_state` para os filtros de segmento.
- **Efeito colateral resolvido**: `RULE_FIELDS` marcava `lead_origin` como `comingSoon` ("nada
  preenche a coluna"). O filtro foi liberado e entra na estimativa/PostgREST.
- **Verificado**: migrations aplicadas limpas em Postgres descartável; lote grava city/state
  normalizando UF; id inexistente ignorado; lote sem `city` não apaga o existente; lote vazio
  devolve 0. Suíte: 261 arquivos / 2344 testes verdes, `tsc --noEmit` limpo.
- **Pendente de produção**: a migration precisa ser promovida (regra 8 — DDL).
## Conferencia de 13/12/2026
Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO
<!-- origem 4080 --> ## Promovido a produção (12/12/2026)
<!-- origem 4080 --> A nota "pendente de produção" deste item estava obsoleta. Audit de drift em 12/12/2026: **0 migrations
<!-- origem 4080 --> da `main` fora de produção** (1268 = 1268) e 0 migrations aplicadas sem arquivo na `main`.
<main perdedor> - **Estado**: IMPLEMENTADO
<main perdedor> ## Promovido a produção (12/12/2026)
<main perdedor> A nota "pendente de produção" deste item estava obsoleta. Audit de drift em 12/12/2026: **0 migrations
<main perdedor> da `main` fora de produção** (1268 = 1268) e 0 migrations aplicadas sem arquivo na `main`.
## Promovido a produção (12/12/2026)
A nota "pendente de produção" deste item estava obsoleta. Audit de drift em 12/12/2026: **0 migrations
da `main` fora de produção** (1268 = 1268) e 0 migrations aplicadas sem arquivo na `main`.
