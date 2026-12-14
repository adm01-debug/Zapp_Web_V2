# F17 — Ritmo e teto por conexão

- **Estado**: JÁ PRONTO (28/11/2026) — cota conta `multiplix_delivery_items` sem dupla contagem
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
- **Falta**: nada
- **Verificação byte-a-byte**: conferido em 13/12/2026 — `20261009031223_talkx_multiplix_consumo_compartilhado.sql:58,72` e `20261006211601_mx04_cota_conexao_itens_e_legado.sql:122,233,261` contam `sent_at` dos itens e o legado sem dupla contagem (registro da entrega de 28/11/2026 no próprio card).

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
