# OBS-1 — Alerta de desconexão do WhatsApp

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P2
- **Anexo**: 07 · **Seção**: 3.8 LGPD, backup, observabilidade e segurança operacional

## Descrição e origem

Alerta de desconexão do WhatsApp.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.8 LGPD, backup, observabilidade e segurança operacional).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`PARCIAL`) vinha da auditoria de 12/10/2026 e **não foi
reverificado desde então**. A entrega foi feita depois, por outra sessão, e o documento
ficou para trás.

- **Lacuna que o documento declarava**: Aviso fora do app
- **Prova de hoje**: supabase/functions/connection-health-check/index.ts:368-395 `sendAlertEmail` posta em https://api.resend.com/emails (from 'ZAPP Alertas <alertas@promobrindes.com.br>'); :412-497 `notifyEscalation` manda push + e-mail OBRIGATORIO a admin/supervisor (nivel 1 e 2) com dedupe por `notifications.dedupe_key`. Edge no manifesto: supabase/deployment-manifest.json:1830 (entrypoint :1831). Cron ao vivo: cron.job jobid=17 jobname='connection-health-check' schedule='2-57/5 * * * *' chamando net.http_post na function. Prova de producao (read-only): SELECT metadata->>'channel', count(*) FROM public.notifications WHERE type='connection_alert' => push 1260, email 1248, ultimo e-mail 2026-12-02T07:27:07Z.

Conferido com refutação adversarial: a afirmação "já está pronto" foi submetida a lentes
independentes (ligação ponta a ponta e cobertura do critério de aceite) e **nenhuma
conseguiu derrubá-la** (? voto(s), 0 refutação(ões)). Um item cujo componente
existisse sem estar ligado, ou cuja entrega cobrisse só parte do critério, teria voltado
para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: connection_health_logs 2 amostras → aviso ao admin
- **Existe hoje** (evidência da auditoria): connection-health-check/index.ts:134-136 gera alerta interno; cron existe (20261002541230_pg_cron_escalonar_jobs.sql)
- **Falta**: Aviso fora do app
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, integrações, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Instância caída à noite só vista de manhã

## Dependências

Nenhuma registrada.

## Critério de aceite

- connection_health_logs 2 amostras → aviso ao admin
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- [r4062] conseguiu derrubá-la** (é voto(s), 0 refutação(ões)). Um item cujo componente
