# F17 — Ritmo e teto por conexão

- **Estado**: ✅ JÁ PRONTO (28/11/2026)
- **Prioridade**: P0
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

- **Evidência (28/11/2026)**: o "falta" da auditoria (contar `multiplix_delivery_items`) foi fechado — `20261009031223_talkx_multiplix_consumo_compartilhado.sql:58,72` e `20261006211601_mx04_cota_conexao_itens_e_legado.sql:122,233,261` contam `sent_at` dos itens e o legado sem dupla contagem.

## Descrição e origem

Ritmo e teto por conexão.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: Cota diária compartilhada
- **Existe hoje** (evidência da auditoria): multiplix_connection_daily_usage (20260929610000…sql:36) e talkx_connection_send_budget (20261002551230…sql:175,189) leem multiplix_recipients.sent_at
- **Falta**: nada — a cota já conta `multiplix_delivery_items`
- **Verificação byte-a-byte**: conferido em 13/12/2026 contra a `main`. `20261009031223_talkx_multiplix_consumo_compartilhado.sql` soma, além de `multiplix_recipients.sent_at`, um `count(*)` sobre `multiplix_delivery_items` por `dispatch.whatsapp_connection_id` com `item.sent_at IS NOT NULL` (:55-60) e exclui o destinatário que já tem item enviado via `NOT EXISTS` (:70-74) — logo o mesmo destinatário não é contado duas vezes. `20261006211601_mx04_cota_conexao_itens_e_legado.sql` faz a mesma contagem em três `UNION ALL` de itens (:122, :233, :261), mantendo o legado no mesmo teto. Nada a implementar neste item.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Teto do número pode estourar → bloqueio do chip

## Dependências

Nenhuma registrada.

## Critério de aceite

- Cota diária compartilhada
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Falta**: Contar multiplix_delivery_items  <!-- main -->
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).  <!-- main -->

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Falta**: Contar multiplix_delivery_items
<!-- origem 3942 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3970 --> - **Em andamento**: PR #3959 (trata deste item; conferir o estado antes de refazer)
