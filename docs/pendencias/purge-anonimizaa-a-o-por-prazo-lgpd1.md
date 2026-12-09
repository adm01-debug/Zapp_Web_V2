# LGPD-1 — Purge/anonimização por prazo

- **Estado**: DESLIGADO por decisão do dono em 06/12/2026 — o histórico de mensagens, contatos e notas fica guardado para sempre; migration `20261204190000_lgpd1_desliga_expurgo_730.sql` (a função `lgpd_purge_por_prazo` segue no banco, só `service_role`, sem cron; prazos `retention_days_*` = 36500). Religar exige nova decisão do dono. Status visível, somente leitura, em Admin > Tarefas agendadas (`RetencaoLgpdCard`).
- **Estado original**: JÁ PRONTO (28/11/2026) — migration `20261128190000_lgpd1_expurgo_por_prazo.sql`
- **Prioridade**: P0
- **Anexo**: 07 · **Seção**: 3.8 LGPD, backup, observabilidade e segurança operacional

## Descrição e origem

Purge/anonimização por prazo.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.8 LGPD, backup, observabilidade e segurança operacional).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: lgpd-purge semanal; contatos/mensagens 2 anos, logs 90 dias
- **Existe hoje** (evidência da auditoria): catálogo: só purge_talkx_expired_data e ai_rate_limit_purge; 0 funções de anonimização; 0 anonymized_at; nenhum cron de expurgo geral
- **Falta**: Implementar jobs
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Dados pessoais guardados sem prazo — risco legal (LGPD art. 15/16)

## Dependências

decisão de prazos/DPO

## Critério de aceite

- lgpd-purge semanal; contatos/mensagens 2 anos, logs 90 dias
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Implementação (28/11/2026)

`supabase/migrations/20261128190000_lgpd1_expurgo_por_prazo.sql`:

- Colunas `contacts.anonymized_at` e `messages.anonymized_at` + índices parciais da fila de expurgo.
- `public.lgpd_purge_por_prazo(p_limit)`: anonimiza contato vencido (sem mensagem dentro do prazo), esvazia texto/mídia de mensagem vencida, apaga nota livre de contato anonimizado, limpa mídia antiga de contato anonimizado. Lotes com `FOR UPDATE SKIP LOCKED`; só `service_role`.
- Prazos configuráveis em `talkx_settings`: `retention_days_contacts` e `retention_days_messages` (padrão 730 dias = 2 anos).
- Cron diário (`lgpd-purge-mensagens` 04:17, `lgpd-anonimiza-contatos` 04:27, `lgpd-purge-logs-90d` 04:37 UTC).
- Logs de 90 dias já tinham job próprio: `login_attempts` (90d), `voice_command_logs`, `talkx_delivery_log`.

**Verificado**: migration aplicada num PostgreSQL 16 efêmero com o esquema reduzido ao que ela toca — contato idoso sem mensagem anonimizado, contato idoso com mensagem recente intacto, mensagem de 800 dias esvaziada, mensagem de 400 dias intacta, nota apagada, 3 jobs criados, e a função recusa execução sem `service_role`. **NÃO VERIFICADO** em produção: exige deploy da migration (Regra 8).