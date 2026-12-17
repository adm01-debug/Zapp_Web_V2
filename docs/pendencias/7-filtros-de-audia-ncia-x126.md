# X126 — 7 filtros de audiência

- **Estado**: ENTREGUE — IMPLEMENTADO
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

## Implementado (2026-12-05)

Os 7 filtros do mock: Status do contato, Empresa, **Estágio no funil**, Vendedor, **RFM**,
Localização (UF e cidade). Os dois últimos estavam DESABILITADOS com "sem dados ainda"
porque `talkx_audience_query` só conhecia colunas de `public.contacts` ? e estágio comercial
e segmento RFM moraram desde sempre na projeção `talkx_contact_attributes`
(`relationship_stage` desde X037, `rfm_segment` desde X040).

- **Banco**: `supabase/migrations/20261205182000_x126_estagio_funil_e_rfm_no_motor.sql` reescreve
  `talkx_audience_query` (corpo vivo de 20261003232707) acrescentando os dois campos à whitelist
  (kind `enum`: eq/neq/is_empty) e lendo-os por **LEFT JOIN** na projeção. O LEFT JOIN é o ponto
  crítico: contato sem linha na projeção continua entrando na audiência (só não casa `eq`) ?
  ninguém some só porque a sincronização do CRM ainda não rodou.
- **UI**: `RULE_FIELDS` ganhou `relationship_stage` e `rfm_segment` (categoria comercial) e
  `TalkXAudienceFilters.tsx` aponta os dois controles para eles, então as opções saem do mesmo
  catálogo do construtor de segmentos e a regra cai no `audience_filters` da campanha.

**Verificado em Postgres descartável** (7 casos, todos corretos):
estágio `eq` devolveu 1; RFM `eq` devolveu 1; `is_empty` devolveu 1 (o contato sem projeção);
**sem regra devolveu 3** (o LEFT JOIN não derrubou ninguém); regra antiga de `company` continuou
devolvendo 1; campo fora da whitelist e operador `contains` em `enum` continuaram barrados com 22023.

**Suíte**: 161 arquivos / 1444 testes de Talk X verdes; `tsc --noEmit` limpo.

## Conferencia de 13/12/2026
Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO
<!-- origem 4062 --> porque `talkx_audience_query` só conhecia colunas de `public.contacts` é e estágio comercial
<!-- origem 4062 -->   crítico: contato sem linha na projeção continua entrando na audiência (só não casa `eq`) é
