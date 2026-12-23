# L-12 — Pesquisa CSAT ao cliente
- **Estado**: IMPLEMENTADO (reverificado em produção em 12/12/2026) — só o liga/desliga é decisão do dono
- **Reverificado (12/12/2026)**: o ciclo ponta a ponta entrou no `main` — #3761 (`feat(csat): pesquisa de satisfação ponta a ponta (enfileirar, enviar e funil)`, mergeada em 2026-12-10T22:22:27Z) e #3782 (`fix(csat): nota 1 a 5 do cliente não reabre a conversa encerrada`, mergeada em 2026-12-10T10:06:13Z).
  Conferido no banco de **produção** (`tnnnlkbymytvtqngbbqh`, consultas de leitura em 12/12/2026): `cron.job` tem `csat-dispatch-tick` (`* * * * *`, `active = true`) e `csat-reply-capture-tick` (`*/2 * * * *`, `active = true`); as funções `claim_due_csat_surveys`, `fn_capture_csat_replies`, `fn_enqueue_csat_on_closure`, `trigger_csat_dispatch` e `get_csat_dispatch_cron_secret` existem; o trigger `trg_enqueue_csat_on_closure` está ligado (`tgenabled = 'O'`) em `conversation_closures`.
  O que falta **não é código**: `csat_auto_config` está vazia e o trigger devolve `NEW` sem enfileirar quando não há linha habilitada (`fn_enqueue_csat_on_closure`, `IF NOT FOUND OR COALESCE(v_cfg.is_enabled, false) IS NOT TRUE`). Por isso `csat_surveys` está com 0 linhas: o funil está armado e desligado. Basta uma linha com `is_enabled = true`, `delay_minutes`, `message_template` e `whatsapp_connection_id` — decisão de custo/operação do dono (cada encerramento passa a disparar uma mensagem).
- **Prioridade**: P1
- **Anexo**: 08 · **Seção**: 3.3 Satisfação (CSAT/NPS)
## Descrição e origem
Pesquisa CSAT ao cliente.
> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.3 Satisfação (CSAT/NPS)).
## Estado real conferido
- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: CSF 12.1–12.2 ✅ (CSATSurveyDialog), README "CSAT (pesquisa de satisfação)"
- **Existe hoje** (evidência da auditoria): Dialog removido; submitSurvey sem chamador (src/hooks/business/useCSAT.ts:87); config automática salva (src/components/settings/CSATAutoConfig.tsx:32,71) mas nenhuma Edge envia pesquisa nem lê resposta
- **Falta**: envio da pesquisa no encerramento + captura da nota no webhook
- **Atualização 09/12/2026 (PR do ciclo CSAT)**: a migration `20261209031000_csat_enfileirar_e_despachar.sql` enfileira o convite no encerramento (trigger em `conversation_closures`, lendo `csat_auto_config`) e agenda o tick `csat-dispatch-tick`, que chama a edge `supabase/functions/csat-dispatch` (claim + envio + registro em `messages`). A captura segue em `fn_capture_csat_replies`. O funil (agendadas/enviadas/respondidas/falhas) aparece em `CSATDashboard`. **Só fecha o item depois que o dono aplicar a migration e a edge estiver implantada.**
- **Decisão de negócio em aberto (dono)**: a resposta "1"–"5" do cliente é uma mensagem de entrada e `trg_conversation_reopen_on_inbound` reabre a conversa encerrada. Não alterado aqui; decidir se a nota deve reabrir o atendimento.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Camadas afetadas
functions, UI
## Regras de negócio aplicáveis
Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
## Raio de impacto
Dashboards CSAT vazios; KPI do POP "CSAT > 90%" impossível de medir
## Dependências
Nenhuma registrada.
## Critério de aceite
- CSF 12.1–12.2 ✅ (CSATSurveyDialog), README "CSAT (pesquisa de satisfação)"
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
<!-- origem 3942 --> - **Estado**: PARCIAL (reverificado em 09/12/2026)
<!-- origem 3942 --> - **Falta**: envio da pesquisa no encerramento + captura da nota no webhook
## Aplicado em produção (12/12/2026)
As duas migrations do ciclo estavam mergeadas na `main` mas **nunca aplicadas** no projeto oficial
(`tnnnlkbymytvtqngbbqh`) — a produção parava em `20261209160000`. Aplicadas via MCP e registradas em
`supabase_migrations.schema_migrations`:
- `20261209031000_csat_enfileirar_e_despachar.sql` — trigger `trg_enqueue_csat_on_closure`, RPCs
  `get_csat_dispatch_cron_secret` / `fn_enqueue_csat_on_closure` / `trigger_csat_dispatch`, cron
  `csat-dispatch-tick` (1 min) e `csat-reply-capture-tick` (2 min).
- `20261209170000_csat_nota_nao_reabre_conversa.sql` — a nota "1".."5" do CSAT não reabre a conversa.
Verificado depois do apply: os 3 runs mais recentes do `csat-dispatch-tick` terminaram `succeeded`, e
o tick **não chama a edge** enquanto `csat_auto_config` está vazio (nenhum disparo acidental). A edge
`csat-dispatch` está publicada (HTTP 401 sem header de auth, não 404). `csat_auto_config` = 0 linhas,
`csat_surveys` = 0 linhas.
Falta só **ligar** a configuração (qualquer linha em `csat_auto_config` passa a enviar mensagem real ao
cliente) e um ensaio com um contato de teste — decisão de negócio, não de código.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL (reverificado em 09/12/2026)
<!-- origem 3844 --> - **Reverificado (09/12/2026)**: em `origin/main` só a captura da nota existe (`supabase/migrations/20261015210626_csat_pipeline.sql:115,185,255`: `claim_due_csat_surveys`, `fn_capture_csat_replies`, cron `csat-reply-capture-tick`) e a tela `src/components/settings/CSATAutoConfig.tsx` (`SettingsView.tsx:283`); nada agenda o convite ao encerrar a conversa nem envia a mensagem (nenhuma edge chama `claim_due_csat_surveys`).
<!-- origem 3844 -->   O ciclo ponta a ponta (enfileirar, enviar e capturar) está em PR aberta (#3761 e #3782): não conta como entregue até o merge, o deploy e a verificação em produção. `csat_auto_config.is_enabled` continua dependendo do dono. O texto abaixo é o da auditoria original e pode estar defasado em relação a este parágrafo.
<!-- origem 3970 --> - **Em andamento**: PR #3879 (trata deste item; conferir o estado antes de refazer)
<!-- origem main --> - **Estado**: IMPLEMENTADO (conferido em 15/12/2026)
<!-- origem main --> - **Falta**: — (conferido em 15/12/2026; nada pendente — ver "Conferência de 15/12/2026")
<!-- origem main --> ## Conferência de 15/12/2026
<!-- origem main --> - As duas PRs citadas no card como "abertas" estão **MERGED**: #3761 e #3782.
<!-- origem main --> - Substância em `origin/main`: `supabase/migrations/20261209031000_csat_enfileirar_e_despachar.sql`, `supabase/functions/csat-dispatch/index.ts` (com `index.test.ts`), `src/components/csat/CSATDashboard.tsx` (com teste).
<!-- origem main --> - `npx vitest run src/components/csat/__tests__/CSATDashboard.test.tsx` → 12/12 pass (15/12/2026).
<!-- origem 3963 --> - **Estado**: PARCIAL (reverificado em 09/12/2026)
<!-- origem 3963 --> - **Reverificado (09/12/2026)**: em `origin/main` só a captura da nota existe (`supabase/migrations/20261015210626_csat_pipeline.sql:115,185,255`: `claim_due_csat_surveys`, `fn_capture_csat_replies`, cron `csat-reply-capture-tick`) e a tela `src/components/settings/CSATAutoConfig.tsx` (`SettingsView.tsx:283`); nada agenda o convite ao encerrar a conversa nem envia a mensagem (nenhuma edge chama `claim_due_csat_surveys`).
<!-- origem 3963 -->   O ciclo ponta a ponta (enfileirar, enviar e capturar) está em PR aberta (#3761 e #3782): não conta como entregue até o merge, o deploy e a verificação em produção. `csat_auto_config.is_enabled` continua dependendo do dono. O texto abaixo é o da auditoria original e pode estar defasado em relação a este parágrafo.
<!-- origem 4037 --> - **Estado**: IMPLEMENTADO (conferido em 15/12/2026)
<!-- origem 4037 --> - **Falta**: — (conferido em 15/12/2026; nada pendente — ver "Conferência de 15/12/2026")
<!-- origem 4037 --> ## Conferência de 15/12/2026
<!-- origem 4037 --> - As duas PRs citadas no card como "abertas" estão **MERGED**: #3761 e #3782.
<!-- origem 4037 --> - Substância em `origin/main`: `supabase/migrations/20261209031000_csat_enfileirar_e_despachar.sql`, `supabase/functions/csat-dispatch/index.ts` (com `index.test.ts`), `src/components/csat/CSATDashboard.tsx` (com teste).
<!-- origem 4037 --> - `npx vitest run src/components/csat/__tests__/CSATDashboard.test.tsx` → 12/12 pass (15/12/2026).
