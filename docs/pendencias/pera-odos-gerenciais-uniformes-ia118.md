# IA-118 — Períodos gerenciais uniformes

- **Estado**: ENTREGUE (06/12/2026) — PR #3713. Os três recortes ("hoje", "últimas 24h", "expediente") saem do mesmo contrato e o copiloto declara os três no contexto.
  - Contrato único `src/lib/managerialPeriods.ts`: "hoje" = desde 00:00 de São Paulo (`appDayStart`), "últimas 24h" = janela móvel; rótulos com horário de SP.
  - Copiloto do supervisor (`src/components/admin/SupervisorCopilot.tsx`) conta mensagens nos recortes, declara todos no contexto e o prompt manda usar "hoje" quando a pergunta diz "hoje" e "expediente" quando diz "expediente"/"horário comercial".
  - "Hoje" de `useSLAMetrics`/`useAIStats` já estava no fuso de SP (`appDayStart`) desde o DASH-008 — a divergência apontada pela auditoria não existia mais em 06/12/2026; o resíduo real era só o "expediente".
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Períodos gerenciais uniformes.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Hoje/24h/expediente coerentes
- **Existe hoje** (evidência da auditoria): Supervisor declara período; dashboard usa outros
- **Falta**: Contrato único
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Números diferentes entre copiloto e painel

## Dependências

Nenhuma registrada.

## Resíduo fechado (06/12/2026) — recorte "expediente"

**Decisão de negócio (o horário é por conexão, não global).** A régua gerencial é a **união** das janelas do
dia das conexões com `status = 'connected'`: abre na mais cedo, fecha na mais tarde. Sem nenhuma linha de
`business_hours` para o dia → dia inteiro (00:00–24:00). Todas as conexões conectadas fechadas hoje, ou
`open_time = close_time`, → **sem linha** (o recorte não é medido; não se inventa janela). Janela que vira a
noite (`close_time < open_time`) fecha no dia seguinte. O fechamento é exclusivo, como em
`is_within_business_hours`.

| Peça | Onde | O que faz |
|---|---|---|
| `20261208130000_ia118_expediente_gerencial.sql` | `supabase/migrations/` | RPC `managerial_shift_window()` → `opens_at`, `closes_at`, `is_open_now` (fuso `America/Sao_Paulo`, guarda `secd_caller_ok`, ACL `authenticated` + `service_role`) |
| `ia118-expediente-gerencial.test.mjs` | `scripts/db-audit/` | 7 casos em Postgres descartável: união 08:00–20:00, virada de noite, sem configuração, todas fechadas, conexão desconectada ignorada, ACL |
| `managerialPeriods.ts` | `src/lib/` | Tipo ganhou `expediente`; `ShiftWindow`, `parseShiftWindow` (exige exatamente 1 linha) e `resolveShiftPeriod` (`until` = menor entre agora e o fechamento; rótulo "em andamento"/"já encerrado") |
| `SupervisorCopilot.tsx` | `src/components/admin/` | Chama a RPC no `Promise.all`, conta as mensagens entre abertura e agora e declara o recorte em 3 estados (lido / janela existe mas não lida / nenhuma conexão aberta hoje) |
| `types.ts` | `src/integrations/supabase/` | Namespace `managerial_shift_window` tipado |

`resolveManagerialPeriod('expediente')` **lança**: sem a janela do banco não se chuta horário — quem precisa do
recorte usa `resolveShiftPeriod`.

**Verificado:** `node --test scripts/db-audit/ia118-expediente-gerencial.test.mjs` 7/7; `managerialPeriods.test.ts` 9/9; `SupervisorCopilot.test.tsx` 9/9 (3 novos do expediente); suíte `src/components/admin src/lib` 203 arquivos / 2176 testes verdes; `npx tsc --noEmit` limpo.

## Critério de aceite

- Hoje/24h/expediente coerentes
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).