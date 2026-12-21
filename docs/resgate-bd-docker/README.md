# Resgate de trabalho de agentes encontrado em bancos Docker orfaos

Estes arquivos **nao sao migrations** e **nao devem ser aplicados automaticamente**.
Cada `.sql` traz a definicao (DDL) de objetos que existiam em bancos de teste criados por agentes
(volumes Docker orfaos) e que **nao apareciam em nenhuma migration** deste repositorio nem de outro.

Foram preservados aqui para nao se perder nada antes da limpeza desses volumes. Muitos itens sao
sondas descartaveis (`dbg*`, `trg1`, `nova3`...). Outros podem ser trabalho real; revisar e, se for o
caso, transformar em migration propria.

Backup completo (esquema + dados logicos de todos os bancos auditados): `D:\Backups\docker-db-dumps-20261221`.

| Arquivo (hash do esquema) | Bancos que o continham | Objetos |
|---|---|---|
| `01d1681befc3.sql` | 2 | TABLE:eventos_capturados |
| `09171f1717d6.sql` | 2 | TABLE:talkx_admin_users |
| `095fc2a1cb77.sql` | 6 | FUNCTION:__applier_exec_sql |
| `0c7934365ab9.sql` | 4 | FUNCTION:reject_event, TRIGGER:reject_event |
| `18cfc1ff19c1.sql` | 3 | TABLE:agent_visibility |
| `34cb7e740c73.sql` | 1 | FUNCTION:dbg |
| `4c8af10c06bf.sql` | 1 | TABLE:sla_settings |
| `6eb50d0516e7.sql` | 1 | TRIGGER:trg_deals_sync_closed_at, FUNCTION:sync_deal_closed_at |
| `77ab2feb0999.sql` | 3 | FUNCTION:_med_claim, FUNCTION:_med_leitura |
| `78a6dc2cc3ea.sql` | 1 | FUNCTION:dbg2 |
| `7b75522453a1.sql` | 3 | FUNCTION:talkx_bridge_contact_ids, FUNCTION:talkx_bridge_company_ids |
| `7dae6116786d.sql` | 1 | TYPE:contact_status |
| `9392ef9cd4f0.sql` | 3 | TRIGGER:trg_enforce_campaign_mutability |
| `9e2db1b2d49d.sql` | 1 | TRIGGER:trg_zapp_publicar_cliente_respondeu |
| `d7515443b5af.sql` | 2 | FUNCTION:pg_temp_falha_9b |
| `f23dfd4c3052.sql` | 9 | FUNCTION:yday_noon |
