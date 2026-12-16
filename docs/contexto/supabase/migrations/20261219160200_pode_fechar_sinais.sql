create table if not exists public.pode_fechar_sinais (
  id            uuid primary key default gen_random_uuid(),
  external_id   text not null unique,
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
)

create index if not exists pode_fechar_sinais_pendentes_idx
  on public.pode_fechar_sinais (criado_em desc)
  where status <> 'publicado'

create or replace view public.pode_fechar_sinais_pendentes as
select id, external_id, mensagem_id, conversa_id, telefone, gatilho, status,
       motivo, evento_id, recebido_em, criado_em
  from public.pode_fechar_sinais
 where status <> 'publicado'
 order by criado_em desc

alter table public.pode_fechar_sinais enable row level security

revoke all on public.pode_fechar_sinais from anon, authenticated

grant all on public.pode_fechar_sinais to service_role

revoke all on public.pode_fechar_sinais_pendentes from anon, authenticated

grant select on public.pode_fechar_sinais_pendentes to service_role
