-- 20261219160200_pode_fechar_sinais (renumerada de 20261215021200 em 16/12/2026: versao maior que as ja aplicadas)
--
-- Trilha do sinal "pode fechar" detectado na entrada do WhatsApp.
--
-- Para que serve: o evento publicado no kit ja carrega o fato, mas a DETECCAO e a
-- PUBLICACAO podem falhar sem que ninguem veja. O coordenador reprovou o desenho
-- anterior justamente por isso ("fail-open em deteccao que dispara acao comercial
-- precisa virar tarefa visivel, nao silencio"). Cada deteccao grava uma linha com
-- o desfecho: `publicado` (evento na outbox), `sem_destino` (kit guardou em
-- evento_publicacao_falha) ou `falhou` (RPC recusou/estourou). A view
-- `pode_fechar_sinais_pendentes` lista o que nao saiu — e o que o dono/operacao
-- precisa olhar. Serve tambem para medir taxa de falso positivo ao longo do tempo.
--
-- Classe: ADITIVA. Tabela + indice + view. Reaplicavel (IF NOT EXISTS /
-- CREATE OR REPLACE). So service_role le e escreve; o app nao acessa.
-- Rollback: drop view public.pode_fechar_sinais_pendentes; drop table public.pode_fechar_sinais;
-- =============================================================================

create table if not exists public.pode_fechar_sinais (
  id            uuid primary key default gen_random_uuid(),
  external_id   text not null unique,
  -- ids internos do Zapp: casam a trilha com o evento (ids.zapp_mensagem_id /
  -- ids.zapp_conversa_id) sem depender do wamid, que a Meta reentrega.
  mensagem_id   uuid,
  conversa_id   uuid,
  telefone      text not null,
  connection_id text,
  gatilho       text not null,
  texto         text not null,
  status        text not null check (status in ('publicado', 'sem_destino', 'falhou')),
  evento_id     uuid,
  motivo        text,
  recebido_em   timestamptz,
  criado_em     timestamptz not null default now()
);

create index if not exists pode_fechar_sinais_pendentes_idx
  on public.pode_fechar_sinais (criado_em desc)
  where status <> 'publicado';

create or replace view public.pode_fechar_sinais_pendentes as
select id, external_id, mensagem_id, conversa_id, telefone, gatilho, status,
       motivo, evento_id, recebido_em, criado_em
  from public.pode_fechar_sinais
 where status <> 'publicado'
 order by criado_em desc;

alter table public.pode_fechar_sinais enable row level security;
revoke all on public.pode_fechar_sinais from anon, authenticated;
grant all on public.pode_fechar_sinais to service_role;
revoke all on public.pode_fechar_sinais_pendentes from anon, authenticated;
grant select on public.pode_fechar_sinais_pendentes to service_role;