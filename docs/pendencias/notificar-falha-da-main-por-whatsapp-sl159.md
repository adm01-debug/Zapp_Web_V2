# SL-159 — Notificar falha da main por WhatsApp
- **Estado**: ⚠️ PARCIAL (conferido em 15/12/2026) — a metade "avisar" existe; falta a perna WhatsApp
- **Prioridade**: P1
- **Anexo**: 07 · **Seção**: 3.6 Pendências do Dono (08/10) — itens da área
## Descrição e origem
Notificar falha da main por WhatsApp.
> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.6 Pendências do Dono (08/10) — itens da área).
## Estado real conferido
- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: N8N + Evolution
- **Existe hoje** (evidência da auditoria): nada
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Camadas afetadas
integrações
## Regras de negócio aplicáveis
Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
## Raio de impacto
—
## Dependências
dono
## Critério de aceite
- N8N + Evolution
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Estado real conferido (15/12/2026)
- **Existe hoje**: `.github/workflows/notifica-falha-main.yml` — dispara em `workflow_run` `completed` de 8 workflows na `main` e, quando o resultado é `failure`, **abre ou atualiza uma issue** com a etiqueta `falha-main` (título `[falha-main] <workflow> falhou na main`, corpo com commit, run e horário). Ou seja: o alerta já chega — mas no GitHub, não no WhatsApp.
- **Falta**: a perna WhatsApp. Ela depende da porta única de envio (`external-send-message`, PR #4017) estar em produção com `EXTERNAL_SEND_SECRET` publicado — hoje não está. O card dizia "N8N + Evolution"; com o Zapp no ar, o caminho certo é o Zapp, não um workflow N8N paralelo.
- **O que não fazer**: criar outro canal de aviso (Slack, e-mail, grupo via Evolution direto) — duplicaria o dono da comunicação interna, que é o Zapp.
- **Bloqueio**: dono — autorizar a #4017 e publicar o segredo. Depois disso a perna WhatsApp é uma chamada HTTP no fim do `notifica-falha-main.yml`.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: NÃO IMPLEMENTADO
<!-- origem 3870 --> - **Estado**: BLOQUEADO (12/12/2026 — infra/segredo, regra 8)
<!-- origem 3870 --> ## Reverificação 12/12/2026
<!-- origem 3870 --> Existe `.github/workflows/notifica-falha-main.yml`, mas ele **só abre/comenta issue** com o label `falha-main`; não há passo de WhatsApp.
<!-- origem 3870 --> Não há nenhum secret de WhatsApp/N8N/Evolution nos workflows (os secrets em uso são `SUPABASE_ACCESS_TOKEN`, `DESTINO_URL`, `CRON_SECRET`, `SETTINGS_GUARD_TOKEN`, `VERCEL_READONLY_TOKEN`, `TYPES_SYNC_PR_TOKEN`, `SUPABASE_DB_URL`, `PREVIEW_EGRESS_*`, `EXTERNAL_SUPABASE_*`).
<!-- origem 3870 --> **Falta**: webhook de WhatsApp (N8N/Evolution) e o secret correspondente. Mexer em workflow + segredo é regra 8 — PR aberta e dono chamado, sem merge automático.
<main perdedor> - **Estado**: BLOQUEADO (12/12/2026 — infra/segredo, regra 8)
<main perdedor> ## Reverificação 12/12/2026
<main perdedor> Existe `.github/workflows/notifica-falha-main.yml`, mas ele **só abre/comenta issue** com o label `falha-main`; não há passo de WhatsApp.
<main perdedor> Não há nenhum secret de WhatsApp/N8N/Evolution nos workflows (os secrets em uso são `SUPABASE_ACCESS_TOKEN`, `DESTINO_URL`, `CRON_SECRET`, `SETTINGS_GUARD_TOKEN`, `VERCEL_READONLY_TOKEN`, `TYPES_SYNC_PR_TOKEN`, `SUPABASE_DB_URL`, `PREVIEW_EGRESS_*`, `EXTERNAL_SUPABASE_*`).
<main perdedor> **Falta**: webhook de WhatsApp (N8N/Evolution) e o secret correspondente. Mexer em workflow + segredo é regra 8 — PR aberta e dono chamado, sem merge automático.
- **Estado**: PARCIAL (reverificado em 15/12/2026)
- **Falta**: — (canais de aviso em `main`; parte WhatsApp pendente — ver "Conferência de 15/12/2026")
## Conferência de 15/12/2026
- **Estado**: `PARCIAL` — a notificação de falha da `main` **existe**, mas pelo mecanismo que o
  repositório escolheu (issue no GitHub), não por WhatsApp via N8N + Evolution como o card
  planejava.
- `.github/workflows/notifica-falha-main.yml` — `on: workflow_run` com `branches: [main]`,
  `types: [completed]` para 8 workflows críticos (CI/CD Pipeline, Deploy Edge Functions,
  DB Migrate, DB Live Guard, types-sync, E2E logado, DB Guard offline, Front release targets);
  job `🔔 Notificar falha` só roda `if: conclusion == 'failure'` e, via `actions/github-script`,
  abre ou atualiza **issue** com label `falha-main` (`permissions: issues: write`).
- Prova de execução real: o run "Notifica falha na main" aparece no histórico do repo em
  15/12/2026 00:54Z com conclusão `skipped` (a `main` não estava falhando naquele momento) —
  o gatilho está montado e disparando.
- **O que continua faltando**: envio por WhatsApp (Evolution) ou para o N8N. Não foi feito
  aqui porque é `.github/workflows/**` + segredo novo → **regra 8** (exige `APROVADO` do dono).
<!-- origem 3963 --> - **Estado**: NÃO IMPLEMENTADO
<!-- origem 3963 --> - **Falta**: —
<!-- origem 4013 --> - **Estado**: BLOQUEADO (12/12/2026 — infra/segredo, regra 8)
<!-- origem 4013 --> ## Reverificação 12/12/2026
<!-- origem 4013 --> Existe `.github/workflows/notifica-falha-main.yml`, mas ele **só abre/comenta issue** com o label `falha-main`; não há passo de WhatsApp.
<!-- origem 4013 --> Não há nenhum secret de WhatsApp/N8N/Evolution nos workflows (os secrets em uso são `SUPABASE_ACCESS_TOKEN`, `DESTINO_URL`, `CRON_SECRET`, `SETTINGS_GUARD_TOKEN`, `VERCEL_READONLY_TOKEN`, `TYPES_SYNC_PR_TOKEN`, `SUPABASE_DB_URL`, `PREVIEW_EGRESS_*`, `EXTERNAL_SUPABASE_*`).
<!-- origem 4013 --> **Falta**: webhook de WhatsApp (N8N/Evolution) e o secret correspondente. Mexer em workflow + segredo é regra 8 — PR aberta e dono chamado, sem merge automático.
<!-- origem main --> - **Estado**: ⚠️ PARCIAL (conferido em 15/12/2026) — a metade "avisar" existe; falta a perna WhatsApp
<!-- origem main --> ## Estado real conferido (15/12/2026)
<!-- origem main --> - **Existe hoje**: `.github/workflows/notifica-falha-main.yml` — dispara em `workflow_run` `completed` de 8 workflows na `main` e, quando o resultado é `failure`, **abre ou atualiza uma issue** com a etiqueta `falha-main` (título `[falha-main] <workflow> falhou na main`, corpo com commit, run e horário). Ou seja: o alerta já chega — mas no GitHub, não no WhatsApp.
<!-- origem main --> - **Falta**: a perna WhatsApp. Ela depende da porta única de envio (`external-send-message`, PR #4017) estar em produção com `EXTERNAL_SEND_SECRET` publicado — hoje não está. O card dizia "N8N + Evolution"; com o Zapp no ar, o caminho certo é o Zapp, não um workflow N8N paralelo.
<!-- origem main --> - **O que não fazer**: criar outro canal de aviso (Slack, e-mail, grupo via Evolution direto) — duplicaria o dono da comunicação interna, que é o Zapp.
<!-- origem main --> - **Bloqueio**: dono — autorizar a #4017 e publicar o segredo. Depois disso a perna WhatsApp é uma chamada HTTP no fim do `notifica-falha-main.yml`.
