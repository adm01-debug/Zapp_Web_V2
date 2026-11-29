-- Prova do VERMELHO: sem o objeto criado pela migration, a suite falha.
-- Roda em transacao e desfaz (o DROP nao fica no banco).
\set ON_ERROR_STOP on
begin;
drop function if exists public.admin_inbox_silence();
select count(*) from public.admin_inbox_silence();
rollback;
