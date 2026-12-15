# X059 — Campanha recorrente

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)

## Descrição e origem

Campanha recorrente.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`NÃO IMPLEMENTADO`) vinha da auditoria de 12/10/2026 e **não foi
reverificado desde então**. A entrega foi feita depois, por outra sessão, e o documento
ficou para trás.

- **Lacuna que o documento declarava**: Migration + tick
- **Prova de hoje**: Banco: talkx_campaigns tem recurrence_frequency, recurrence_weekdays, recurrence_end_at, recurrence_series_id, recurrence_next_campaign_id, recurrence_closed_at, recurrence_closed_reason (information_schema.columns); função public.schedule_next_talkx_recurrence(p_campaign_id uuid) viva (pg_proc). Tick: supabase/functions/talkx-scheduler/index.ts:296-330 (bloco '2c. Recorrência' busca completed com recurrence_frequency não nula e sem sucessora e chama a RPC), função no supabase/deployment-manifest.json:2865; cron.job id 11 'talkx-scheduler-1min', schedule '* * * * *', active=true. UI: src/components/talkx/TalkXCampaignScheduled.tsx:377-388 grava a recorrência. Migration supabase/migrations/20261006232024_talkx_campaign_recurrence.sql.

Conferido com refutação adversarial: a afirmação "já está pronto" foi submetida a lentes
independentes (ligação ponta a ponta e cobertura do critério de aceite) e **nenhuma
conseguiu derrubá-la** (? voto(s), 0 refutação(ões)). Um item cujo componente
existisse sem estar ligado, ou cuja entrega cobrisse só parte do critério, teria voltado
para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Próxima ocorrência no tick
- **Existe hoje** (evidência da auditoria): Nada (parent_campaign_id/occurrence_index = 0)
- **Falta**: Migration + tick
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sem repetição automática

## Dependências

X012

## Critério de aceite

- Próxima ocorrência no tick
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- [r4062] conseguiu derrubá-la** (é voto(s), 0 refutação(ões)). Um item cujo componente
