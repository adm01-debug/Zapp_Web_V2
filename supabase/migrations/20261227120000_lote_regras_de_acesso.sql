-- LOTE DE BANCO 3: regras de acesso.
--
-- Um arquivo so, dividido em partes marcadas (">>> PARTE X" / "<<< PARTE X"): cada parte vem de
-- uma PR. Junto porque o caminho oficial de aplicacao (.github/workflows/db-migrate.yml) aceita uma
-- versao pendente por vez. Teste de cada parte: scripts/db-audit/parte-da-migration.sh.
--
-- Nao apaga linha de nenhuma tabela. Reaplicavel (ensaiado duas vezes sobre a estrutura real).
-- Rollback: a volta completa e ensaiada fica com o coordenador (estado anterior das funcoes,
-- politicas, permissoes e gatilhos tocados).
SET LOCAL lock_timeout = '5s';
