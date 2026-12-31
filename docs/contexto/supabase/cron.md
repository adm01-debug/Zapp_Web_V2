# Cron (pg_cron)

> **Leitura restrita — esta lista NÃO é a verdade.** `cron.job` tem RLS com
> `(username = CURRENT_USER)` e o usuário desta coleta não é dono dos jobs, então o
> banco devolveu zero linhas sem erro. `pg_read_all_data` não contorna RLS. Pode haver
> dezenas de jobs ativos. Para listar de verdade, colete como `postgres` (ou com
> `BYPASSRLS`), ou consulte `cron.job` pelo MCP oficial.
