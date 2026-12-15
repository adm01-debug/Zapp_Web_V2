# L-12 — Pesquisa CSAT ao cliente

- **Estado**: IMPLEMENTADO (conferido em 15/12/2026)
- **Reverificado (09/12/2026)**: em `origin/main` só a captura da nota existe (`supabase/migrations/20261015210626_csat_pipeline.sql:115,185,255`: `claim_due_csat_surveys`, `fn_capture_csat_replies`, cron `csat-reply-capture-tick`) e a tela `src/components/settings/CSATAutoConfig.tsx` (`SettingsView.tsx:283`); nada agenda o convite ao encerrar a conversa nem envia a mensagem (nenhuma edge chama `claim_due_csat_surveys`).
  O ciclo ponta a ponta (enfileirar, enviar e capturar) está em PR aberta (#3761 e #3782): não conta como entregue até o merge, o deploy e a verificação em produção. `csat_auto_config.is_enabled` continua dependendo do dono. O texto abaixo é o da auditoria original e pode estar defasado em relação a este parágrafo.
- **Prioridade**: P1
- **Anexo**: 08 · **Seção**: 3.3 Satisfação (CSAT/NPS)

## Descrição e origem

Pesquisa CSAT ao cliente.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.3 Satisfação (CSAT/NPS)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: CSF 12.1–12.2 ✅ (CSATSurveyDialog), README "CSAT (pesquisa de satisfação)"
- **Existe hoje** (evidência da auditoria): Dialog removido; submitSurvey sem chamador (src/hooks/business/useCSAT.ts:87); config automática salva (src/components/settings/CSATAutoConfig.tsx:32,71) mas nenhuma Edge envia pesquisa nem lê resposta
- **Falta**: — (conferido em 15/12/2026; nada pendente — ver "Conferência de 15/12/2026")
- **Atualização 09/12/2026 (PR do ciclo CSAT)**: a migration `20261209031000_csat_enfileirar_e_despachar.sql` enfileira o convite no encerramento (trigger em `conversation_closures`, lendo `csat_auto_config`) e agenda o tick `csat-dispatch-tick`, que chama a edge `supabase/functions/csat-dispatch` (claim + envio + registro em `messages`). A captura segue em `fn_capture_csat_replies`. O funil (agendadas/enviadas/respondidas/falhas) aparece em `CSATDashboard`. **Só fecha o item depois que o dono aplicar a migration e a edge estiver implantada.**
- **Decisão de negócio em aberto (dono)**: a resposta "1"–"5" do cliente é uma mensagem de entrada e `trg_conversation_reopen_on_inbound` reabre a conversa encerrada. Não alterado aqui; decidir se a nota deve reabrir o atendimento.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Conferência de 15/12/2026

- As duas PRs citadas no card como "abertas" estão **MERGED**: #3761 e #3782.
- Substância em `origin/main`: `supabase/migrations/20261209031000_csat_enfileirar_e_despachar.sql`, `supabase/functions/csat-dispatch/index.ts` (com `index.test.ts`), `src/components/csat/CSATDashboard.tsx` (com teste).
- `npx vitest run src/components/csat/__tests__/CSATDashboard.test.tsx` → 12/12 pass (15/12/2026).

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

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL (reverificado em 09/12/2026)
<!-- origem 3942 --> - **Falta**: envio da pesquisa no encerramento + captura da nota no webhook
<!-- origem 3970 --> - **Em andamento**: PR #3879 (trata deste item; conferir o estado antes de refazer)
