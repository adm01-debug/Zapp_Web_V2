# X125 — Origem ZAPP / CRM 360 resolvida no servidor
- **Estado**: IMPLEMENTADO (conferido em 15/12/2026)
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)
## Descrição e origem
Origem ZAPP / CRM 360 resolvida no servidor.
> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)).
## Estado real conferido
- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Ambas as origens
- **Existe hoje** (evidência da auditoria): ZAPP via talkx_resolve_audience; CRM 360 sem dado
- **Falta**: — (conferido em 15/12/2026; nada pendente — ver "Conferência de 15/12/2026")
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Conferência de 15/12/2026
- A frase "a cadeia UI→gate está quebrada" estava truncada no card. Conferida ponta a ponta: `src/components/talkx/TalkXCampaignWizard.tsx:459` (SourceCard 'CRM 360°') desabilita por `crm360Connected`, que vem de `crm360CountQuery` em `useCampaignEditor.ts:1376` → RPC `talkx_crm360_contact_count`.
- Servidor em `origin/main`: `supabase/migrations/20261205181000_x125_origem_crm360_no_servidor.sql` cria `talkx_crm360_contact_count`, `talkx_crm360_contact_ids`, `talkx_crm360_contact_eligible` e faz `snapshot_talkx_campaign_audience` materializar `audience_source='crm360'` (linhas 272 e 355).
- Prévia do universo: `src/components/talkx/TalkXCrm360UniversePreview.tsx`.
- `npx vitest run src/components/talkx/__tests__/TalkXCampaignWizard.resumo-servidor.test.tsx` → 9/9 pass, incluindo o caso em que o número vem da RPC e não da seleção local (15/12/2026).
## Camadas afetadas
banco
## Regras de negócio aplicáveis
Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
## Raio de impacto
Público CRM indisponível
## Dependências
X036, X038
## Critério de aceite
- Ambas as origens
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Implementado (2026-12-05)
`supabase/migrations/20261205181000_x125_origem_crm360_no_servidor.sql` + UI do wizard.
- **Causa raiz**: a campanha já aceitava `audience_source='crm360'` no CHECK, no editor e no hook,
  mas nenhum caminho do servidor tratava esse valor — `snapshot_talkx_campaign_audience` caía no
  ramo `contacts` (visibilidade pessoal), não no universo CRM 360. Na UI o cartão CRM 360° ficava
  `disabled` com "Vinculação CRM 360° não configurada".
- **Correção**: `talkx_crm360_contact_count()`, `talkx_crm360_contact_ids(p_limit, p_after)` (keyset,
  ≤1000/página) e `talkx_crm360_contact_eligible(uuid)`; `snapshot_talkx_campaign_audience` ganhou o
  ramo `crm360` (universo inteiro materializado respeitando `respect_suppression` e A/B quando não há
  filtro; com filtro, o universo vira restrição no caminho normal).
- **UI**: o cartão CRM 360° sai do `disabled`, mostra a contagem de vinculados e o resumo do rail vem
  de `talkx_crm360_contact_count` (com a origem na `queryKey`), em vez de "?".
- **Verificado** (Postgres descartável): universo = 3; paginação keyset 2+1; snapshot
  `{"eligible":2,"suppressed":1}` com 2 destinatários; `anon` barrado por GRANT. Não-regressão:
  origem `contacts` continua com 2 destinatários; crm360 **com** filtro restringe dentro do universo
  (1 destinatário); revisão errada continua barrada. UI: 9/9 no teste do resumo.
- **Pendente de produção**: a migration precisa ser promovida (regra 8 — DDL).
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL (revisto em 10/12/2026)
<!-- origem 3942 --> - **Falta**: (revisto 10/12/2026) Refutado pela lente 2 (ligação). As peças citadas existem em main (bada3fac7e é ancestral de origin/main @ dee4d1fe92, commit confere) e as 3 funções/migration estão registradas em produção. Mas a cadeia UI→gate está quebrada: o card "CRM 360°"…
<!-- origem 3970 --> - **Em andamento**: PR #3849 + PR #3902 (trata deste item; conferir o estado antes de refazer)
<main perdedor> - **Estado**: ENTREGUE (código em `main`, RPCs em produção — conferido em 13/12/2026)
<main perdedor> - **Falta**: (revisto 10/12/2026) Refutado pela lente 2 (ligação). As peças citadas existem em main (bada3fac7e é ancestral de origin/main @ dee4d1fe92, commit confere) e as 3 funções/migration estão registradas em produção. Mas a cadeia UI→gate está quebrada: o card "CRM 360°"…
<main perdedor> - **Produção (13/12/2026)**: as 4 funções existem em `tnnnlkbymytvtqngbbqh` —
<main perdedor>   `talkx_crm360_contact_count()`, `talkx_crm360_contact_ids(p_limit,p_after)`,
<main perdedor>   `talkx_crm360_contact_eligible(p_contact_id p)` e `snapshot_talkx_campaign_audience(p_campaign_id,p_expected_revision)`.
<main perdedor>   Universo real hoje: **1 contato elegível** em `crm_contact_links` — o card fica habilitado, o volume
<main perdedor>   baixo é ausência de vinculação de CRM, não falha da cadeia UI→RPC.
<!-- origem 3844 --> - **Estado**: PARCIAL (revisto em 10/12/2026)
<!-- origem 3844 --> - **Falta**: (revisto 10/12/2026) Refutado pela lente 2 (ligação). As peças citadas existem em main (bada3fac7e é ancestral de origin/main @ dee4d1fe92, commit confere) e as 3 funções/migration estão registradas em produção. Mas a cadeia UI→gate está quebrada: o card "CRM 360°"…
<!-- origem 3849 --> - **Estado**: ENTREGUE (verificado em produção em 12/12/2026)
<!-- origem 3849 --> - **Promovida e conferida em produção (12/12/2026)**: `talkx_crm360_contact_count`, `talkx_crm360_contact_ids` e `talkx_crm360_contact_eligible` existem em `pg_proc` com `prosecdef=true`; migration `20261205181000_x125_origem_crm360_no_servidor.sql` em `origin/main`. O item fecha.
<!-- origem 3902 --> - **Estado**: ENTREGUE (código em `main`, RPCs em produção — conferido em 13/12/2026)
<!-- origem 3902 --> - **Produção (13/12/2026)**: as 4 funções existem em `tnnnlkbymytvtqngbbqh` —
<!-- origem 3902 -->   `talkx_crm360_contact_count()`, `talkx_crm360_contact_ids(p_limit,p_after)`,
<!-- origem 3902 -->   `talkx_crm360_contact_eligible(p_contact_id p)` e `snapshot_talkx_campaign_audience(p_campaign_id,p_expected_revision)`.
<!-- origem 3902 -->   Universo real hoje: **1 contato elegível** em `crm_contact_links` — o card fica habilitado, o volume
<!-- origem 3902 -->   baixo é ausência de vinculação de CRM, não falha da cadeia UI→RPC.
<!-- origem 3970 --> - **Em andamento**: PR #3849 + PR #3902 (trata deste item; conferir o estado antes de refazer)
<!-- origem 3839 --> ## Promovido a produção (12/12/2026)
<!-- origem 3839 --> A nota "pendente de produção" deste item estava **obsoleta**: `20261205181000_x125_origem_crm360_no_servidor.sql`
<!-- origem 3839 --> já está em `supabase_migrations.schema_migrations` no projeto oficial. Conferido no audit completo de
<!-- origem 3839 --> drift em 12/12/2026: **0 migrations da `main` fora de produção** (1268 = 1268).
<!-- Uniao sem perda: linhas que existiam na PR #3963 e nao estavam no topo. -->
<!-- origem 3963 --> - **Produção (13/12/2026)**: as 4 funções existem em `tnnnlkbymytvtqngbbqh` —
<!-- origem 3963 -->   `talkx_crm360_contact_count()`, `talkx_crm360_contact_ids(p_limit,p_after)`,
<!-- origem 3963 -->   `talkx_crm360_contact_eligible(p_contact_id p)` e `snapshot_talkx_campaign_audience(p_campaign_id,p_expected_revision)`.
<!-- origem 3963 -->   Universo real hoje: **1 contato elegível** em `crm_contact_links` — o card fica habilitado, o volume
<!-- origem 3963 -->   baixo é ausência de vinculação de CRM, não falha da cadeia UI→RPC.
<!-- origem 3963 --> - **Estado**: PARCIAL (revisto em 10/12/2026)
<!-- origem 3963 --> - **Falta**: (revisto 10/12/2026) Refutado pela lente 2 (ligação). As peças citadas existem em main (bada3fac7e é ancestral de origin/main @ dee4d1fe92, commit confere) e as 3 funções/migration estão registradas em produção. Mas a cadeia UI→gate está quebrada: o card "CRM 360°"…
<!-- origem 3963 --> - **Pendente de produção**: a migration precisa ser promovida (regra 8 — DDL).
<!-- origem 4013 --> - **Estado**: ENTREGUE (código em `main`, RPCs em produção — conferido em 13/12/2026)
<!-- origem 4062 -->   de `talkx_crm360_contact_count` (com a origem na `queryKey`), em vez de "é".
