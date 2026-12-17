# X120 — Checagens de lançamento no servidor
- **Estado**: ENTREGUE (verificado em produção em 12/12/2026)
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)
## Descrição e origem
Checagens de lançamento no servidor.
> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)).
## Estado real conferido
- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: talkx_campaign_launch_checks
- **Existe hoje** (evidência da auditoria): Nada (0)
- **Falta**: (revisto 10/12/2026) As duas primeiras lentes NÃO refutam (RPC está em main — PR #3441 merged=true, merged_at 2026-11-28, base.ref=main, merge_commit f5373f7c76; confirmado em produção via db_query: proc existe, prosecdef=true, anon_can_exec=false, auth_can_exec=true; hook e UI realmente ligados —…
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Implementado (verificado no código — o doc estava defasado)
- **Banco** — `supabase/migrations/20261010042500_talkx_campaign_launch_checks.sql`: RPC `talkx_campaign_launch_checks(p_campaign_id uuid)`, anon revogado, `authenticated` com grant.
- **Hook** — `src/hooks/integrations/useTalkXLaunchChecks.ts` + teste `src/hooks/integrations/__tests__/useTalkXLaunchChecks.test.tsx`.
- **Integrado na tela** — `src/components/talkx/TalkXWizardDelivery.tsx:22` (import), `:353` (chamada), `:474` (blockers do servidor exibidos e travando o lancamento). Regra: servidor e a fonte da verdade, o cliente nao decide sozinho.
## Camadas afetadas
UI
## Regras de negócio aplicáveis
Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
## Raio de impacto
Lançamento sem verificação única (conexão, variáveis, supressão)
## Dependências
X119
## Critério de aceite
- talkx_campaign_launch_checks
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
<!-- origem 3942 --> - **Estado**: PARCIAL (revisto em 10/12/2026)
<!-- origem 3942 --> - **Falta**: (revisto 10/12/2026) As duas primeiras lentes NÃO refutam (RPC está em main — PR #3441 merged=true, merged_at 2026-11-28, base.ref=main, merge_commit f5373f7c76; confirmado em produção via db_query: proc existe, prosecdef=true, anon_can_exec=false, auth_can_exec=true; hook e UI realmente ligados —…
## Encerramento (12/12/2026)
Fechado com evidência de produção, não só de código:
- **Banco**: `talkx_campaign_launch_checks` responde em produção (`pg_proc`, `prosecdef=true`), migration `20261010042500_talkx_campaign_launch_checks.sql` em `origin/main`.
- **Hook**: `src/hooks/integrations/useTalkXLaunchChecks.ts` com teste próprio.
- **Ligação**: `src/components/talkx/TalkXWizardDelivery.tsx:23` (import) e `:428` (chamada); os blockers do servidor travam o lançamento na tela.
O que restava era o registro, não o trabalho.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL (revisto em 10/12/2026)
<!-- origem 3902 --> - **Estado**: ENTREGUE (verificado no código em 13/12/2026)
<!-- origem 3902 --> ## Fechamento (13/12/2026)
<!-- origem 3902 --> Confirmado no código atual da `main`: `src/components/talkx/TalkXWizardDelivery.tsx:23` importa
<!-- origem 3902 --> `useTalkXLaunchChecks` e `:428` consome `serverChecks`/`serverBlockers`, que travam o lançamento —
<!-- origem 3902 --> o servidor é a fonte da verdade e o cliente não decide sozinho. RPC `talkx_campaign_launch_checks`
<!-- origem 3902 --> e hook com teste já em `main`. Nada pendente neste item.
<!-- origem 3970 --> - **Em andamento**: PR #3849 + PR #3902 (trata deste item; conferir o estado antes de refazer)
<!-- origem main --> - **Estado**: IMPLEMENTADO (conferido em 15/12/2026)
<!-- origem main --> - **Falta**: — (conferido em 15/12/2026; nada pendente — ver "Conferência de 15/12/2026")
<!-- origem main --> ## Conferência de 15/12/2026
<!-- origem main --> - RPC `talkx_campaign_launch_checks` em main (PR #3441, `merge_commit f5373f7c76`, `is-ancestor` = true) e confirmada em produção: `prosecdef=true`, `anon_can_exec=false`, `auth_can_exec=true`.
<!-- origem main --> - Consumo no cliente: `src/components/talkx/TalkXWizardDelivery.tsx:424` (a mesma conferência roda no servidor sobre o rascunho gravado) e `src/components/talkx/TalkXCampaignScheduled.tsx:215,482` (o selo "pronta" depende do estado real).
<!-- origem main --> - `npx vitest run src/components/talkx/__tests__/TalkXCampaignScheduled.test.tsx` → 28/28 pass (15/12/2026).
<main perdedor> - **Estado**: ENTREGUE (verificado no código em 13/12/2026)
<main perdedor> ## Fechamento (13/12/2026)
<main perdedor> Confirmado no código atual da `main`: `src/components/talkx/TalkXWizardDelivery.tsx:23` importa
<main perdedor> `useTalkXLaunchChecks` e `:428` consome `serverChecks`/`serverBlockers`, que travam o lançamento —
<main perdedor> o servidor é a fonte da verdade e o cliente não decide sozinho. RPC `talkx_campaign_launch_checks`
<main perdedor> e hook com teste já em `main`. Nada pendente neste item.
## Fechamento (13/12/2026)
Confirmado no código atual da `main`: `src/components/talkx/TalkXWizardDelivery.tsx:23` importa
`useTalkXLaunchChecks` e `:428` consome `serverChecks`/`serverBlockers`, que travam o lançamento —
o servidor é a fonte da verdade e o cliente não decide sozinho. RPC `talkx_campaign_launch_checks`
e hook com teste já em `main`. Nada pendente neste item.
<!-- origem 3963 --> - **Estado**: PARCIAL (revisto em 10/12/2026)
<!-- origem 3963 --> - **Falta**: (revisto 10/12/2026) As duas primeiras lentes NÃO refutam (RPC está em main — PR #3441 merged=true, merged_at 2026-11-28, base.ref=main, merge_commit f5373f7c76; confirmado em produção via db_query: proc existe, prosecdef=true, anon_can_exec=false, auth_can_exec=true; hook e UI realmente ligados —…
<!-- origem 4013 --> - **Estado**: ENTREGUE (verificado no código em 13/12/2026)
