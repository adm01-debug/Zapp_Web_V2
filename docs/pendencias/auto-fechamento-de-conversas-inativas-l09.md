# L-09 — Auto-fechamento de conversas inativas

- **Estado**: ENTREGUE — IMPLEMENTADO (PR aberta ao dono — DDL/migration, regra 8)
- **Prioridade**: P1
- **Anexo**: 08 · **Seção**: 3.2 Automação, chatbot e atendimento automático

## Descrição e origem

Auto-fechamento de conversas inativas.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.2 Automação, chatbot e atendimento automático).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: CSF 19.5–19.7 ✅
- **Existe hoje** (evidência da auditoria): Config (src/hooks/inbox/useAutoCloseConversations.ts, AutoCloseSettings.tsx) e Edge com modo cron (supabase/functions/auto-close-conversations/index.ts:134); nenhum cron.schedule nas migrations chama a Edge (lista de jobs versionados não inclui auto-close)
- **Falta**: agendamento versionado
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Fila acumula conversas mortas; SLA/indicadores distorcidos

## Dependências

pode haver cron fora do repo (PLANO_BANCO_UNICO cita "8 cron jobs" incl. auto-close) — não verificável

## Critério de aceite

- CSF 19.5–19.7 ✅
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Veredicto (05/12/2026) — lacuna fechada

**Causa medida.** A Edge `supabase/functions/auto-close-conversations/index.ts` já estava
completa e endurecida (R2-API-022): autoriza por `x-cron-secret` em tempo constante ou JWT de
admin/supervisor, e falha fechado sem `CRON_SECRET`. A configuração `auto_close_config` é
editável em Configurações > Automação (`AutoCloseSettings.tsx` +
`useAutoCloseConversations.ts`). **Faltava exatamente o agendamento**: nenhuma migration tinha
`cron.schedule` chamando a Edge, e `auto-close-conversations` não estava na lista de jobs
versionados. Resultado: a configuração era salva e nunca aplicada.

**Entregue.** `supabase/migrations/20261205130000_l09_cron_auto_close_inativas.sql`:
- cria o segredo de máquina `auto_close_cron_secret` no Vault (valor aleatório de 32 bytes em
  hex, nunca hardcodado), apenas se ausente;
- agenda `auto-close-conversations-diario` em `10 9 * * *` (06:10 BRT, fora do pico),
  lendo o segredo do Vault em runtime;
- **não agenda** se o segredo ou o pg_cron não existirem — evita criar job fadado a 401.

**Verificado** (Postgres 16 descartável, `l09pg`, com `cron`/`vault`/`net` simulados):
- sem Vault e sem pg_cron → migration aplica e não cria nada (`NOTICE`, sem erro);
- com Vault + pg_cron → 1 job com o cronograma correto, apontando para a Edge e lendo
  `auto_close_cron_secret`; segredo criado com 64 caracteres;
- **idempotência**: 2ª execução mantém `jobs=1` e `secrets=1`.

**Ação do dono (uma vez).** O valor de `auto_close_cron_secret` precisa ser igual ao
`CRON_SECRET` da Edge. Consulta e ajuste descritos no cabeçalho da migration. Até igualar, o job
roda e leva 401 — visível em `cron.job_run_details`.

**NÃO VERIFICADO.** A migration ainda não foi aplicada em produção (regra 8).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (PR aberta ao dono — DDL/migration, regra 8)
