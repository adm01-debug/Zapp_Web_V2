-- =============================================================================
-- promo-tarefas — migration-MODELO (RB-003 · DD-88 · anexo de tarefas §2.2–2.3)
--
-- Cada sistema copia este arquivo para `supabase/migrations/<versão sem colisão>_promo_tarefas.sql`
-- na PR de adoção (a versão segue a regra de cada repositório). Não é aplicado
-- daqui: este repositório não tem banco.
--
-- Tabelas (16 do módulo): tarefas, tarefa_quadros, tarefa_colunas,
-- tarefa_checklist, tarefa_comentarios, tarefa_anexos, tarefa_eventos,
-- regras_tarefa, tarefa_inbox, tarefa_feriados, tarefa_motivos_cancelamento,
-- tarefa_times_dp, tarefa_config, tarefa_rodizio_posicao, tarefa_carteira,
-- tarefa_papeis_vagos. GRANT + RLS + policy na mesma migration.
-- Depende de `sql/promo_acessos_modelo.sql` (dono de acesso_usuario/acesso_papeis)
-- e de `sql/promo_eventos_modelo.sql` (outbox, evento_destinos). Ordem:
-- acessos -> eventos -> tarefas -> chaves mestras.
--
-- Quem é "eu": o colaborador do DP V3 ligado ao login (`acesso_usuario`,
-- desenho de acessos §4.5/§4.9). Conta inativa ou vencida = ninguém (corrige K5).
-- Nada é apagado: não há DELETE para o app (cancelar com motivo, RN-11).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Guarda de ordem (E027 / E074): `acesso_usuario` NAO nasce aqui. Ela tem um dono
-- unico, o repo promo-acessos (sql/promo_acessos_modelo.sql), cuja copia vendorizada
-- chega antes desta. Ate a 0.19.29 este arquivo criava a tabela; com dois criadores,
-- a coluna nova (chefe_id, time_id, dp_colaborador_id) entrava num banco e nao no
-- outro, e `tarefas_pode` lia o chefe do time de um lugar que podia nao existir.
--
-- Aviso de ordem: copie `promo_acessos_modelo.sql` (dono) ou rode a migration que o
-- E031 aplica antes desta. Sem a tabela, a migration aborta inteira em vez de criar
-- uma versao velha e divergir em silencio.
do $$
begin
  if to_regclass('public.acesso_usuario') is null then
    raise exception 'ERRO acesso_usuario_ausente'
      using hint = 'aplique antes a copia de promo_acessos_modelo.sql (dono de acesso_usuario)';
  end if;
end
$$;

-- auth.uid() → colaborador_id; NULL se a conta está inativa ou vencida.
create or replace function public.tarefas_meu_colaborador_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  -- A identidade e do promo-acessos: conta -> pessoa (colaborador_id).
  select public.acesso_meu_colaborador_id()
$$;

-- Gancho de permissão das tarefas. Hoje: nível P (responsável ou criador),
-- o chefe imediato do responsável e a fila sem dono do meu departamento.
-- Visão de departamento inteiro / todos depende do NÍVEL DO PAPEL, que é do
-- `promo-acessos`: quando `acesso_pode(...)` existir, o corpo desta função passa
-- a ser `select public.acesso_pode('tarefa', p_acao, p_responsavel_id, p_criado_por_id, ...)`.
create or replace function public.tarefas_pode(
  p_acao text,
  p_responsavel_id uuid,
  p_criado_por_id uuid,
  p_time_id text
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();   -- pessoa: e o que chefe_id guarda
  v_meu_time text;
begin
  if v_eu is null then
    return false;                                   -- sem login, inativo ou vencido
  end if;
  if p_acao not in ('ler', 'editar', 'comentar') then
    return false;                                   -- outras ações nascem com o promo-acessos
  end if;
  if p_responsavel_id = v_eu or p_criado_por_id = v_eu then
    return true;                                    -- nível P
  end if;
  if p_responsavel_id is not null and exists (
       select 1 from public.acesso_usuario r
        where r.colaborador_id = p_responsavel_id and r.chefe_id = v_eu) then
    return true;                                    -- chefe imediato do responsável
  end if;
  if p_responsavel_id is null and p_time_id is not null then
    select u.time_id into v_meu_time from public.acesso_usuario u where u.colaborador_id = v_eu;
    return v_meu_time is not null and v_meu_time = p_time_id;  -- fila sem dono do meu time
  end if;
  return false;
end;
$$;

-- Regra de negocio (0.15.1): depois de criada, o prazo so muda por quem CRIOU a
-- tarefa ou pelo CHEFE IMEDIATO do responsavel. O responsavel, sozinho, nao empurra
-- o proprio prazo (fugiria da penalidade diaria de tarefa.atrasada). Tarefa de regra
-- (criado_por_id null) so tem o chefe. Usada pelo gatilho tarefas_antes_de_gravar.
create or replace function public.tarefas_pode_mudar_prazo(p_responsavel_id uuid, p_criado_por_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();   -- pessoa: e o que chefe_id guarda
begin
  if v_eu is null then
    return false;
  end if;
  if p_criado_por_id = v_eu then
    return true;                                    -- quem criou
  end if;
  return p_responsavel_id is not null and exists (
    select 1 from public.acesso_usuario r
     where r.colaborador_id = p_responsavel_id and r.chefe_id = v_eu);  -- chefe do responsavel
end;
$$;

revoke all on function public.tarefas_meu_colaborador_id() from public, anon;
revoke all on function public.tarefas_pode(text, uuid, uuid, text) from public, anon;
revoke all on function public.tarefas_pode_mudar_prazo(uuid, uuid) from public, anon;
grant execute on function public.tarefas_meu_colaborador_id() to authenticated, service_role;
grant execute on function public.tarefas_pode(text, uuid, uuid, text) to authenticated, service_role;
grant execute on function public.tarefas_pode_mudar_prazo(uuid, uuid) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 0.1 Calendário: feriados espelhados do DP V3 e prazo em horas úteis
-- -----------------------------------------------------------------------------
-- DD-89 / DEC-02: o DP V3 é a fonte única de feriado e de expediente. Aqui só
-- vive o espelho local, alimentado pelo evento `calendario.feriado.criado` e
-- `calendario.feriado.removido` (RB-005). Colunas do DP: `data`, `descricao`
-- (→ `nome`) e `tipo` (→ `origem`: nacional | estadual | municipal).
create table if not exists public.tarefa_feriados (
  data          date primary key,
  nome          text,
  origem        text,                                  -- nacional | estadual | municipal
  atualizado_em timestamptz not null default now()
);

-- Local do feriado (o evento do DP já traz `uf` e `cidade`): quem calcula prazo
-- para outro lugar filtra por eles em `tarefas_feriados_do_espelho`. Nacional
-- fica com os dois nulos.
alter table public.tarefa_feriados add column if not exists uf text;
alter table public.tarefa_feriados add column if not exists cidade text;

-- Chave do espelho = `feriados.id` do DP (`ids.dp_feriado_id` do contrato): dois
-- feriados locais no mesmo dia (cidades/estados diferentes) são duas linhas, e
-- remover um não mexe no outro. Remoção não apaga: marca `removido_em`, e quem
-- lê o espelho ignora a linha. Linha antiga (sem id) continua valendo como está.
alter table public.tarefa_feriados add column if not exists dp_feriado_id text;
alter table public.tarefa_feriados add column if not exists removido_em timestamptz;
alter table public.tarefa_feriados add column if not exists id uuid not null default gen_random_uuid();
do $$
declare
  v_pk text;
begin
  -- A chave primária antiga era a data (uma linha por dia): troca por `id`.
  select c.conname into v_pk
    from pg_catalog.pg_constraint c
   where c.conrelid = 'public.tarefa_feriados'::regclass and c.contype = 'p'
     and (select array_agg(a.attname::text)
            from pg_catalog.pg_attribute a
           where a.attrelid = c.conrelid and a.attnum = any (c.conkey)) = array['data'];
  if v_pk is not null then
    execute format('alter table public.tarefa_feriados drop constraint %I', v_pk);
    alter table public.tarefa_feriados add primary key (id);
  end if;
end $$;
create unique index if not exists tarefa_feriados_dp_feriado_id_uk
  on public.tarefa_feriados (dp_feriado_id) where dp_feriado_id is not null;
-- Sem id do DP (linha antiga ou evento antigo): uma linha por data e abrangência.
create unique index if not exists tarefa_feriados_sem_id_uk
  on public.tarefa_feriados (data, coalesce(lower(btrim(uf)), ''), coalesce(lower(btrim(cidade)), ''))
  where dp_feriado_id is null;
create index if not exists tarefa_feriados_data_ativos_idx
  on public.tarefa_feriados (data) where removido_em is null;

alter table public.tarefa_feriados enable row level security;
revoke all on public.tarefa_feriados from anon, authenticated;
grant select on public.tarefa_feriados to authenticated;
grant all on public.tarefa_feriados to service_role;
drop policy if exists tarefa_feriados_ler on public.tarefa_feriados;
create policy tarefa_feriados_ler on public.tarefa_feriados
  for select to authenticated using (removido_em is null);  -- feriado não é dado de ninguém; removido não conta

-- Dia útil = seg–sex fora do espelho de feriados (mesma régua do
-- `eh_dia_util_br()` do DP V3, que também é ISODOW 1–5 menos feriado).
create or replace function public.tarefas_eh_dia_util(p_data date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select extract(isodow from p_data) between 1 and 5
     and not exists (select 1 from public.tarefa_feriados f where f.data = p_data and f.removido_em is null);
$$;

-- Prazo em horas úteis (RN-16, régua da Parte 5.11): fuso America/Sao_Paulo,
-- expediente das 08:00 às 18:00 de segunda a sexta, feriado pula para o próximo
-- dia útil. Começar fora do expediente conta a partir da próxima abertura.
--
-- Degradação prevista: com o espelho de feriados VAZIO a função devolve
-- `p_inicio + p_horas` em horas corridas, nunca null. Sem o calendário do DP não
-- há como contar hora útil, e um prazo errado em hora útil é pior que um prazo
-- corrido explícito — a tarefa nasce com prazo de qualquer jeito (hoje nasce sem).
create or replace function public.tarefas_prazo_horas_uteis(
  p_inicio timestamptz,
  p_horas numeric
)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_fuso     constant text := 'America/Sao_Paulo';
  c_abre     constant interval := interval '8 hours';   -- 08:00
  c_fecha    constant interval := interval '18 hours';  -- 18:00
  v_local    timestamp;
  v_dia      date;
  v_resta    numeric;
  v_disponiv numeric;
  v_desde    timestamp;
  v_voltas   int := 0;
begin
  if p_inicio is null or p_horas is null then
    return null;
  end if;
  if p_horas <= 0 then
    return p_inicio;
  end if;
  if not exists (select 1 from public.tarefa_feriados f where f.removido_em is null) then
    return p_inicio + (p_horas * interval '1 hour');
  end if;

  v_local := p_inicio at time zone c_fuso;
  v_resta := p_horas;

  loop
    v_voltas := v_voltas + 1;
    if v_voltas > 4000 then                             -- ~11 anos de expediente
      raise exception 'prazo_horas_uteis_longe_demais: % horas', p_horas using errcode = '22023';
    end if;

    v_dia := v_local::date;
    if not public.tarefas_eh_dia_util(v_dia) or v_local >= v_dia + c_fecha then
      v_local := (v_dia + 1) + c_abre;                  -- próxima abertura
      continue;
    end if;

    v_desde := greatest(v_local, v_dia + c_abre);
    v_disponiv := extract(epoch from ((v_dia + c_fecha) - v_desde)) / 3600;
    if v_resta <= v_disponiv then
      return (v_desde + (v_resta * interval '1 hour')) at time zone c_fuso;
    end if;
    v_resta := v_resta - v_disponiv;
    v_local := (v_dia + 1) + c_abre;
  end loop;
end;
$$;

-- Horas uteis entre dois instantes: o inverso de tarefas_prazo_horas_uteis, na
-- MESMA regua (fuso, expediente 08:00-18:00, seg-sex, feriados do espelho) e com a
-- mesma degradacao (espelho vazio = horas corridas). As constantes repetem as de
-- cima de proposito; o teste de ida e volta (edge/testes/ponte.test.ts) cobra que
-- horas_uteis_entre(t, prazo_horas_uteis(t, h)) = h, entao as duas nao se separam.
-- fim <= inicio devolve 0 (concluiu antes do prazo = no prazo); null ou +-infinity
-- devolve null (sem medida). Janela de mais de 4000 dias (~11 anos, a mesma trava de
-- tarefas_prazo_horas_uteis) levanta 22023: o laco por dia nao fica sem fim.
create or replace function public.tarefas_horas_uteis_entre(
  p_inicio timestamptz,
  p_fim timestamptz
)
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_fuso  constant text := 'America/Sao_Paulo';
  c_abre  constant interval := interval '8 hours';   -- 08:00
  c_fecha constant interval := interval '18 hours';  -- 18:00
  v_ini   timestamp;
  v_fim   timestamp;
begin
  if p_inicio is null or p_fim is null or not isfinite(p_inicio) or not isfinite(p_fim) then
    return null;
  end if;
  if p_fim <= p_inicio then
    return 0;
  end if;
  v_ini := p_inicio at time zone c_fuso;
  v_fim := p_fim at time zone c_fuso;
  if v_fim::date - v_ini::date > 4000 then
    raise exception 'horas_uteis_entre_longe_demais: % a %', p_inicio, p_fim using errcode = '22023';
  end if;
  if not exists (select 1 from public.tarefa_feriados f where f.removido_em is null) then
    return extract(epoch from (p_fim - p_inicio)) / 3600;
  end if;

  return coalesce((
    select sum(greatest(0, extract(epoch from (least(v_fim, g.dia + c_fecha) - greatest(v_ini, g.dia + c_abre))) / 3600))
      from (select d::date as dia from generate_series(v_ini::date, v_fim::date, interval '1 day') as d) g
     where public.tarefas_eh_dia_util(g.dia)
  ), 0);
end;
$$;

revoke all on function public.tarefas_eh_dia_util(date) from public, anon;
revoke all on function public.tarefas_prazo_horas_uteis(timestamptz, numeric) from public, anon;
revoke all on function public.tarefas_horas_uteis_entre(timestamptz, timestamptz) from public, anon;
grant execute on function public.tarefas_eh_dia_util(date) to authenticated, service_role;
grant execute on function public.tarefas_prazo_horas_uteis(timestamptz, numeric) to authenticated, service_role;
grant execute on function public.tarefas_horas_uteis_entre(timestamptz, timestamptz) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 0.2 Dias úteis e horas úteis: o cálculo único, com os feriados por parâmetro
-- -----------------------------------------------------------------------------
-- Decisão do dono (14/12/2026): cadência de orçamento, prazo de entrega e prazo
-- de tarefa contam pela MESMA régua. Estas funções são o espelho em SQL de
-- `horasUteis.ts` (tela e edge) e são PURAS: a lista de feriados, a janela de
-- expediente e o fuso entram por parâmetro; nenhuma lê tabela nem relógio. Por
-- isso não precisam de SECURITY DEFINER. Lista vazia = só o fim de semana não é
-- útil (aqui NÃO existe a degradação "espelho vazio = horas corridas" de
-- `tarefas_prazo_horas_uteis`, que continua valendo só para o prazo da tarefa).
--
-- Os feriados do sistema vêm de `tarefas_feriados_do_espelho(uf, cidade)`:
--   select public.tarefas_somar_dias_uteis(current_date, 2, public.tarefas_feriados_do_espelho());
-- Dia fora da faixa, janela invertida ou conta que passa de ~10 anos levanta
-- 22023, como as funções de cima. Como consumir: docs/dias-uteis.md (no kit).

-- Feriados do espelho que valem num local: os nacionais (ou sem uf/cidade) e os
-- do estado/cidade informados. Sem `p_uf` devolve o espelho inteiro — o
-- calendário da empresa, a mesma régua de `tarefas_eh_dia_util(date)`.
create or replace function public.tarefas_feriados_do_espelho(
  p_uf text default null,
  p_cidade text default null
)
returns date[]
language sql
stable
set search_path = ''
as $$
  select coalesce(array_agg(f.data order by f.data), '{}'::date[])
    from (select distinct a.data
            from public.tarefa_feriados a
           where a.removido_em is null
             and (nullif(btrim(p_uf), '') is null
               or a.origem = 'nacional'
               or (nullif(btrim(a.uf), '') is null and nullif(btrim(a.cidade), '') is null)
               or ((nullif(btrim(a.uf), '') is null or lower(btrim(a.uf)) = lower(btrim(p_uf)))
                   and (nullif(btrim(a.cidade), '') is null
                        or lower(btrim(a.cidade)) = lower(btrim(coalesce(p_cidade, ''))))))) f;
$$;

-- Dia útil = segunda a sexta fora da lista.
create or replace function public.tarefas_dia_util(p_data date, p_feriados date[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select extract(isodow from p_data) between 1 and 5
     and not (p_data = any (coalesce(p_feriados, '{}'::date[])));
$$;

-- Próximo dia útil a partir de p_data (inclusive).
create or replace function public.tarefas_proximo_dia_util(p_data date, p_feriados date[])
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_dia date := p_data;
begin
  if p_data is null then
    return null;
  end if;
  for i in 1..3700 loop
    if public.tarefas_dia_util(v_dia, p_feriados) then
      return v_dia;
    end if;
    v_dia := v_dia + 1;
  end loop;
  raise exception 'sem_dia_util_em_10_anos: %', p_data using errcode = '22023';
end;
$$;

-- Último dia útil menor ou igual a p_data ("último dia útil dentro da validade").
create or replace function public.tarefas_ultimo_dia_util_ate(p_data date, p_feriados date[])
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_dia date := p_data;
begin
  if p_data is null then
    return null;
  end if;
  for i in 1..3700 loop
    if public.tarefas_dia_util(v_dia, p_feriados) then
      return v_dia;
    end if;
    v_dia := v_dia - 1;
  end loop;
  raise exception 'sem_dia_util_em_10_anos: %', p_data using errcode = '22023';
end;
$$;

-- Anda p_n dias úteis a partir de p_dia, para a frente (p_sentido = 1) ou para
-- trás (-1). Peça interna de somar/subtrair; p_n = 0 devolve o próprio dia.
create or replace function public.tarefas_andar_dias_uteis(
  p_dia date,
  p_n integer,
  p_sentido integer,
  p_feriados date[]
)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_dia    date := p_dia;
  v_falta  integer := p_n;
  v_voltas integer := 0;
begin
  if p_dia is null or p_n is null then
    return null;
  end if;
  if p_n < 0 or p_n > 3700 or p_sentido not in (1, -1) then
    raise exception 'dias_uteis_fora_da_faixa: % (sentido %)', p_n, p_sentido using errcode = '22023';
  end if;
  while v_falta > 0 loop
    v_voltas := v_voltas + 1;
    if v_voltas > 11100 then
      raise exception 'sem_dia_util_em_30_anos: %', p_dia using errcode = '22023';
    end if;
    v_dia := v_dia + p_sentido;
    if public.tarefas_dia_util(v_dia, p_feriados) then
      v_falta := v_falta - 1;
    end if;
  end loop;
  return v_dia;
end;
$$;

-- p_inicio + p_n dias úteis: o n-ésimo dia útil DEPOIS de p_inicio (sexta + 1 =
-- segunda). p_n = 0 devolve p_inicio sem ajustar.
create or replace function public.tarefas_somar_dias_uteis(p_inicio date, p_n integer, p_feriados date[])
returns date
language sql
immutable
set search_path = ''
as $$
  select public.tarefas_andar_dias_uteis(p_inicio, p_n, 1, p_feriados);
$$;

-- p_fim - p_n dias úteis: o n-ésimo dia útil ANTES de p_fim (segunda - 1 = sexta).
create or replace function public.tarefas_subtrair_dias_uteis(p_fim date, p_n integer, p_feriados date[])
returns date
language sql
immutable
set search_path = ''
as $$
  select public.tarefas_andar_dias_uteis(p_fim, p_n, -1, p_feriados);
$$;

-- Dias úteis depois de p_a até p_b, inclusive (negativo quando p_b < p_a). É o
-- inverso da soma: dias_uteis_entre(d, somar_dias_uteis(d, n)) = n.
create or replace function public.tarefas_dias_uteis_entre(p_a date, p_b date, p_feriados date[])
returns integer
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_a is null or p_b is null then
    return null;
  end if;
  if p_b < p_a then
    return -public.tarefas_dias_uteis_entre(p_b, p_a, p_feriados);
  end if;
  if p_b - p_a > 3700 then
    raise exception 'dias_uteis_entre_longe_demais: % a %', p_a, p_b using errcode = '22023';
  end if;
  return (select count(*)::integer
            from generate_series(1, p_b - p_a) as i
           where public.tarefas_dia_util(p_a + i, p_feriados));
end;
$$;

-- p_inicio + p_horas úteis, na janela [p_abre, p_fecha) do fuso p_fuso. Começar
-- fora da janela conta da próxima abertura; prazo que termina no fim do
-- expediente fica no fim do expediente; 0 h devolve o próprio p_inicio. A conta
-- é feita no relógio de parede do fuso (horário de verão não muda o resultado
-- local). Sexta 16:30 + 4 h = segunda 10:30.
create or replace function public.tarefas_somar_horas_uteis(
  p_inicio timestamptz,
  p_horas numeric,
  p_feriados date[] default '{}'::date[],
  p_abre time default '08:00',
  p_fecha time default '18:00',
  p_fuso text default 'America/Sao_Paulo'
)
returns timestamptz
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_local  timestamp;
  v_dia    date;
  v_hora   time;
  v_resta  interval;
  v_livre  interval;
begin
  if p_inicio is null or p_horas is null then
    return null;
  end if;
  if p_horas < 0 or p_horas > 20000 then
    raise exception 'horas_uteis_fora_da_faixa: %', p_horas using errcode = '22023';
  end if;
  if p_abre is null or p_fecha is null or p_abre >= p_fecha or p_fuso is null then
    raise exception 'janela_invalida: % a % (%)', p_abre, p_fecha, p_fuso using errcode = '22023';
  end if;
  if p_horas = 0 then
    return p_inicio;
  end if;

  v_local := p_inicio at time zone p_fuso;
  v_dia := v_local::date;
  v_hora := v_local::time;
  v_resta := p_horas * interval '1 hour';

  for i in 1..3700 loop
    if v_hora < p_fecha and public.tarefas_dia_util(v_dia, p_feriados) then
      if v_hora < p_abre then
        v_hora := p_abre;
      end if;
      v_livre := p_fecha - v_hora;
      if v_resta <= v_livre then
        return (v_dia + v_hora + v_resta) at time zone p_fuso;
      end if;
      v_resta := v_resta - v_livre;
    end if;
    v_dia := v_dia + 1;
    v_hora := p_abre;
  end loop;
  raise exception 'horas_uteis_longe_demais: % horas', p_horas using errcode = '22023';
end;
$$;

-- Próximo instante dentro do expediente: o próprio p_instante se já está na
-- janela de um dia útil; a abertura do dia se é dia útil antes da abertura; a
-- abertura do próximo dia útil no resto (noite, fim de semana, feriado).
create or replace function public.tarefas_ajustar_para_janela(
  p_instante timestamptz,
  p_feriados date[] default '{}'::date[],
  p_abre time default '08:00',
  p_fecha time default '18:00',
  p_fuso text default 'America/Sao_Paulo'
)
returns timestamptz
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_local timestamp;
  v_dia   date;
  v_hora  time;
begin
  if p_instante is null then
    return null;
  end if;
  if p_abre is null or p_fecha is null or p_abre >= p_fecha or p_fuso is null then
    raise exception 'janela_invalida: % a % (%)', p_abre, p_fecha, p_fuso using errcode = '22023';
  end if;
  v_local := p_instante at time zone p_fuso;
  v_dia := v_local::date;
  v_hora := v_local::time;
  if public.tarefas_dia_util(v_dia, p_feriados) then
    if v_hora >= p_abre and v_hora < p_fecha then
      return p_instante;
    end if;
    if v_hora < p_abre then
      return (v_dia + p_abre) at time zone p_fuso;
    end if;
  end if;
  return (public.tarefas_proximo_dia_util(v_dia + 1, p_feriados) + p_abre) at time zone p_fuso;
end;
$$;

revoke all on function public.tarefas_feriados_do_espelho(text, text) from public, anon;
revoke all on function public.tarefas_dia_util(date, date[]) from public, anon;
revoke all on function public.tarefas_proximo_dia_util(date, date[]) from public, anon;
revoke all on function public.tarefas_ultimo_dia_util_ate(date, date[]) from public, anon;
revoke all on function public.tarefas_andar_dias_uteis(date, integer, integer, date[]) from public, anon;
revoke all on function public.tarefas_somar_dias_uteis(date, integer, date[]) from public, anon;
revoke all on function public.tarefas_subtrair_dias_uteis(date, integer, date[]) from public, anon;
revoke all on function public.tarefas_dias_uteis_entre(date, date, date[]) from public, anon;
revoke all on function public.tarefas_somar_horas_uteis(timestamptz, numeric, date[], time, time, text) from public, anon;
revoke all on function public.tarefas_ajustar_para_janela(timestamptz, date[], time, time, text) from public, anon;
grant execute on function public.tarefas_feriados_do_espelho(text, text) to authenticated, service_role;
grant execute on function public.tarefas_dia_util(date, date[]) to authenticated, service_role;
grant execute on function public.tarefas_proximo_dia_util(date, date[]) to authenticated, service_role;
grant execute on function public.tarefas_ultimo_dia_util_ate(date, date[]) to authenticated, service_role;
grant execute on function public.tarefas_andar_dias_uteis(date, integer, integer, date[]) to authenticated, service_role;
grant execute on function public.tarefas_somar_dias_uteis(date, integer, date[]) to authenticated, service_role;
grant execute on function public.tarefas_subtrair_dias_uteis(date, integer, date[]) to authenticated, service_role;
grant execute on function public.tarefas_dias_uteis_entre(date, date, date[]) to authenticated, service_role;
grant execute on function public.tarefas_somar_horas_uteis(timestamptz, numeric, date[], time, time, text) to authenticated, service_role;
grant execute on function public.tarefas_ajustar_para_janela(timestamptz, date[], time, time, text) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 1. Quadros e colunas (cada coluna aponta para um dos 6 status padrão)
-- -----------------------------------------------------------------------------
create table if not exists public.tarefa_quadros (
  id         uuid primary key default gen_random_uuid(),
  sistema    text not null,
  time_id    text not null,
  nome       text not null,
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now()
);

create table if not exists public.tarefa_colunas (
  id                uuid primary key default gen_random_uuid(),
  quadro_id         uuid not null references public.tarefa_quadros(id),
  nome              text not null,
  status            text not null check (status in ('backlog','todo','doing','waiting','done','cancelled')),
  posicao           int not null default 0,
  limite_cartoes    int check (limite_cartoes is null or limite_cartoes > 0),
  ativo             boolean not null default true
);
create index if not exists tarefa_colunas_quadro_idx on public.tarefa_colunas (quadro_id, posicao);

-- Vários quadros por time e quadros por cargo, departamento e rotina (plano 200,
-- etapa A-03). O Finance tem Contas a Pagar, a Receber e Faturamento no mesmo
-- time; o Estoki, Entrada, Triagem e Saída. Cada coluna continua apontando para 1
-- dos 6 status, então SLA, robôs e pontos valem igual em qualquer quadro.
--   tipo             'time' (padrão) e 'rotina' aparecem para quem é do time_id;
--                    'cargo' só para quem tem o cargo_id; 'departamento' só para
--                    quem é do departamento_id (tarefas_pode_ver_quadro, seção 7)
--   slug             nome curto do quadro na URL (?quadro=<slug>), único por sistema
--   posicao          ordem no seletor do modo Quadro
--   limite_por_pessoa (A-05) teto de cartões em 'doing' por responsável NESTE quadro;
--                    nulo = o quadro não limita por pessoa (o limite pessoal de 3
--                    vale só no quadro pessoal e em "Minhas tarefas", na tela)
alter table public.tarefa_quadros add column if not exists tipo text not null default 'time';
alter table public.tarefa_quadros add column if not exists cargo_id text;
alter table public.tarefa_quadros add column if not exists departamento_id text;
alter table public.tarefa_quadros add column if not exists slug text;
alter table public.tarefa_quadros add column if not exists posicao int not null default 0;
alter table public.tarefa_quadros add column if not exists limite_por_pessoa int;
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefa_quadros'::regclass and conname = 'tarefa_quadros_tipo_check') then
    alter table public.tarefa_quadros add constraint tarefa_quadros_tipo_check
      check (tipo in ('time', 'cargo', 'departamento', 'rotina'));
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefa_quadros'::regclass and conname = 'tarefa_quadros_alvo_check') then
    alter table public.tarefa_quadros add constraint tarefa_quadros_alvo_check
      check ((tipo <> 'cargo' or cargo_id is not null) and (tipo <> 'departamento' or departamento_id is not null));
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefa_quadros'::regclass and conname = 'tarefa_quadros_slug_check') then
    alter table public.tarefa_quadros add constraint tarefa_quadros_slug_check
      check (slug is null or slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefa_quadros'::regclass and conname = 'tarefa_quadros_limite_por_pessoa_check') then
    alter table public.tarefa_quadros add constraint tarefa_quadros_limite_por_pessoa_check
      check (limite_por_pessoa is null or limite_por_pessoa > 0);
  end if;
end $$;
create unique index if not exists tarefa_quadros_slug_uidx on public.tarefa_quadros (sistema, slug) where slug is not null;
create index if not exists tarefa_quadros_sistema_idx on public.tarefa_quadros (sistema, posicao) where ativo;

-- Resultado ao concluir (A-06): 'regra' (padrão) exige para tarefa criada por regra
-- e deixa opcional para a própria; 'sempre' exige de todas; 'nunca' não exige.
alter table public.tarefa_quadros add column if not exists exigir_resultado text not null default 'regra';
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefa_quadros'::regclass and conname = 'tarefa_quadros_exigir_resultado_check') then
    alter table public.tarefa_quadros add constraint tarefa_quadros_exigir_resultado_check
      check (exigir_resultado in ('nunca', 'regra', 'sempre'));
  end if;
end $$;

-- Distribuição da fila (A-09): o coordenador escolhe por quadro se a tarefa de
-- regra com responsável 'fila' fica na fila do time ('fila', o padrão) ou é
-- distribuída sozinha entre os membros disponíveis do time ('rodizio' = um de cada
-- vez; 'menor_carga' = quem tem menos tarefas abertas no quadro).
alter table public.tarefa_quadros add column if not exists distribuicao text not null default 'fila';
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefa_quadros'::regclass and conname = 'tarefa_quadros_distribuicao_check') then
    alter table public.tarefa_quadros add constraint tarefa_quadros_distribuicao_check
      check (distribuicao in ('fila', 'rodizio', 'menor_carga'));
  end if;
end $$;

-- Motivos de perda/cancelamento (A-04): lista FECHADA por quadro. quadro_id nulo =
-- lista padrão, usada pelo quadro que não tem lista própria e pela tarefa sem quadro.
-- Nada é apagado: motivo que sai de uso vira ativo = false.
create table if not exists public.tarefa_motivos_cancelamento (
  id         uuid primary key default gen_random_uuid(),
  quadro_id  uuid references public.tarefa_quadros(id),
  motivo     text not null check (length(btrim(motivo)) between 1 and 80),
  posicao    int not null default 0,
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now()
);
create unique index if not exists tarefa_motivos_cancelamento_uidx
  on public.tarefa_motivos_cancelamento
  (coalesce(quadro_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(btrim(motivo)));
-- Toda chave estrangeira tem índice inteiro começando por ela (0.19.14).
create index if not exists tarefa_motivos_cancelamento_quadro_id_idx on public.tarefa_motivos_cancelamento (quadro_id);
insert into public.tarefa_motivos_cancelamento (quadro_id, motivo, posicao)
select null, m.motivo, m.posicao
  from (values ('Valor', 0), ('Prazo', 1), ('Atendimento', 2), ('Desistiu', 3)) as m(motivo, posicao)
 where not exists (select 1 from public.tarefa_motivos_cancelamento x
                    where x.quadro_id is null and lower(x.motivo) = lower(m.motivo));

-- -----------------------------------------------------------------------------
-- 2. Regras gatilho → tarefa (§2.3). Dono: o sistema de destino.
-- -----------------------------------------------------------------------------
create table if not exists public.regras_tarefa (
  id                uuid primary key default gen_random_uuid(),
  sistema           text not null,                       -- o sistema dono (destino): 'finance', 'supply', ...
  nome              text not null,
  evento            text not null,                       -- ex.: 'pagamento.solicitado'
  -- árvore {todos|algum} de folhas {campo, op, valor} sobre `dados` do evento; sem
  -- código livre (A-21, tarefas_avaliar_condicao). A lista antiga vale como "todos".
  condicao          jsonb not null default '[]'::jsonb check (jsonb_typeof(condicao) = 'array'),  -- A-21 troca este check (seção 6)
  tipo              text not null,                       -- ex.: 'pagar_fornecedor'
  titulo_modelo     text not null,                       -- com marcadores {campo}
  descricao_modelo  text,
  time_id           text not null,
  quadro_id         uuid references public.tarefa_quadros(id),
  coluna_id         uuid references public.tarefa_colunas(id),
  -- {"tipo":"fixo","colaborador_id":...} | {"tipo":"campo","campo":"..."} | {"tipo":"fila"}
  -- | papel | chefe_imediato | rodizio | carteira (A-08..A-10, seção 5.2,
  -- tarefas_resolver_responsavel). Alçada nasce com A-27 (tarefa fica na fila do time).
  responsavel       jsonb not null default '{"tipo":"fila"}'::jsonb,
  sla_horas_uteis   numeric check (sla_horas_uteis is null or sla_horas_uteis > 0),
  prazo_campo       text,                                -- campo de `dados` com o prazo (ISO)
  checklist_modelo  jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist_modelo) = 'array'),
  -- chave de negócio: modelo com marcadores (ex.: '{compra_id}:{parcela}'); sem ela, o evento_id.
  chave_negocio     text,
  conclusao         text not null default 'manual' check (conclusao in ('manual','por_evento','no_dono')),
  evento_conclusao  text,                                -- ex.: 'pagamento.efetuado'
  prioridade        text not null default 'medium' check (prioridade in ('low','medium','high','urgent')),
  campos_travados   text[] not null default '{}',
  ativa             boolean not null default true,
  -- A identidade da regra DENTRO do quadro (E074(j)): e o que faz duas PRs que
  -- semeiam a mesma regra darem 1 linha em vez de 2. Sem nome, a semente a
  -- preenche com o `nome` (R-01, R-21...) — nulo so em regra antiga/criada pela
  -- tela sem chave, e nulo nao colide (unique parcial).
  chave_regra       text,
  criado_em         timestamptz not null default now(),
  atualizado_em     timestamptz not null default now(),
  check (conclusao <> 'por_evento' or evento_conclusao is not null),
  -- fechar por evento precisa achar a MESMA tarefa no 2º evento: só pela chave de negócio.
  check (evento_conclusao is null or chave_negocio is not null)
);
-- Reaplicacao em banco que ja tinha a tabela (o create acima nao mexe nela).
alter table public.regras_tarefa add column if not exists chave_regra text;
-- E074(j): a semente (e o E031/E072/E077) faz upsert por (quadro_id, chave_regra);
-- duas regras DIFERENTES do mesmo evento no mesmo quadro continuam aceitas porque
-- a chave nao envolve o evento.
create unique index if not exists regras_tarefa_chave_idx
  on public.regras_tarefa (quadro_id, chave_regra) where chave_regra is not null;
-- 0.23.0: o que faltava no motor para as 31 regras do manual. Tudo opcional: regra
-- antiga nao muda.
--   prazo_dias_uteis     N dias uteis ate o fim do expediente (0 = no mesmo dia util).
--                        Mesmo nome e significado da coluna que o Supply ja criou.
--   prazo_horas_corridas so a expedicao (24 h) conta hora corrida no manual.
--   para_cada            caminho de uma LISTA nos dados: uma tarefa por elemento, que
--                        entra como {item.campo} (ex.: `itens` do pedido.formalizado@2).
--                        Exige chave_negocio com o id do elemento, senao so a primeira nasce.
--   condicao_conclusao   o evento que fecha so fecha se cumprir a condicao (antes,
--                        qualquer decisao com a mesma chave fechava a tarefa).
alter table public.regras_tarefa add column if not exists prazo_dias_uteis integer;
alter table public.regras_tarefa add column if not exists prazo_horas_corridas numeric;
alter table public.regras_tarefa add column if not exists para_cada text;
alter table public.regras_tarefa add column if not exists condicao_conclusao jsonb not null default '[]'::jsonb;
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.regras_tarefa'::regclass and conname = 'regras_tarefa_prazo_dias_uteis_check') then
    alter table public.regras_tarefa add constraint regras_tarefa_prazo_dias_uteis_check
      check (prazo_dias_uteis is null or prazo_dias_uteis >= 0);
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.regras_tarefa'::regclass and conname = 'regras_tarefa_prazo_horas_corridas_check') then
    alter table public.regras_tarefa add constraint regras_tarefa_prazo_horas_corridas_check
      check (prazo_horas_corridas is null or prazo_horas_corridas > 0);
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.regras_tarefa'::regclass and conname = 'regras_tarefa_para_cada_check') then
    alter table public.regras_tarefa add constraint regras_tarefa_para_cada_check
      check (para_cada is null or (length(btrim(para_cada)) > 0 and chave_negocio is not null));
  end if;
end $$;
create index if not exists regras_tarefa_evento_idx on public.regras_tarefa (evento) where ativa;
create index if not exists regras_tarefa_conclusao_idx on public.regras_tarefa (evento_conclusao) where ativa;
create index if not exists regras_tarefa_quadro_id_idx on public.regras_tarefa (quadro_id);
create index if not exists regras_tarefa_coluna_id_idx on public.regras_tarefa (coluna_id);

-- -----------------------------------------------------------------------------
-- 3. A tarefa (§2.2)
-- -----------------------------------------------------------------------------
create table if not exists public.tarefas (
  id                  uuid primary key default gen_random_uuid(),
  sistema             text not null,
  tipo                text not null default 'avulsa',
  titulo              text not null check (length(btrim(titulo)) > 0),
  descricao           text,
  responsavel_id      uuid,                             -- colaborador do DP V3
  time_id             text,
  criado_por_id       uuid,                             -- null = criada por regra
  quadro_id           uuid references public.tarefa_quadros(id),
  coluna_id           uuid references public.tarefa_colunas(id),
  posicao             int not null default 0,
  status              text not null default 'todo'
                      check (status in ('backlog','todo','doing','waiting','done','cancelled')),
  motivo_espera       text,
  prioridade          text not null default 'medium' check (prioridade in ('low','medium','high','urgent')),
  etiquetas           text[] not null default '{}',
  prazo               timestamptz,
  sla_horas_uteis     numeric,
  lembrar_em          timestamptz,
  avisado_em          timestamptz,
  inicio_previsto     timestamptz,
  fim_previsto        timestamptz,
  recurso_id          uuid,
  origem_evento       text,
  origem_evento_id    uuid,
  ref_tipo            text,
  ref_id              uuid,
  pedido_id           uuid,
  item_id             uuid,
  os_id               uuid,
  compra_id           uuid,
  regra_id            uuid references public.regras_tarefa(id),
  tarefa_mae_sistema  text,
  tarefa_mae_id       uuid,
  conclusao           text not null default 'manual' check (conclusao in ('manual','por_evento','no_dono')),
  evento_conclusao    text,
  campos_travados     text[] not null default '{}',
  versao              bigint not null default 1,
  chave_idempotencia  text,
  motivo_cancelamento text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  iniciada_em         timestamptz,
  concluida_em        timestamptz,
  status_mudou_em     timestamptz not null default now(),
  check (status <> 'waiting' or length(btrim(coalesce(motivo_espera, ''))) > 0),
  check (fim_previsto is null or inicio_previsto is null or fim_previsto >= inicio_previsto)
);
-- Trava 2 contra duplicata: um fato de negócio = uma tarefa por regra.
create unique index if not exists tarefas_chave_idempotencia_uidx
  on public.tarefas (chave_idempotencia) where chave_idempotencia is not null;
create index if not exists tarefas_responsavel_idx on public.tarefas (responsavel_id, status);
create index if not exists tarefas_time_fila_idx on public.tarefas (time_id, status) where responsavel_id is null;
create index if not exists tarefas_quadro_idx on public.tarefas (quadro_id, coluna_id, posicao);
create index if not exists tarefas_regra_idx on public.tarefas (regra_id);
create index if not exists tarefas_coluna_id_idx on public.tarefas (coluna_id);
-- Prazo +-infinity nao tem medida de atraso e o app grava prazo pela API (0.15.0).
-- not valid: linha antiga nao barra a reaplicacao; toda gravacao nova e conferida.
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefas'::regclass and conname = 'tarefas_prazo_finito') then
    alter table public.tarefas add constraint tarefas_prazo_finito
      check (prazo is null or isfinite(prazo)) not valid;
  end if;
end $$;
-- A-05: a regra que tentou pôr o cartão numa coluna CHEIA cria a tarefa mesmo
-- assim (o fato não se perde e o remetente não reenvia para sempre), mas fora
-- da coluna: coluna_id fica nulo e coluna_retida_id guarda a coluna pedida.
alter table public.tarefas add column if not exists coluna_retida_id uuid references public.tarefa_colunas(id);
create index if not exists tarefas_coluna_retida_id_idx on public.tarefas (coluna_retida_id);
-- A-06: resultado ao concluir (o quadro diz se é obrigatório), estimativa e tempo
-- gasto (cronômetro iniciar/pausar, gravado no histórico; não mexe em pontos).
alter table public.tarefas add column if not exists resultado text;
alter table public.tarefas add column if not exists estimativa_minutos int;
alter table public.tarefas add column if not exists tempo_gasto_minutos int not null default 0;
alter table public.tarefas add column if not exists cronometro_iniciado_em timestamptz;
-- A-08..A-10: de onde veio o responsável (fixo, campo, papel, chefe_imediato,
-- rodizio, carteira, fila; 'manual' = a pessoa escolheu na tela). O robô (A-20)
-- lê isto para não trocar o vendedor da carteira (trava-K2). Só a regra grava.
alter table public.tarefas add column if not exists responsavel_origem text;
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefas'::regclass and conname = 'tarefas_responsavel_origem_check') then
    alter table public.tarefas add constraint tarefas_responsavel_origem_check
      check (responsavel_origem is null or responsavel_origem in
             ('fixo', 'campo', 'papel', 'chefe_imediato', 'rodizio', 'carteira', 'fila', 'manual'));
  end if;
end $$;
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefas'::regclass and conname = 'tarefas_tempo_check') then
    alter table public.tarefas add constraint tarefas_tempo_check
      check ((estimativa_minutos is null or estimativa_minutos > 0) and tempo_gasto_minutos >= 0
             and (resultado is null or length(resultado) <= 4000));
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 4. Tabelas ao lado
-- -----------------------------------------------------------------------------
create table if not exists public.tarefa_checklist (
  id           uuid primary key default gen_random_uuid(),
  tarefa_id    uuid not null references public.tarefas(id),
  item         text not null,
  obrigatorio  boolean not null default false,
  posicao      int not null default 0,
  feito        boolean not null default false,
  feito_por_id uuid,
  feito_em     timestamptz
);
create index if not exists tarefa_checklist_tarefa_idx on public.tarefa_checklist (tarefa_id, posicao);

create table if not exists public.tarefa_comentarios (
  id         uuid primary key default gen_random_uuid(),
  tarefa_id  uuid not null references public.tarefas(id),
  autor_id   uuid not null,                              -- colaborador do DP V3
  texto      text not null check (length(btrim(texto)) > 0),
  mencoes    uuid[] not null default '{}',
  criado_em  timestamptz not null default now()
);
create index if not exists tarefa_comentarios_tarefa_idx on public.tarefa_comentarios (tarefa_id, criado_em);
-- A-20: comentário de robô: autor_tipo 'robo' (sem colaborador). O app só grava 'pessoa' (policy, seção 7).
alter table public.tarefa_comentarios add column if not exists autor_tipo text not null default 'pessoa';
alter table public.tarefa_comentarios add column if not exists robo_id uuid;
alter table public.tarefa_comentarios alter column autor_id drop not null;
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefa_comentarios'::regclass and conname = 'tarefa_comentarios_autor_check') then
    alter table public.tarefa_comentarios add constraint tarefa_comentarios_autor_check
      check ((autor_tipo = 'pessoa' and autor_id is not null) or (autor_tipo = 'robo' and robo_id is not null));
  end if;
end $$;


create table if not exists public.tarefa_anexos (
  id              uuid primary key default gen_random_uuid(),
  tarefa_id       uuid not null references public.tarefas(id),
  caminho         text not null,                         -- Storage do sistema dono
  tipo            text,
  hash_sha256     text,
  enviado_por_id  uuid not null,
  criado_em       timestamptz not null default now()
);
create index if not exists tarefa_anexos_tarefa_idx on public.tarefa_anexos (tarefa_id);
-- A-06: anexo com nome, tamanho (até 25 MB) e SHA-256 conferidos. not valid: linha
-- antiga não barra a reaplicação; todo anexo novo passa pela conferência.
alter table public.tarefa_anexos add column if not exists nome text;
alter table public.tarefa_anexos add column if not exists tamanho_bytes bigint;
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefa_anexos'::regclass and conname = 'tarefa_anexos_arquivo_check') then
    alter table public.tarefa_anexos add constraint tarefa_anexos_arquivo_check
      check (tamanho_bytes between 1 and 26214400
             and hash_sha256 ~ '^[0-9a-f]{64}$'
             and length(btrim(coalesce(nome, ''))) between 1 and 255
             and caminho like tarefa_id::text || '/%') not valid;
  end if;
end $$;

-- Histórico e fila de saída (para o "Minhas tarefas" do Zapp, §2.4), em ordem por `seq`.
create table if not exists public.tarefa_eventos (
  seq        bigint generated always as identity primary key,
  tarefa_id  uuid not null references public.tarefas(id),
  tipo       text not null,                              -- tarefa.criada | tarefa.atualizada | tarefa.concluida | ...
  versao     bigint not null,
  autor_id   uuid,                                       -- null = regra/evento
  dados      jsonb not null default '{}'::jsonb,
  criado_em  timestamptz not null default now()
);
create index if not exists tarefa_eventos_tarefa_idx on public.tarefa_eventos (tarefa_id, seq);

-- Trava 1 contra duplicata: cada evento recebido uma vez só.
create table if not exists public.tarefa_inbox (
  evento_id      uuid primary key,
  tipo           text not null,
  origem         text,
  dados          jsonb not null default '{}'::jsonb,
  recebido_em    timestamptz not null default now(),
  processado_em  timestamptz,
  resultado      jsonb
);

-- -----------------------------------------------------------------------------
-- 5. Gatilhos da tarefa: carimbos, versão, histórico e a trava de conclusão
-- -----------------------------------------------------------------------------
create or replace function public.tarefas_antes_de_gravar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- A coerência coluna × quadro × status (A-02) e os limites (A-05) moram em
  -- tarefas_conferir_coluna (abaixo), que lê a configuração como dono: a coluna
  -- de um quadro que a pessoa não vê (A-03) não pode virar "incoerente" só por isso.
  -- A-08..A-10: responsável escolhido pela pessoa (tela, criar ou trocar) é 'manual';
  -- o que a regra e o robô resolvem eles mesmos gravam (o app não tem GRANT na coluna).
  if current_user in ('authenticated', 'anon')
     and (tg_op = 'INSERT' or new.responsavel_id is distinct from old.responsavel_id) then
    new.responsavel_origem := 'manual';
  end if;
  if tg_op = 'UPDATE' then
    -- "Fechar por evento" só fecha quando o evento chega (ex.: pagamento.efetuado):
    -- ninguém marca feito à mão, nem admin, nem API. Só a função do inbox liga a chave.
    if new.status = 'done' and old.status <> 'done' and old.conclusao = 'por_evento'
       and coalesce(current_setting('promo_tarefas.via_evento', true), '') <> 'sim' then
      raise exception 'tarefa % só conclui pelo evento %', old.id, old.evento_conclusao
        using errcode = 'P0001', hint = 'conclusao_por_evento';
    end if;
    -- Trava do prazo (0.15.1): pelo app (authenticated/anon) so muda quem criou ou o
    -- chefe do responsavel. Servidor (service_role, funcao do dono, regra) passa.
    if new.prazo is distinct from old.prazo
       and current_user in ('authenticated', 'anon')
       and not public.tarefas_pode_mudar_prazo(old.responsavel_id, old.criado_por_id) then
      raise exception 'prazo da tarefa % so muda por quem criou ou pelo chefe do responsavel', old.id
        using errcode = '42501', hint = 'prazo_travado';
    end if;
    if new.status is distinct from old.status then
      new.status_mudou_em := now();
      if new.status = 'doing' and old.iniciada_em is null then new.iniciada_em := now(); end if;
      if new.status in ('done', 'cancelled') then
        -- Troca direta entre done e cancelled: a data e a da NOVA transicao, nao a
        -- da anterior (a ponte mede o atraso por ela). Data informada no update vale.
        if old.status in ('done', 'cancelled') and new.concluida_em is not distinct from old.concluida_em then
          new.concluida_em := now();
        end if;
        new.concluida_em := coalesce(new.concluida_em, now());
        new.lembrar_em := null;
        new.avisado_em := null;
      elsif old.status in ('done', 'cancelled') then
        new.concluida_em := null;
      end if;
      if new.status <> 'waiting' then new.motivo_espera := null; end if;
    end if;
    new.versao := old.versao + 1;
    new.updated_at := now();
  end if;
  return new;
end;
$$;

-- Ponte para a outbox do kit de eventos (0.15.0): a mudanca de status vira evento
-- para quem pontua (Task_Gifts_V2, direto do dono) e para o Zapp, na MESMA
-- transacao da mudanca (padrao outbox). Contratos: tarefa.concluida v2,
-- tarefa.cancelada v2 e tarefa.reaberta v1 (contratos/eventos/).
--   - status sai de done/cancelled         -> tarefa.reaberta (v1)
--   - status vai para done/cancelled      -> tarefa.concluida | tarefa.cancelada (v2)
-- Troca direta entre done e cancelled publica as DUAS (reaberta e o novo final),
-- com o mesmo versao_dono: quem pontuou o final anterior estorna antes do novo.
-- Chave de negocio tarefa:{id}:v{versao}: reabrir e concluir de novo e fato NOVO.
-- O atraso e medido contra o prazo de ANTES do update (p_prazo_anterior): mudar o
-- prazo no mesmo update que conclui nao zera o atraso. Prazo sem medida (janela
-- longe demais) sai sem atraso_horas_uteis em vez de travar a conclusao.
-- Sem o kit (ou com o kit antigo, sem p_versao) nao publica nada e devolve null:
-- o sistema segue so com o historico local, como antes. Tarefa que ja NASCE
-- done/cancelled nao publica (o carimbo concluida_em so existe no UPDATE).
-- Origem da tarefa para quem pontua (0.15.1). Tarefa que a pessoa cria para si
-- mesma ('propria') nao da ponto nem penalidade no Task Gifts.
--   regra     -> nasceu de regra (regra_id) ou sem criador (criado_por_id null)
--   propria   -> criado_por_id = responsavel_id (no momento do evento)
--   atribuida -> criada por uma pessoa para outra (ou para a fila do time)
create or replace function public.tarefas_origem(p_regra_id uuid, p_criado_por_id uuid, p_responsavel_id uuid)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_regra_id is not null or p_criado_por_id is null then 'regra'
    when p_criado_por_id = p_responsavel_id then 'propria'
    else 'atribuida'
  end
$$;

-- 0.19.30: eventos_publicar devolve TEXT (o id do outbox ou 'sem_destino_ativo'),
-- nao mais uuid nulo, para o painel distinguir "sem assinante" de "nao publicou".
-- Esta funcao traduz isso no status que o robo e a ponte devolvem ao chamador.
create or replace function public.tarefas_status_publicacao(p_retorno text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_retorno is null then 'sem_destino'
    when p_retorno = 'sem_destino_ativo' then 'sem_destino'
    else 'ok'
  end
$$;

-- O tipo de retorno já foi uuid em banco antigo; `create or replace` não troca
-- tipo de retorno, então a função sai antes (o revoke volta logo abaixo).
drop function if exists public.tarefas_publicar_ponte(public.tarefas, text, timestamptz);
create or replace function public.tarefas_publicar_ponte(
  t public.tarefas,
  p_status_anterior text,
  p_prazo_anterior timestamptz
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_base   jsonb;
  v_ids    jsonb;
  v_chave  text;
  v_prazo  timestamptz;
  v_atraso numeric;
  v_id     text;                       -- eventos_publicar devolve TEXT (id ou 'sem_destino_ativo')
begin
  if p_status_anterior is null or t.status = p_status_anterior
     or not (t.status in ('done', 'cancelled') or p_status_anterior in ('done', 'cancelled')) then
    return null;
  end if;
  if to_regprocedure('public.eventos_publicar(text,text,jsonb,jsonb,text,integer)') is null then
    return null;
  end if;

  v_base := jsonb_build_object(
    'sistema_dono', t.sistema,
    'versao_dono', t.versao,
    'titulo', t.titulo,
    'tipo', t.tipo,
    'origem', public.tarefas_origem(t.regra_id, t.criado_por_id, t.responsavel_id),
    'responsavel_colaborador_id', t.responsavel_id);
  v_ids := jsonb_strip_nulls(jsonb_build_object('tarefa_dono_id', t.id, 'dp_colaborador_id', t.responsavel_id));
  v_chave := 'tarefa:' || t.id || ':v' || t.versao;

  if p_status_anterior in ('done', 'cancelled') then
    v_id := public.eventos_publicar(
      'tarefa.reaberta', t.sistema,
      jsonb_strip_nulls(v_base || jsonb_build_object(
        'prazo', case when isfinite(t.prazo) then t.prazo end,
        'reaberta_em', t.status_mudou_em,
        'status_anterior', p_status_anterior)),
      v_ids, v_chave, 1);
  end if;

  if t.status in ('done', 'cancelled') then
    -- Atraso medido aqui, no dono, na regua de horas uteis; o consumidor nao recalcula.
    v_prazo := coalesce(p_prazo_anterior, t.prazo);
    if not isfinite(v_prazo) then
      v_prazo := null;
    end if;
    begin
      v_atraso := round(public.tarefas_horas_uteis_entre(v_prazo, t.concluida_em), 2);
    exception when sqlstate '22023' then
      v_atraso := null;
    end;
    v_id := public.eventos_publicar(
      case t.status when 'done' then 'tarefa.concluida' else 'tarefa.cancelada' end, t.sistema,
      jsonb_strip_nulls(v_base || jsonb_build_object(
        'prazo', v_prazo,
        'concluida_em', t.concluida_em,
        'atraso_horas_uteis', v_atraso,
        'regra_id', t.regra_id,
        'motivo_cancelamento', case when t.status = 'cancelled' then nullif(btrim(t.motivo_cancelamento), '') end)),
      v_ids, v_chave, 2);
  end if;
  return v_id;
end;
$$;
revoke all on function public.tarefas_publicar_ponte(public.tarefas, text, timestamptz) from public, anon, authenticated;

-- Histórico gravado como dono (o app não escreve em tarefa_eventos direto).
create or replace function public.tarefas_registrar_evento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo text;
begin
  if tg_op = 'INSERT' then
    v_tipo := 'tarefa.criada';
  elsif new.status is distinct from old.status and new.status = 'done' then
    v_tipo := 'tarefa.concluida';
  elsif new.status is distinct from old.status and new.status = 'cancelled' then
    v_tipo := 'tarefa.cancelada';
  else
    v_tipo := 'tarefa.atualizada';
  end if;
  insert into public.tarefa_eventos (tarefa_id, tipo, versao, autor_id, dados)
  values (new.id, v_tipo, new.versao, public.tarefas_meu_colaborador_id(),
          jsonb_strip_nulls(jsonb_build_object(
            'status', new.status, 'responsavel_id', new.responsavel_id, 'prazo', new.prazo,
            -- A-03/A-04/A-06: o histórico do painel mostra a coluna, o motivo da perda,
            -- o resultado e o cronômetro sem ler outra tabela.
            'coluna_id', new.coluna_id,
            'motivo_cancelamento', case when new.status = 'cancelled' then new.motivo_cancelamento end,
            'resultado', case when new.status = 'done' then new.resultado end,
            'cronometro', case when tg_op = 'UPDATE'
                                and (new.cronometro_iniciado_em is null) <> (old.cronometro_iniciado_em is null)
                               then case when new.cronometro_iniciado_em is null then 'pausado' else 'iniciado' end end,
            'tempo_gasto_minutos', case when tg_op = 'UPDATE'
                                         and new.tempo_gasto_minutos is distinct from old.tempo_gasto_minutos
                                        then new.tempo_gasto_minutos end)));
  if tg_op = 'UPDATE' then
    perform public.tarefas_publicar_ponte(new, old.status, old.prazo);
  end if;
  return new;
end;
$$;
revoke all on function public.tarefas_registrar_evento() from public, anon, authenticated;

drop trigger if exists tarefas_antes_de_gravar on public.tarefas;
create trigger tarefas_antes_de_gravar before insert or update on public.tarefas
  for each row execute function public.tarefas_antes_de_gravar();
drop trigger if exists tarefas_registrar_evento on public.tarefas;
create trigger tarefas_registrar_evento after insert or update on public.tarefas
  for each row execute function public.tarefas_registrar_evento();

-- Item obrigatório pendente impede concluir.
create or replace function public.tarefas_conferir_checklist()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Conclusão por evento (o fato já aconteceu lá fora) não é barrada: travar aqui
  -- faria o remetente reenviar para sempre. O checklist vale para quem fecha à mão.
  if coalesce(current_setting('promo_tarefas.via_evento', true), '') = 'sim' then
    return new;
  end if;
  if new.status = 'done' and old.status <> 'done' and exists (
       select 1 from public.tarefa_checklist c
        where c.tarefa_id = new.id and c.obrigatorio and not c.feito) then
    raise exception 'tarefa % tem item obrigatório pendente no checklist', new.id
      using errcode = 'P0001', hint = 'checklist_obrigatorio';
  end if;
  return new;
end;
$$;
revoke all on function public.tarefas_conferir_checklist() from public, anon, authenticated;
drop trigger if exists tarefas_conferir_checklist on public.tarefas;
create trigger tarefas_conferir_checklist before update on public.tarefas
  for each row execute function public.tarefas_conferir_checklist();

-- Fechamento (A-04 e A-06), na tela, na API, na regra e no robô:
--   - cancelar exige motivo da lista FECHADA do quadro (a própria, ou a padrão
--     quando o quadro não tem lista ou a tarefa não tem quadro):
--     motivo_cancelamento_obrigatorio (vazio) / motivo_cancelamento_invalido (fora da lista).
--     O motivo é gravado com a grafia da lista. Reabrir limpa o motivo.
--   - concluir exige resultado quando o quadro manda (exigir_resultado; padrão
--     'regra' = tarefa de regra exige, a própria não): resultado_obrigatorio.
--     Conclusão pelo evento grava o resultado sozinha (tarefas_processar_evento).
--   - concluir ou cancelar pausa o cronômetro e soma o tempo.
-- SECURITY DEFINER para ler a lista e o quadro que a RLS pode esconder de quem fecha.
create or replace function public.tarefas_conferir_fechamento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_motivo text;
  v_exigir text;
begin
  if new.status = 'cancelled' and (tg_op = 'INSERT' or old.status is distinct from 'cancelled') then
    if length(btrim(coalesce(new.motivo_cancelamento, ''))) = 0 then
      raise exception 'tarefa % só cancela com motivo', new.id
        using errcode = 'P0001', hint = 'motivo_cancelamento_obrigatorio';
    end if;
    select m.motivo into v_motivo
      from public.tarefa_motivos_cancelamento m
     where m.ativo
       and lower(btrim(m.motivo)) = lower(btrim(new.motivo_cancelamento))
       and m.quadro_id is not distinct from (
             case when new.quadro_id is not null and exists (
                    select 1 from public.tarefa_motivos_cancelamento p
                     where p.quadro_id = new.quadro_id and p.ativo)
                  then new.quadro_id end);
    if v_motivo is null then
      raise exception 'motivo "%" não está na lista do quadro', new.motivo_cancelamento
        using errcode = 'P0001', hint = 'motivo_cancelamento_invalido';
    end if;
    new.motivo_cancelamento := v_motivo;
  elsif new.status <> 'cancelled' and tg_op = 'UPDATE' and old.status = 'cancelled' then
    new.motivo_cancelamento := null;
  end if;

  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done')
     and length(btrim(coalesce(new.resultado, ''))) = 0 then
    select q.exigir_resultado into v_exigir from public.tarefa_quadros q where q.id = new.quadro_id;
    v_exigir := coalesce(v_exigir, 'regra');
    if v_exigir = 'sempre' or (v_exigir = 'regra' and new.regra_id is not null) then
      raise exception 'tarefa % só conclui com o resultado escrito', new.id
        using errcode = 'P0001', hint = 'resultado_obrigatorio';
    end if;
  end if;

  if new.status in ('done', 'cancelled') and new.cronometro_iniciado_em is not null then
    new.tempo_gasto_minutos := new.tempo_gasto_minutos
      + greatest(0, round(extract(epoch from (now() - new.cronometro_iniciado_em)) / 60))::int;
    new.cronometro_iniciado_em := null;
  end if;
  return new;
end;
$$;
revoke all on function public.tarefas_conferir_fechamento() from public, anon, authenticated;
drop trigger if exists tarefas_conferir_fechamento on public.tarefas;
create trigger tarefas_conferir_fechamento before insert or update on public.tarefas
  for each row execute function public.tarefas_conferir_fechamento();

-- Coluna da tarefa: reposição, coerência (A-02) e limites (A-05), na tela, na API,
-- na regra e no robô. SECURITY DEFINER porque conta cartões que a RLS esconde de
-- quem move (a coluna enche com cartões de todo o time) e lê a configuração de
-- quadros que a pessoa não vê. É função de gatilho: o Postgres não deixa chamá-la
-- fora do gatilho, então quem chega aqui já passou pela RLS da própria tarefa.
--   1. reposição: UPDATE que muda só o status (concluir pela lista, a API, a regra
--      que fecha por evento) leva o cartão para a 1ª coluna ativa do MESMO quadro
--      com o status novo; sem coluna assim, o cartão sai da coluna (coluna_id nulo).
--   2. coerência: a coluna tem o status da tarefa e é do quadro dela (coluna_incoerente).
--   3. coluna_cheia: entrar (INSERT ou troca de coluna_id) numa coluna com
--      limite_cartoes que já tem esse número de cartões. Coluna de done/cancelled
--      não enche (é histórico). Reordenar dentro da coluna não conta.
--   4. limite_por_pessoa: o quadro com limite_por_pessoa recusa o responsável que
--      PUXA (UPDATE para 'doing', troca de responsável ou de quadro) o cartão a mais
--      em 'doing' NAQUELE quadro. A tarefa que a regra já cria em 'doing' não é
--      barrada: quem puxa trabalho é a pessoa, não o evento.
-- As contagens rodam com trava de transação por coluna e por (quadro, pessoa):
-- dois cartões entrando ao mesmo tempo não passam juntos pelo último lugar.
create or replace function public.tarefas_conferir_coluna()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.tarefa_colunas%rowtype;
  v_quadro uuid;
  v_limite int;
  v_n int;
begin
  if tg_op = 'UPDATE' and new.coluna_id is not null and new.coluna_id is not distinct from old.coluna_id
     and new.status is distinct from old.status then
    select * into c from public.tarefa_colunas where id = new.coluna_id;
    if found and c.status <> new.status then
      new.coluna_id := (select c2.id from public.tarefa_colunas c2
                         where c2.quadro_id = c.quadro_id and c2.ativo and c2.status = new.status
                         order by c2.posicao, c2.nome, c2.id limit 1);
    end if;
  end if;

  if new.coluna_id is not null then
    select * into c from public.tarefa_colunas where id = new.coluna_id;
    if not found or c.status <> new.status or (new.quadro_id is not null and c.quadro_id <> new.quadro_id) then
      raise exception 'coluna % nao pertence ao quadro % ou tem status diferente de %',
        new.coluna_id, new.quadro_id, new.status
        using errcode = 'P0001', hint = 'coluna_incoerente';
    end if;
    if (tg_op = 'INSERT' or new.coluna_id is distinct from old.coluna_id)
       and c.limite_cartoes is not null and c.status not in ('done', 'cancelled') then
      perform pg_advisory_xact_lock(hashtextextended('promo_tarefas:coluna:' || new.coluna_id::text, 0));
      select count(*) into v_n from public.tarefas t where t.coluna_id = new.coluna_id and t.id <> new.id;
      if v_n >= c.limite_cartoes then
        raise exception 'coluna % (%) cheia: % de % cartoes', c.nome, new.coluna_id, v_n, c.limite_cartoes
          using errcode = 'P0001', hint = 'coluna_cheia';
      end if;
    end if;
    new.coluna_retida_id := null;                  -- o cartão retido entrou numa coluna
  end if;

  v_quadro := coalesce(new.quadro_id, c.quadro_id);
  if tg_op = 'UPDATE' and new.status = 'doing' and new.responsavel_id is not null and v_quadro is not null
     and (old.status <> 'doing' or new.responsavel_id is distinct from old.responsavel_id
          or new.quadro_id is distinct from old.quadro_id) then
    select q.limite_por_pessoa into v_limite from public.tarefa_quadros q where q.id = v_quadro;
    if v_limite is not null then
      perform pg_advisory_xact_lock(
        hashtextextended('promo_tarefas:pessoa:' || v_quadro::text || ':' || new.responsavel_id::text, 0));
      select count(*) into v_n
        from public.tarefas t
       where t.id <> new.id and t.status = 'doing' and t.responsavel_id = new.responsavel_id
         and (t.quadro_id = v_quadro
              or t.coluna_id in (select c3.id from public.tarefa_colunas c3 where c3.quadro_id = v_quadro));
      if v_n >= v_limite then
        raise exception 'responsavel % ja tem % de % cartoes em andamento no quadro %',
          new.responsavel_id, v_n, v_limite, v_quadro
          using errcode = 'P0001', hint = 'limite_por_pessoa';
      end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.tarefas_conferir_coluna() from public, anon, authenticated;
drop trigger if exists tarefas_conferir_coluna on public.tarefas;
create trigger tarefas_conferir_coluna before insert or update on public.tarefas
  for each row execute function public.tarefas_conferir_coluna();

-- -----------------------------------------------------------------------------
-- 5.1 Penalidade diaria por atraso (0.15.0): tarefa.atrasada v1
-- -----------------------------------------------------------------------------
-- Uma vez por dia UTIL, cada tarefa aberta (status fora de done/cancelled) com
-- prazo vencido vira um evento tarefa.atrasada para quem pontua tirar pontos
-- naquele dia. Fim de semana e feriado do espelho nao publicam nada.
--   chave  tarefa:{id}:atraso:{AAAA-MM-DD}  -> rodar 2x no mesmo dia nao duplica
--   dia                 00:00 (America/Sao_Paulo) do dia apurado
--   dias_uteis_atraso   dias uteis D, ate o dia apurado inclusive, cuja abertura
--                       (D 08:00) ja e depois do prazo. Sobe 1 por dia util e so
--                       publica quando da 1 ou mais: prazo vencido antes das 08:00
--                       conta o proprio dia; vencido depois das 08:00 (mesmo antes
--                       da hora da varredura) so comeca no dia util seguinte, com 1.
--   atraso_horas_uteis  tarefas_horas_uteis_entre(prazo, p_agora), 2 casas
-- Devolve quantos eventos NOVOS publicou. Sem o kit de eventos, ou sem destino
-- ativo que assine tarefa.atrasada, devolve 0. Cada tarefa e apurada no proprio
-- bloco: uma linha que falha (ex.: prazo longe demais) e pulada com aviso e nao
-- derruba a penalidade das outras.
create or replace function public.tarefas_varrer_atrasos(p_agora timestamptz default now())
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_fuso  constant text := 'America/Sao_Paulo';
  c_abre  constant interval := interval '8 hours';   -- 08:00
  v_hoje  date;
  v_dia   timestamptz;
  v_chave text;
  v_dias  int;
  v_horas numeric;
  v_id    text;                        -- id do outbox ou 'sem_destino_ativo'
  v_n     int := 0;
  t       public.tarefas%rowtype;
begin
  if p_agora is null then
    raise exception 'varrer_atrasos_sem_data' using errcode = '22023';
  end if;
  if to_regprocedure('public.eventos_publicar(text,text,jsonb,jsonb,text,integer)') is null then
    return 0;
  end if;
  -- Ninguem assina tarefa.atrasada: nao publica. Sem isto cada tarefa atrasada
  -- viraria 1 linha por dia em evento_publicacao_falha (sem_destino).
  if not exists (select 1 from public.evento_destinos d
                  where d.ativo and ('tarefa.atrasada' = any (d.tipos) or '*' = any (d.tipos))) then
    return 0;
  end if;
  v_hoje := (p_agora at time zone c_fuso)::date;
  if not public.tarefas_eh_dia_util(v_hoje) then
    return 0;
  end if;
  v_dia := v_hoje::timestamp at time zone c_fuso;

  for t in
    select * from public.tarefas
     where status not in ('done', 'cancelled') and prazo is not null and isfinite(prazo) and prazo < p_agora
     order by prazo, id
  loop
    v_chave := 'tarefa:' || t.id || ':atraso:' || to_char(v_hoje, 'YYYY-MM-DD');
    -- Ja publicado hoje: eventos_publicar devolveria o mesmo id; aqui so conta o novo.
    continue when exists (select 1 from public.outbox o where o.tipo = 'tarefa.atrasada' and o.chave_unica = v_chave);

    begin
      -- Primeiro as horas: levanta 22023 se o prazo e longe demais, antes do laco por dia.
      v_horas := round(public.tarefas_horas_uteis_entre(t.prazo, p_agora), 2);
      select count(*) into v_dias
        from generate_series((t.prazo at time zone c_fuso)::date, v_hoje, interval '1 day') as d
       where d::date + c_abre > (t.prazo at time zone c_fuso)
         and public.tarefas_eh_dia_util(d::date);
      continue when v_dias < 1;     -- venceu hoje depois da abertura: conta a partir de amanha

      v_id := public.eventos_publicar(
        'tarefa.atrasada', t.sistema,
        jsonb_strip_nulls(jsonb_build_object(
          'sistema_dono', t.sistema,
          'versao_dono', t.versao,
          'titulo', t.titulo,
          'tipo', t.tipo,
          'prazo', t.prazo,
          'dia', v_dia,
          'dias_uteis_atraso', v_dias,
          'atraso_horas_uteis', v_horas,
          'origem', public.tarefas_origem(t.regra_id, t.criado_por_id, t.responsavel_id),
          'responsavel_colaborador_id', t.responsavel_id)),
        jsonb_strip_nulls(jsonb_build_object('tarefa_dono_id', t.id, 'dp_colaborador_id', t.responsavel_id)),
        v_chave,
        1);
      if v_id is not null and v_id <> 'sem_destino_ativo' then
        v_n := v_n + 1;
      end if;
    exception when others then
      raise warning 'promo-tarefas: atraso da tarefa % nao publicado: %', t.id, sqlerrm;
    end;
  end loop;
  return v_n;
end;
$$;
revoke all on function public.tarefas_varrer_atrasos(timestamptz) from public, anon, authenticated;
grant execute on function public.tarefas_varrer_atrasos(timestamptz) to service_role;

-- Agenda: 11:15 UTC de seg a sex = 08:15 em Brasilia, logo depois da abertura do
-- expediente (feriado a propria funcao pula). So se o pg_cron existir; sem ele,
-- nada e agendado e quem quiser chama tarefas_varrer_atrasos() por outro cron.
-- cron.schedule com nome substitui o job de mesmo nome (reaplicavel).
-- Com pg_cron presente, erro ao agendar DERRUBA a migration (E093): antes virava
-- aviso e o motor ficava parado calado. Consulta: promo_tarefas_agenda_saude().
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('promo-tarefas-varrer-atrasos', '15 11 * * 1-5', 'select public.tarefas_varrer_atrasos()');
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 5.2 Quem recebe a tarefa: papel, chefe imediato, rodízio e carteira (A-08..A-10)
-- -----------------------------------------------------------------------------
-- A regra (e o robô, A-20) aponta para um PAPEL, nunca para uma pessoa: quem sai
-- de férias ou muda de cargo deixa de receber, e a próxima tarefa vai para quem
-- ocupa o papel (DIV-AU03). `regras_tarefa.responsavel`:
--   {"tipo":"fixo","colaborador_id":"..."} | {"tipo":"campo","campo":"..."} | {"tipo":"fila"}  (como antes)
--   {"tipo":"papel","papel":"analista_financeiro"
--      [,"do_time":true | "departamento_id":"..."] [,"sistema":"..."] [,"criterio":"vez"|"menor_carga"]}
--   {"tipo":"chefe_imediato"[,"campo":"dp_colaborador_id"]}   chefe de quem está no campo
--                                                              (no robô: do responsável atual)
--   {"tipo":"rodizio"[,"time_id":"..."][,"papel":"..."][,"criterio":"vez"|"menor_carga"]}
--   {"tipo":"carteira"[,"campo_empresa":"singu_empresa_id"]}  vendedor dono da empresa no Singu
-- Quem OCUPA um papel: colaborador disponível (tarefas_disponivel) com o cargo do
-- DP igual ao papel (acesso_usuario.cargo_id, eventos colaborador.*) OU com o papel
-- provisionado (acesso_papeis, eventos acesso.provisionar/revogar). Papel com mais
-- de um ocupante reveza entre eles. Papel vago: a tarefa fica na fila do time e
-- abre UMA tarefa "Papel X sem ocupante" para o coordenador do time, que fecha
-- sozinha quando o papel ganha ocupante.
-- O que é decisão do dono fica em tarefa_config (nunca no código): o papel do
-- coordenador e o prazo da tarefa de papel vago; o de-para dos departamentos do DP
-- para os times fica em tarefa_times_dp.

-- 0.19.30: `acesso_papeis` NAO nasce mais aqui — o dono e o promo-acessos
-- (sql/promo_acessos_modelo.sql). Duas copias da mesma tabela divergiram em
-- producao (uma com valido_ate, outra sem); a guarda do topo ja exige a tabela
-- irma, esta confere a de papeis.
do $$
begin
  if to_regclass('public.acesso_papeis') is null then
    raise exception 'ERRO acesso_papeis_ausente'
      using hint = 'aplique antes a copia de promo_acessos_modelo.sql (dono de acesso_papeis)';
  end if;
end
$$;

-- De-para do departamento do DP V3 (departamentos.id ou o nome em minúsculas) para
-- o time_id dos quadros e regras ('financeiro', 'compras'...). Configuração da TI
-- (decisão do dono sobre a taxonomia); sem linha aqui o evento colaborador.* não
-- troca o departamento que a TI carregou.
create table if not exists public.tarefa_times_dp (
  dp_departamento text primary key check (length(btrim(dp_departamento)) > 0),
  time_id         text not null check (length(btrim(time_id)) > 0),
  atualizado_em   timestamptz not null default now()
);

-- Configuração do motor que depende de decisão do dono. Valor em JSON.
create table if not exists public.tarefa_config (
  chave         text primary key check (chave ~ '^[a-z0-9_]+$'),
  valor         jsonb not null,
  descricao     text,
  atualizado_em timestamptz not null default now()
);
insert into public.tarefa_config (chave, valor, descricao) values
  ('papel_coordenador', '"coordenador"'::jsonb,
   'Papel (cargo do DP ou perfil do promo-acessos) do coordenador do time dono do quadro: recebe "Papel X sem ocupante" e "Tratar robô parado". Proposta do plano 200; o dono confirma o nome.'),
  ('papel_vago_sla_horas_uteis', '4'::jsonb,
   'Prazo, em horas úteis, da tarefa "Papel X sem ocupante". Proposta do plano 200 (A-08).')
on conflict (chave) do nothing;

-- Posição do rodízio (A-09): o último que recebeu em cada fila. Lida com trava de
-- linha (FOR UPDATE): dois eventos ao mesmo tempo nunca caem na mesma pessoa na mesma vez.
create table if not exists public.tarefa_rodizio_posicao (
  chave                 text primary key,               -- 'time:<time_id>[:<papel>]' | 'papel:<papel>:<escopo>'
  ultimo_colaborador_id uuid,
  atualizado_em         timestamptz not null default now()
);

-- Carteira (A-10): espelho local do dono da empresa no Singu V2, alimentado só pelo
-- evento singu.carteira.transferida. Nenhuma regra nem robô escreve aqui (trava-K2):
-- o vendedor só muda pelo Singu. vendedor nulo = empresa sem dono (vai para a fila).
create table if not exists public.tarefa_carteira (
  singu_empresa_id        text primary key,
  vendedor_colaborador_id uuid,
  transferida_em          timestamptz not null,
  origem_evento_id        uuid,
  atualizado_em           timestamptz not null default now()
);

-- Papel vago (A-08): uma tarefa aberta por papel e escopo; fecha quando o papel ganha ocupante.
create table if not exists public.tarefa_papeis_vagos (
  tarefa_id  uuid primary key references public.tarefas(id),
  papel      text not null,
  escopo     text not null,                               -- departamento do papel; '*' = qualquer
  sistema    text,                                        -- filtro de sistema do papel; null = qualquer
  aberta_em  timestamptz not null default now(),
  fechada_em timestamptz
);
create unique index if not exists tarefa_papeis_vagos_aberta_uidx
  on public.tarefa_papeis_vagos (papel, escopo) where fechada_em is null;

-- Ferias (0.23.0): espelho do periodo marcado no DP V3, alimentado por ferias.*. A
-- pessoa fica indisponivel pela DATA, nao pela situacao do cadastro: o DP nao muda
-- colaboradores.status quando as ferias comecam, e um colaborador.atualizado no meio
-- delas (troca de telefone) diria 'ativo'. Um colaborador pode ter varios periodos.
create table if not exists public.tarefa_ferias (
  dp_ferias_id   text primary key,
  colaborador_id uuid not null,
  inicio         date not null,
  fim            date not null,
  situacao       text not null check (situacao in ('marcada', 'encerrada', 'cancelada')),
  ocorrido_em    timestamptz not null,                    -- do evento: o mais velho nao desfaz o novo
  atualizado_em  timestamptz not null default now(),
  check (fim >= inicio)
);
create index if not exists tarefa_ferias_colaborador_idx
  on public.tarefa_ferias (colaborador_id, inicio, fim) where situacao = 'marcada';

alter table public.tarefa_ferias          enable row level security;
revoke all on public.tarefa_ferias from anon, authenticated;
grant all on public.tarefa_ferias to service_role;
-- Sem policy: ferias de colega nao e dado de tela; so o servidor e as funcoes do dono leem.
alter table public.tarefa_times_dp        enable row level security;
alter table public.tarefa_config          enable row level security;
alter table public.tarefa_rodizio_posicao enable row level security;
alter table public.tarefa_carteira        enable row level security;
alter table public.tarefa_papeis_vagos    enable row level security;
revoke all on public.tarefa_times_dp, public.tarefa_config,
              public.tarefa_rodizio_posicao, public.tarefa_carteira, public.tarefa_papeis_vagos
  from anon, authenticated;
grant all on public.tarefa_times_dp, public.tarefa_config,
             public.tarefa_rodizio_posicao, public.tarefa_carteira, public.tarefa_papeis_vagos
  to service_role;
-- O colaborador vê os próprios papéis; a configuração e o de-para, qualquer
-- colaborador ativo (não é dado de ninguém). Rodízio, carteira e vagas: só o
-- servidor (a carteira diz quem é dono de qual cliente; o resolvedor lê como dono).
grant select on public.tarefa_times_dp, public.tarefa_config to authenticated;
drop policy if exists tarefa_times_dp_ler on public.tarefa_times_dp;
create policy tarefa_times_dp_ler on public.tarefa_times_dp
  for select to authenticated using (public.tarefas_meu_colaborador_id() is not null);
drop policy if exists tarefa_config_ler on public.tarefa_config;
create policy tarefa_config_ler on public.tarefa_config
  for select to authenticated using (public.tarefas_meu_colaborador_id() is not null);
-- tarefa_rodizio_posicao, tarefa_carteira, tarefa_papeis_vagos: sem policy para
-- authenticated/anon (só service_role e as funções do dono).

create or replace function public.tarefas_config(p_chave text, p_padrao jsonb)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select c.valor from public.tarefa_config c where c.chave = p_chave), p_padrao)
$$;

-- Disponível para receber tarefa: conta ativa e no prazo, situação do DP fora de
-- férias, afastado e desligado E hoje fora de um período de férias marcado (0.23.0).
create or replace function public.tarefas_disponivel(p_colaborador_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select u.ativo and (u.valido_ate is null or u.valido_ate > now())
           and coalesce(u.situacao, 'ativo') not in ('ferias', 'afastado', 'desligado')
           and not exists (select 1 from public.tarefa_ferias f
                            where f.colaborador_id = p_colaborador_id and f.situacao = 'marcada'
                              and (now() at time zone 'America/Sao_Paulo')::date between f.inicio and f.fim)
      from public.acesso_usuario u
       where coalesce(u.dp_colaborador_id, u.colaborador_id) = p_colaborador_id), false)
$$;

-- Ocupantes disponíveis de um papel (null = qualquer papel) num departamento
-- (null = qualquer), em ordem estável.
create or replace function public.tarefas_ocupantes(p_papel text, p_departamento text default null, p_sistema text default null)
returns uuid[]
language sql
stable
security definer
set search_path = ''
as $$
  -- `coalesce`: a linha do DP sempre tem os dois; a da TI pode ter so um.
  select coalesce(array_agg(coalesce(u.dp_colaborador_id, u.colaborador_id)
                            order by coalesce(u.dp_colaborador_id, u.colaborador_id)), '{}'::uuid[])
    from public.acesso_usuario u
   where public.tarefas_disponivel(coalesce(u.dp_colaborador_id, u.colaborador_id))
     and (p_departamento is null or u.departamento_id = p_departamento)
     and (p_papel is null
          or u.cargo_id = p_papel
          or exists (select 1 from public.acesso_papeis ap
                      where ap.colaborador_id = coalesce(u.dp_colaborador_id, u.colaborador_id)
                        and ap.papel = p_papel and ap.ativo
                        and (ap.desde is null or ap.desde <= now())
                        and (ap.valido_ate is null or ap.valido_ate > now())
                        and (p_sistema is null or ap.sistema = p_sistema)))
$$;

-- Rodízio (A-09): escolhe o próximo da fila `p_chave` entre `p_membros`.
--   'vez' (padrão)  o primeiro depois do último que recebeu (em ordem de id), dando a volta;
--   'menor_carga'   quem tem menos tarefas abertas no quadro (sem quadro: no time); empate vai pela vez.
-- A linha da posição fica travada até o fim da transação: o segundo evento simultâneo
-- espera e lê a posição já andada.
create or replace function public.tarefas_rodizio_escolher(
  p_chave text, p_membros uuid[], p_criterio text, p_quadro_id uuid, p_time_id text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ultimo uuid;
  v_escolhido uuid;
begin
  if coalesce(cardinality(p_membros), 0) = 0 then
    return null;
  end if;
  insert into public.tarefa_rodizio_posicao (chave) values (p_chave) on conflict (chave) do nothing;
  select r.ultimo_colaborador_id into v_ultimo
    from public.tarefa_rodizio_posicao r where r.chave = p_chave for update;
  select m.id into v_escolhido
    from unnest(p_membros) as m(id)
   order by case when p_criterio = 'menor_carga' then
              (select count(*) from public.tarefas t
                where t.responsavel_id = m.id and t.status not in ('done', 'cancelled')
                  and case when p_quadro_id is not null then t.quadro_id = p_quadro_id
                           else t.time_id is not distinct from p_time_id end)
            else 0 end,
            (v_ultimo is not null and m.id <= v_ultimo),
            m.id
   limit 1;
  update public.tarefa_rodizio_posicao
     set ultimo_colaborador_id = v_escolhido, atualizado_em = now()
   where chave = p_chave;
  return v_escolhido;
end;
$$;

-- O responsável que a regra (ou o robô) pede, resolvido agora. Devolve
-- {colaborador_id, origem[, motivo][, papel_vago, escopo, sistema_papel]}; colaborador_id
-- nulo = fila do time. p_base = de quem é o chefe quando o chefe_imediato não traz
-- campo (no robô, o responsável atual). Tipo desconhecido segue como antes: fila.
create or replace function public.tarefas_resolver_responsavel(
  p_resp jsonb, p_dados jsonb, p_time_id text, p_quadro_id uuid default null, p_base uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo    text := coalesce(p_resp->>'tipo', 'fila');
  v_id      uuid;
  v_membros uuid[];
  v_dep     text;
  v_papel   text;
  v_base    uuid;
  v_empresa text;
  v_dist    text;
begin
  if v_tipo = 'fixo' then
    return jsonb_build_object('colaborador_id', nullif(p_resp->>'colaborador_id', '')::uuid, 'origem', 'fixo');
  elsif v_tipo = 'campo' then
    return jsonb_build_object('colaborador_id',
      nullif(public.tarefas_valor(p_dados, p_resp->>'campo') #>> '{}', '')::uuid, 'origem', 'campo');

  elsif v_tipo = 'papel' then
    v_papel := nullif(btrim(p_resp->>'papel'), '');
    v_dep := case when coalesce((p_resp->>'do_time')::boolean, false) then p_time_id
                  else nullif(p_resp->>'departamento_id', '') end;
    v_membros := public.tarefas_ocupantes(v_papel, v_dep, nullif(p_resp->>'sistema', ''));
    if v_papel is null or cardinality(v_membros) = 0 then
      return jsonb_strip_nulls(jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'papel_vago',
        'papel_vago', v_papel, 'escopo', coalesce(v_dep, '*'), 'sistema_papel', nullif(p_resp->>'sistema', '')));
    end if;
    v_id := case when cardinality(v_membros) = 1 then v_membros[1]
                 else public.tarefas_rodizio_escolher('papel:' || v_papel || ':' || coalesce(v_dep, '*'),
                                                       v_membros, p_resp->>'criterio', p_quadro_id, p_time_id) end;
    return jsonb_build_object('colaborador_id', v_id, 'origem', 'papel');

  elsif v_tipo = 'chefe_imediato' then
    v_base := coalesce(case when p_resp ? 'campo'
                            then nullif(public.tarefas_valor(p_dados, p_resp->>'campo') #>> '{}', '')::uuid end,
                       p_base);
    select u.chefe_id into v_id from public.acesso_usuario u
     where coalesce(u.dp_colaborador_id, u.colaborador_id) = v_base;
    if v_id is null or not public.tarefas_disponivel(v_id) then
      return jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'sem_chefe');
    end if;
    return jsonb_build_object('colaborador_id', v_id, 'origem', 'chefe_imediato');

  elsif v_tipo = 'rodizio' then
    v_dep := coalesce(nullif(p_resp->>'time_id', ''), p_time_id);
    v_papel := nullif(btrim(p_resp->>'papel'), '');
    if v_dep is null then
      return jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'rodizio_sem_time');
    end if;
    v_id := public.tarefas_rodizio_escolher('time:' || v_dep || coalesce(':' || v_papel, ''),
                                            public.tarefas_ocupantes(v_papel, v_dep, null),
                                            p_resp->>'criterio', p_quadro_id, v_dep);
    if v_id is null then
      return jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'time_sem_membro');
    end if;
    return jsonb_build_object('colaborador_id', v_id, 'origem', 'rodizio');

  elsif v_tipo = 'carteira' then
    v_empresa := nullif(public.tarefas_valor(p_dados, coalesce(nullif(p_resp->>'campo_empresa', ''), 'singu_empresa_id')) #>> '{}', '');
    select k.vendedor_colaborador_id into v_id from public.tarefa_carteira k where k.singu_empresa_id = v_empresa;
    if v_id is null then
      return jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'empresa_sem_dono');
    end if;
    if not public.tarefas_disponivel(v_id) then
      return jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'vendedor_indisponivel');
    end if;
    return jsonb_build_object('colaborador_id', v_id, 'origem', 'carteira');

  elsif v_tipo = 'fila' then
    select q.distribuicao into v_dist from public.tarefa_quadros q where q.id = p_quadro_id;
    if v_dist in ('rodizio', 'menor_carga') then
      return public.tarefas_resolver_responsavel(
        jsonb_build_object('tipo', 'rodizio', 'criterio', case when v_dist = 'menor_carga' then 'menor_carga' else 'vez' end),
        p_dados, p_time_id, p_quadro_id, p_base);
    end if;
    return jsonb_build_object('colaborador_id', null, 'origem', 'fila');
  end if;
  return jsonb_build_object('colaborador_id', null, 'origem', 'fila', 'motivo', 'tipo_desconhecido');
end;
$$;

-- O responsável que se grava é conferido ao gravar a regra (e o robô): tipo
-- conhecido e o que cada tipo exige. not valid: regra antiga não barra a reaplicação.
create or replace function public.tarefas_responsavel_valido(p_resp jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_resp) = 'object'
     and case coalesce(p_resp->>'tipo', '')
           when 'fila' then true
           when 'fixo' then coalesce(p_resp->>'colaborador_id', '') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
           when 'campo' then length(btrim(coalesce(p_resp->>'campo', ''))) > 0
           when 'papel' then length(btrim(coalesce(p_resp->>'papel', ''))) > 0
           when 'chefe_imediato' then true
           when 'rodizio' then true
           when 'carteira' then true
           else false
         end
     and coalesce(p_resp->>'criterio', 'vez') in ('vez', 'menor_carga')
$$;
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.regras_tarefa'::regclass and conname = 'regras_tarefa_responsavel_valido') then
    alter table public.regras_tarefa add constraint regras_tarefa_responsavel_valido
      check (public.tarefas_responsavel_valido(responsavel)) not valid;
  end if;
end $$;

-- Papel vago (A-08): abre (uma só) "Papel X sem ocupante: definir responsável" para
-- o coordenador do time (tarefa_config.papel_coordenador). Coordenador também vago
-- (ou é o próprio papel vago) = fila do time, sem abrir outra vaga em cascata.
create or replace function public.tarefas_abrir_papel_vago(
  p_papel text, p_escopo text, p_sistema_papel text, p_sistema text, p_time_id text, p_evento_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id     uuid;
  v_coord  text := public.tarefas_config('papel_coordenador', '"coordenador"'::jsonb) #>> '{}';
  v_sla    numeric := (public.tarefas_config('papel_vago_sla_horas_uteis', '4'::jsonb) #>> '{}')::numeric;
  v_resp   jsonb := '{}'::jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('promo_tarefas:papel_vago:' || p_escopo || ':' || p_papel, 0));
  -- Vaga cuja tarefa alguém já fechou (cancelou) não segura a próxima.
  update public.tarefa_papeis_vagos pv set fechada_em = now()
   where pv.papel = p_papel and pv.escopo = p_escopo and pv.fechada_em is null
     and exists (select 1 from public.tarefas t where t.id = pv.tarefa_id and t.status in ('done', 'cancelled'));
  select pv.tarefa_id into v_id from public.tarefa_papeis_vagos pv
   where pv.papel = p_papel and pv.escopo = p_escopo and pv.fechada_em is null;
  if v_id is not null then
    return v_id;
  end if;

  if v_coord is not null and v_coord <> p_papel then
    v_resp := public.tarefas_resolver_responsavel(
      jsonb_build_object('tipo', 'papel', 'papel', v_coord, 'departamento_id', p_time_id), '{}'::jsonb, p_time_id);
  end if;
  insert into public.tarefas (
    sistema, tipo, titulo, descricao, responsavel_id, responsavel_origem, time_id, status, prioridade,
    prazo, sla_horas_uteis, origem_evento_id, conclusao, evento_conclusao, chave_idempotencia
  ) values (
    p_sistema, 'papel_vago',
    'Papel ' || p_papel || ' sem ocupante: definir responsável',
    'Uma regra ou robô pediu o papel ' || p_papel
      || case when p_escopo <> '*' then ' do time ' || p_escopo else '' end
      || ' e ninguém disponível o ocupa. A tarefa ficou na fila do time. Esta fecha sozinha quando o papel'
      || ' ganhar ocupante (acesso.provisionar ou colaborador.atualizado).',
    nullif(v_resp->>'colaborador_id', '')::uuid,
    case when v_resp ? 'colaborador_id' and v_resp->>'colaborador_id' is not null then 'papel' else 'fila' end,
    p_time_id, 'todo', 'high',
    public.tarefas_prazo_horas_uteis(now(), v_sla), v_sla, p_evento_id,
    'por_evento', 'acesso.provisionar',
    'papel_vago:' || p_escopo || ':' || p_papel || ':' || coalesce(p_evento_id::text, gen_random_uuid()::text)
  )
  on conflict (chave_idempotencia) where chave_idempotencia is not null do nothing
  returning id into v_id;
  if v_id is not null then
    insert into public.tarefa_papeis_vagos (tarefa_id, papel, escopo, sistema) values (v_id, p_papel, p_escopo, p_sistema_papel);
  end if;
  return v_id;
end;
$$;

-- Fecha as tarefas de papel vago cujo papel já tem ocupante (depois de um
-- colaborador.* ou acesso.*). Conclusão pelo evento: grava o resultado sozinha.
create or replace function public.tarefas_fechar_papeis_preenchidos(p_tipo text)
returns uuid[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
  v_fechadas uuid[] := '{}';
begin
  for v in select pv.* from public.tarefa_papeis_vagos pv where pv.fechada_em is null order by pv.aberta_em loop
    continue when cardinality(public.tarefas_ocupantes(v.papel, nullif(v.escopo, '*'), v.sistema)) = 0;
    perform set_config('promo_tarefas.via_evento', 'sim', true);
    update public.tarefas t
       set status = 'done',
           resultado = coalesce(nullif(btrim(t.resultado), ''), 'Papel ' || v.papel || ' ganhou ocupante (evento ' || p_tipo || ')')
     where t.id = v.tarefa_id and t.status not in ('done', 'cancelled');
    perform set_config('promo_tarefas.via_evento', '', true);
    update public.tarefa_papeis_vagos set fechada_em = now() where tarefa_id = v.tarefa_id;
    v_fechadas := v_fechadas || v.tarefa_id;
  end loop;
  return v_fechadas;
end;
$$;

-- colaborador.criado | atualizado | cargo.alterado | desligado (DP V3) -> acesso_usuario.
-- Cargo e chefe vêm como o DP mandou (nulo = não casado). Departamento: pelo de-para
-- tarefa_times_dp; sem de-para, fica o que a TI carregou (colaborador novo fica com o
-- id do DP).
-- 0.23.0: `colaborador.cargo.alterado` (o DP manda este NO LUGAR do atualizado quando
-- cargo ou departamento muda) entra pelo mesmo caminho, e o de-para passa a gravar
-- também `time_id`, que é a coluna que a fila do time compara (tarefas_pode): sem ela
-- a pessoa trocava de time e continuava vendo a fila do antigo. Departamento que mudou
-- e não tem de-para tira a pessoa do time antigo (aviso departamento_sem_de_para).
-- auth_user_id (o login deste sistema) nunca vem do DP. Evento mais velho que o último
-- aplicado (atualizado_em) é ignorado: colaborador.atualizado não tem chave de negócio.
-- E027 §1/§2: a pessoa do DP é `dp_colaborador_id`; `chefe_id` recebe a PESSOA que o
-- DP manda, direto, porque a coluna e `references acesso_usuario(colaborador_id)`.
create or replace function public.tarefas_aplicar_colaborador(p_tipo text, p_dados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  u        public.acesso_usuario%rowtype;
  v_achou  boolean;
  v_id     uuid := coalesce(nullif(p_dados->>'colaborador_id', ''), nullif(p_dados->>'dp_colaborador_id', ''))::uuid;
  v_em     timestamptz := nullif(p_dados->>'atualizado_em', '')::timestamptz;
  v_time   text;
  v_dep    text;
  v_cargo  text;
  v_chefe  uuid;
  -- Só o cargo.alterado traz o anterior; nos outros não há como saber se mudou.
  v_mudou_dep boolean := p_tipo = 'colaborador.cargo.alterado'
    and (nullif(p_dados->>'departamento_id', '') is distinct from nullif(p_dados->>'departamento_id_anterior', '')
         or lower(btrim(coalesce(p_dados->>'departamento', ''))) <> lower(btrim(coalesce(p_dados->>'departamento_anterior', ''))));
begin
  if v_id is null then
    raise exception 'colaborador_sem_id' using errcode = '22023';
  end if;
  select * into u from public.acesso_usuario where dp_colaborador_id = v_id for update;
  v_achou := found;
  if v_achou and u.dp_atualizado_em is not null and v_em is not null and v_em < u.dp_atualizado_em then
    return jsonb_build_object('colaborador_id', v_id, 'aplicado', false, 'motivo', 'evento_mais_velho');
  end if;

  select d.time_id into v_time from public.tarefa_times_dp d
   where d.dp_departamento in (nullif(p_dados->>'departamento_id', ''), nullif(p_dados->>'dp_departamento_id', ''),
                               lower(btrim(nullif(p_dados->>'departamento', ''))))
   order by (d.dp_departamento = lower(btrim(coalesce(p_dados->>'departamento', '')))), d.dp_departamento
   limit 1;
  v_dep := coalesce(v_time,
                    case when v_achou and not v_mudou_dep then u.departamento_id end,
                    nullif(p_dados->>'departamento_id', ''), nullif(p_dados->>'dp_departamento_id', ''));
  v_cargo := case when p_dados ? 'cargo_id' or p_dados ? 'dp_cargo_id'
                  then coalesce(nullif(p_dados->>'cargo_id', ''), nullif(p_dados->>'dp_cargo_id', ''))
                  else u.cargo_id end;
  if p_dados ? 'chefe_id' then
    v_chefe := nullif(p_dados->>'chefe_id', '')::uuid;   -- chefe_id e pessoa, como no DP
  else
    v_chefe := u.chefe_id;
  end if;

  insert into public.acesso_usuario (colaborador_id, dp_colaborador_id, email, ativo, departamento_id, time_id, chefe_id,
                                     cargo_id, situacao, dp_atualizado_em, atualizado_em)
  values (v_id, v_id,
          coalesce(nullif(p_dados->>'email_corporativo', ''), u.email, ''),
          case when p_tipo = 'colaborador.desligado' then false
               else coalesce((p_dados->>'ativo')::boolean, u.ativo, true) end,
          v_dep, coalesce(v_time, case when not v_mudou_dep then u.time_id end), v_chefe, v_cargo,
          case when p_tipo = 'colaborador.desligado' then 'desligado'
               else coalesce(nullif(p_dados->>'status', ''), u.situacao) end,
          coalesce(v_em, u.dp_atualizado_em), now())
  on conflict (colaborador_id) do update set
    -- Espelho, nao sobrescrita: linha da TI pode ter so `auth_user_id` (login) ou so
    -- `colaborador_id`; o evento do DP nao pode apagar o que o outro lado gravou.
    dp_colaborador_id = coalesce(excluded.dp_colaborador_id, acesso_usuario.dp_colaborador_id),
    email = excluded.email, ativo = excluded.ativo, departamento_id = excluded.departamento_id,
    time_id = excluded.time_id,
    chefe_id = excluded.chefe_id, cargo_id = excluded.cargo_id, situacao = excluded.situacao,
    dp_atualizado_em = excluded.dp_atualizado_em, atualizado_em = now();
  return jsonb_strip_nulls(jsonb_build_object('colaborador_id', v_id, 'aplicado', true,
    'aviso', case when v_time is null and coalesce(p_dados->>'departamento_id', p_dados->>'departamento') is not null
                  then 'departamento_sem_de_para' end));
end;
$$;

-- ferias.* (DP V3, 0.23.0) -> tarefa_ferias. Vale o período aprovado; pedido que ainda
-- não foi aprovado não muda nada. O `status` destes eventos é o das FÉRIAS e o DP hoje
-- manda a entrada em férias como ferias.alterada com status em_gozo: por isso o que
-- decide no alterada é o status, não o nome do evento.
create or replace function public.tarefas_aplicar_ferias(p_tipo text, p_dados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id     text := coalesce(nullif(p_dados->>'dp_ferias_id', ''), nullif(p_dados->>'ferias_id', ''));
  v_col    uuid := coalesce(nullif(p_dados->>'dp_colaborador_id', ''), nullif(p_dados->>'colaborador_id', ''))::uuid;
  v_inicio date := nullif(p_dados->>'data_inicio', '')::date;
  v_fim    date := nullif(p_dados->>'data_fim', '')::date;
  v_em     timestamptz := coalesce(nullif(p_dados->>'ocorrido_em', '')::timestamptz, now());
  v_status text := coalesce(p_dados->>'status', '');
  v_sit    text;
  v_n      int;
begin
  if v_id is null or v_col is null then
    raise exception 'ferias_sem_id_ou_colaborador' using errcode = '22023';
  end if;
  v_sit := case
    when p_tipo = 'ferias.cancelada' or p_dados->>'cancelado' = 'true' then 'cancelada'
    when p_tipo = 'ferias.concluida' then 'encerrada'
    when p_tipo in ('ferias.aprovada', 'ferias.iniciada') then 'marcada'
    when p_tipo = 'ferias.alterada' and v_status in ('aprovada', 'agendada', 'em_gozo', 'em_andamento') then 'marcada'
    when p_tipo = 'ferias.alterada' and v_status in ('concluida', 'vencida') then 'encerrada'
    when p_tipo = 'ferias.alterada' and v_status in ('cancelada', 'rejeitada') then 'cancelada'
  end;
  if v_sit is null then
    -- Pedido ainda em análise. Se já valia e voltou para análise, deixa de valer.
    update public.tarefa_ferias set situacao = 'cancelada', ocorrido_em = v_em, atualizado_em = now()
     where dp_ferias_id = v_id and situacao = 'marcada' and ocorrido_em <= v_em and p_tipo = 'ferias.alterada';
    get diagnostics v_n = row_count;
    return jsonb_strip_nulls(jsonb_build_object('colaborador_id', v_col, 'aplicado', v_n > 0,
      'motivo', case when v_n = 0 then 'ferias_nao_aprovadas' end));
  end if;
  if v_inicio is null or v_fim is null then
    if v_sit = 'marcada' then
      raise exception 'ferias_sem_periodo' using errcode = '22023';
    end if;
    update public.tarefa_ferias set situacao = v_sit, ocorrido_em = v_em, atualizado_em = now()
     where dp_ferias_id = v_id and ocorrido_em <= v_em;
  else
    -- Cancelada que chega antes da aprovada também grava: senão a aprovada atrasada valeria.
    insert into public.tarefa_ferias (dp_ferias_id, colaborador_id, inicio, fim, situacao, ocorrido_em)
    values (v_id, v_col, v_inicio, v_fim, v_sit, v_em)
    on conflict (dp_ferias_id) do update set
      colaborador_id = excluded.colaborador_id, inicio = excluded.inicio, fim = excluded.fim,
      situacao = excluded.situacao, ocorrido_em = excluded.ocorrido_em, atualizado_em = now()
    where public.tarefa_ferias.ocorrido_em <= excluded.ocorrido_em;
  end if;
  get diagnostics v_n = row_count;
  return jsonb_strip_nulls(jsonb_build_object('colaborador_id', v_col, 'aplicado', v_n > 0, 'situacao', v_sit,
    'motivo', case when v_n = 0 then 'evento_mais_velho' end));
end;
$$;

-- acesso.provisionar | acesso.revogar (Central de Acessos do DP) -> acesso_papeis.
-- Provisionar garante a linha do colaborador em acesso_usuario (sem login ainda).
create or replace function public.tarefas_aplicar_acesso(p_tipo text, p_evento_id uuid, p_dados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id      uuid := coalesce(nullif(p_dados->>'dp_colaborador_id', ''), nullif(p_dados->>'colaborador_id', ''))::uuid;
  v_sistema text := nullif(btrim(p_dados->>'sistema'), '');
  v_papel   text := nullif(btrim(p_dados->>'perfil'), '');
  v_n       int;
begin
  if v_id is null or v_sistema is null or (p_tipo = 'acesso.provisionar' and v_papel is null) then
    raise exception 'acesso_sem_colaborador_sistema_ou_perfil' using errcode = '22023';
  end if;
  if p_tipo = 'acesso.provisionar' then
    -- `colaborador_id` e a pessoa (DP) e `auth_user_id`/`user_id` sao a conta desta
    -- aplicacao (E027). O papel e da pessoa, entao `acesso_papeis.colaborador_id`
    -- segue com o id do DP. A linha nasce pelo evento do DP (que traz e-mail e
    -- situacao); aqui so garantir que ela exista sem apagar o que ja veio.
    insert into public.acesso_usuario (colaborador_id, dp_colaborador_id, email)
    values (v_id, v_id, '') on conflict (colaborador_id) do
      update set dp_colaborador_id = coalesce(public.acesso_usuario.dp_colaborador_id, excluded.dp_colaborador_id);
    insert into public.acesso_papeis (colaborador_id, sistema, papel, ativo, desde, valido_ate, origem_evento_id)
    values (v_id, v_sistema, v_papel, true,
            nullif(p_dados #>> '{vigencia,inicio}', '')::timestamptz,
            nullif(p_dados #>> '{vigencia,fim}', '')::timestamptz, p_evento_id)
    on conflict (colaborador_id, sistema, papel) do update set
      ativo = true, desde = excluded.desde, valido_ate = excluded.valido_ate,
      origem_evento_id = excluded.origem_evento_id, atualizado_em = now();
    return jsonb_build_object('colaborador_id', v_id, 'papel', v_papel, 'aplicado', true);
  end if;
  update public.acesso_papeis set ativo = false, atualizado_em = now(), origem_evento_id = p_evento_id
   where colaborador_id = v_id and sistema = v_sistema and (v_papel is null or papel = v_papel) and ativo;
  get diagnostics v_n = row_count;
  return jsonb_strip_nulls(jsonb_build_object('colaborador_id', v_id, 'papel', v_papel, 'revogados', v_n));
end;
$$;

-- singu.carteira.transferida (Singu V2) -> tarefa_carteira. Transferência mais
-- velha que a gravada não desfaz a nova.
create or replace function public.tarefas_aplicar_carteira(p_evento_id uuid, p_dados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_empresa text := coalesce(nullif(p_dados->>'singu_empresa_id', ''), nullif(p_dados->>'empresa_id', ''));
  v_vend    uuid := nullif(p_dados->>'vendedor_colaborador_id', '')::uuid;
  v_em      timestamptz := coalesce(nullif(p_dados->>'transferida_em', '')::timestamptz, now());
  v_n       int;
begin
  if v_empresa is null then
    raise exception 'carteira_sem_empresa' using errcode = '22023';
  end if;
  insert into public.tarefa_carteira (singu_empresa_id, vendedor_colaborador_id, transferida_em, origem_evento_id)
  values (v_empresa, v_vend, v_em, p_evento_id)
  on conflict (singu_empresa_id) do update set
    vendedor_colaborador_id = excluded.vendedor_colaborador_id, transferida_em = excluded.transferida_em,
    origem_evento_id = excluded.origem_evento_id, atualizado_em = now()
  where public.tarefa_carteira.transferida_em <= excluded.transferida_em;
  get diagnostics v_n = row_count;
  return jsonb_build_object('singu_empresa_id', v_empresa, 'aplicado', v_n > 0);
end;
$$;

revoke all on function public.tarefas_config(text, jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_disponivel(uuid) from public, anon, authenticated;
revoke all on function public.tarefas_ocupantes(text, text, text) from public, anon, authenticated;
revoke all on function public.tarefas_rodizio_escolher(text, uuid[], text, uuid, text) from public, anon, authenticated;
revoke all on function public.tarefas_resolver_responsavel(jsonb, jsonb, text, uuid, uuid) from public, anon, authenticated;
revoke all on function public.tarefas_abrir_papel_vago(text, text, text, text, text, uuid) from public, anon, authenticated;
revoke all on function public.tarefas_fechar_papeis_preenchidos(text) from public, anon, authenticated;
revoke all on function public.tarefas_aplicar_colaborador(text, jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_aplicar_ferias(text, jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_aplicar_acesso(text, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_aplicar_carteira(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.tarefas_config(text, jsonb) to service_role;
grant execute on function public.tarefas_disponivel(uuid) to service_role;
grant execute on function public.tarefas_ocupantes(text, text, text) to service_role;
grant execute on function public.tarefas_resolver_responsavel(jsonb, jsonb, text, uuid, uuid) to service_role;

-- -----------------------------------------------------------------------------
-- 6. Funções de regra (puras) e o processamento do evento
-- -----------------------------------------------------------------------------
-- Valor de `dados` por caminho com pontos ('fornecedor.nome').
create or replace function public.tarefas_valor(p_dados jsonb, p_campo text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select p_dados #> string_to_array(p_campo, '.')
$$;

-- Troca {campo} pelo valor em `dados` (texto); marcador sem valor vira vazio.
create or replace function public.tarefas_preencher_modelo(p_modelo text, p_dados jsonb)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_saida text := p_modelo;
  v_marcador text;
  v_valor jsonb;
begin
  if p_modelo is null then return null; end if;
  for v_marcador in select distinct m[1] from regexp_matches(p_modelo, '\{([A-Za-z0-9_.]+)\}', 'g') as m loop
    v_valor := public.tarefas_valor(p_dados, v_marcador);
    v_saida := replace(v_saida, '{' || v_marcador || '}',
                       coalesce(case jsonb_typeof(v_valor) when 'string' then v_valor #>> '{}' else v_valor::text end, ''));
  end loop;
  return v_saida;
end;
$$;

-- Condição (A-21): árvore sem fórmula livre, para regras e robôs.
--   grupo  [ ... ]                 (lista antiga = "todos", continua valendo)
--          {"todos": [ ... ]}      E lógico     |  {"algum": [ ... ]}  OU lógico
--   folha  {"campo": "a.b", "op": "...", "valor": ...}
--   op     eq, neq, in, existe, gt, gte, lt, lte (número, como antes)
--          contem, comeca_com (texto, sem diferença de maiúscula; contem em lista = tem o item)
--          vazio (ausente, nulo, texto em branco ou lista vazia)
--          antes_de, depois_de (data ISO ou {"hoje_mais_horas_uteis": N}, na régua de horas úteis)
--          entre ([min, max], números ou datas, inclusive)
-- No máximo 3 níveis de grupo: a condição com 4 é recusada ao gravar.
create or replace function public.tarefas_condicao_valida(p_cond jsonb, p_nivel int default 1)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_itens jsonb;
  i jsonb;
begin
  if p_cond is null or p_nivel > 3 then
    return false;
  end if;
  if jsonb_typeof(p_cond) = 'array' then
    v_itens := p_cond;
  elsif jsonb_typeof(p_cond) = 'object' and (p_cond ? 'todos') <> (p_cond ? 'algum')
        and (select count(*) from jsonb_object_keys(p_cond)) = 1 then
    v_itens := coalesce(p_cond->'todos', p_cond->'algum');
    if jsonb_typeof(v_itens) <> 'array' then
      return false;
    end if;
  else
    return false;
  end if;
  for i in select * from jsonb_array_elements(v_itens) loop
    if jsonb_typeof(i) = 'array' or (jsonb_typeof(i) = 'object' and (i ? 'todos' or i ? 'algum')) then
      if not public.tarefas_condicao_valida(i, p_nivel + 1) then
        return false;
      end if;
    elsif jsonb_typeof(i) <> 'object'
          or length(btrim(coalesce(i->>'campo', ''))) = 0
          or coalesce(i->>'op', '') not in ('eq', 'neq', 'in', 'existe', 'gt', 'gte', 'lt', 'lte', 'contem',
                                            'comeca_com', 'vazio', 'antes_de', 'depois_de', 'entre')
          or (i->>'op' = 'entre' and not (jsonb_typeof(i->'valor') = 'array' and jsonb_array_length(i->'valor') = 2)) then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

-- Data da condição: texto ISO ou {"hoje_mais_horas_uteis": N} (agora + N horas úteis).
create or replace function public.tarefas_condicao_data(p_valor jsonb)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if jsonb_typeof(p_valor) = 'object' and p_valor ? 'hoje_mais_horas_uteis' then
    return public.tarefas_prazo_horas_uteis(now(), (p_valor->>'hoje_mais_horas_uteis')::numeric);
  elsif jsonb_typeof(p_valor) = 'string' then
    return (p_valor #>> '{}')::timestamptz;
  end if;
  return null;
exception when others then
  return null;                                         -- texto que não é data: a folha não vale
end;
$$;

create or replace function public.tarefas_avaliar_folha(c jsonb, p_dados jsonb)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  op text := c->>'op';
  v jsonb := public.tarefas_valor(p_dados, c->>'campo');
  esperado jsonb := c->'valor';
  v_texto text;
  v_data timestamptz;
begin
  if op = 'existe' then
    return v is not null and v <> 'null'::jsonb;
  end if;
  if op = 'vazio' then
    return v is null or v = 'null'::jsonb
        or (jsonb_typeof(v) = 'string' and btrim(v #>> '{}') = '')
        or (jsonb_typeof(v) = 'array' and jsonb_array_length(v) = 0);
  end if;
  if v is null or v = 'null'::jsonb then
    return false;
  end if;
  v_texto := case jsonb_typeof(v) when 'string' then v #>> '{}' else v::text end;
  if op = 'eq' then
    return v = esperado;
  elsif op = 'neq' then
    return v <> esperado;
  elsif op = 'in' then
    return jsonb_typeof(esperado) = 'array' and esperado @> jsonb_build_array(v);
  elsif op in ('gt', 'gte', 'lt', 'lte') then
    if jsonb_typeof(v) <> 'number' or jsonb_typeof(esperado) <> 'number' then
      return false;
    end if;
    return case op when 'gt' then v::numeric > esperado::numeric when 'gte' then v::numeric >= esperado::numeric
                   when 'lt' then v::numeric < esperado::numeric else v::numeric <= esperado::numeric end;
  elsif op = 'contem' then
    if jsonb_typeof(v) = 'array' then
      return v @> jsonb_build_array(esperado);
    end if;
    return jsonb_typeof(esperado) = 'string' and position(lower(esperado #>> '{}') in lower(v_texto)) > 0;
  elsif op = 'comeca_com' then
    return jsonb_typeof(esperado) = 'string' and starts_with(lower(v_texto), lower(esperado #>> '{}'));
  elsif op in ('antes_de', 'depois_de') then
    v_data := public.tarefas_condicao_data(v);
    if v_data is null or public.tarefas_condicao_data(esperado) is null then
      return false;
    end if;
    return case op when 'antes_de' then v_data < public.tarefas_condicao_data(esperado)
                   else v_data > public.tarefas_condicao_data(esperado) end;
  elsif op = 'entre' then
    if jsonb_typeof(esperado) <> 'array' or jsonb_array_length(esperado) <> 2 then
      return false;
    end if;
    if jsonb_typeof(v) = 'number' and jsonb_typeof(esperado->0) = 'number' and jsonb_typeof(esperado->1) = 'number' then
      return v::numeric between (esperado->0)::numeric and (esperado->1)::numeric;
    end if;
    v_data := public.tarefas_condicao_data(v);
    return v_data is not null
       and v_data between public.tarefas_condicao_data(esperado->0) and public.tarefas_condicao_data(esperado->1);
  end if;
  raise exception 'operador de condição desconhecido: %', op using errcode = '22023';
end;
$$;

-- Avalia a árvore. Lista vazia ou "todos" vazio = verdadeiro; "algum" vazio = falso.
create or replace function public.tarefas_avaliar_condicao(p_condicao jsonb, p_dados jsonb)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_todos boolean := true;
  v_itens jsonb := coalesce(p_condicao, '[]'::jsonb);
  i jsonb;
  v_ok boolean;
begin
  if jsonb_typeof(v_itens) = 'object' then
    if v_itens ? 'algum' then
      v_todos := false;
      v_itens := v_itens->'algum';
    elsif v_itens ? 'todos' then
      v_itens := v_itens->'todos';
    else
      v_itens := jsonb_build_array(v_itens);          -- folha sozinha
    end if;
  end if;
  for i in select * from jsonb_array_elements(v_itens) loop
    v_ok := case when jsonb_typeof(i) = 'array' or i ? 'todos' or i ? 'algum'
                 then public.tarefas_avaliar_condicao(i, p_dados)
                 else public.tarefas_avaliar_folha(i, p_dados) end;
    if v_todos and not v_ok then
      return false;
    elsif not v_todos and v_ok then
      return true;
    end if;
  end loop;
  return v_todos;
end;
$$;

-- A condição da regra passa a aceitar a árvore (o check antigo só aceitava lista).
-- not valid: regra antiga não barra a reaplicação; toda regra gravada daqui em diante é conferida.
do $$ begin
  if exists (select 1 from pg_constraint
              where conrelid = 'public.regras_tarefa'::regclass and conname = 'regras_tarefa_condicao_check') then
    alter table public.regras_tarefa drop constraint regras_tarefa_condicao_check;
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.regras_tarefa'::regclass and conname = 'regras_tarefa_condicao_valida') then
    alter table public.regras_tarefa add constraint regras_tarefa_condicao_valida
      check (public.tarefas_condicao_valida(condicao)) not valid;
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.regras_tarefa'::regclass and conname = 'regras_tarefa_condicao_conclusao_valida') then
    alter table public.regras_tarefa add constraint regras_tarefa_condicao_conclusao_valida
      check (public.tarefas_condicao_valida(condicao_conclusao)) not valid;
  end if;
end $$;
revoke all on function public.tarefas_condicao_data(jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_avaliar_folha(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_avaliar_condicao(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.tarefas_avaliar_condicao(jsonb, jsonb) to service_role;

-- Prazo da tarefa que a regra cria (0.23.0), na ordem: data pronta no evento
-- (`prazo_campo`; data sem hora vale até o fim do expediente daquele dia), horas úteis,
-- dias úteis (0 = no mesmo dia útil) e horas corridas. Data ausente no evento cai no
-- prazo da regra: antes a tarefa nascia sem prazo nenhum.
create or replace function public.tarefas_prazo_da_regra(
  p_regra public.regras_tarefa, p_dados jsonb, p_agora timestamptz default now())
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c_fuso  constant text := 'America/Sao_Paulo';
  v_texto text;
  v_local timestamp := p_agora at time zone c_fuso;
  v_dia   date;
  v_fer   date[];
begin
  if p_regra.prazo_campo is not null then
    v_texto := nullif(btrim(public.tarefas_valor(p_dados, p_regra.prazo_campo) #>> '{}'), '');
    if v_texto ~ '^\d{4}-\d{2}-\d{2}$' then
      return (v_texto::date + time '18:00') at time zone c_fuso;
    elsif v_texto is not null then
      return v_texto::timestamptz;
    end if;
  end if;
  if p_regra.sla_horas_uteis is not null then
    return public.tarefas_prazo_horas_uteis(p_agora, p_regra.sla_horas_uteis);
  elsif p_regra.prazo_dias_uteis is not null then
    -- Depois das 18:00 o expediente acabou: conta a partir do próximo dia útil.
    v_fer := public.tarefas_feriados_do_espelho();
    v_dia := public.tarefas_proximo_dia_util(
      v_local::date + case when v_local::time >= time '18:00' then 1 else 0 end, v_fer);
    return (public.tarefas_somar_dias_uteis(v_dia, p_regra.prazo_dias_uteis, v_fer) + time '18:00') at time zone c_fuso;
  elsif p_regra.prazo_horas_corridas is not null then
    return p_agora + p_regra.prazo_horas_corridas * interval '1 hour';
  end if;
  return null;
end;
$$;
revoke all on function public.tarefas_prazo_da_regra(public.regras_tarefa, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.tarefas_prazo_da_regra(public.regras_tarefa, jsonb, timestamptz) to service_role;

-- Os dados de cada tarefa que a regra cria: os do evento ou, com `para_cada`, um por
-- elemento da lista, com o elemento em `item` (e a posição, de 1 em diante).
create or replace function public.tarefas_dados_por_item(p_para_cada text, p_dados jsonb)
returns setof jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_lista jsonb;
begin
  if p_para_cada is null then
    return next p_dados;
    return;
  end if;
  v_lista := public.tarefas_valor(p_dados, p_para_cada);
  if jsonb_typeof(v_lista) = 'array' then
    return query select p_dados || jsonb_build_object('item', t.valor, 'item_posicao', t.ord)
                   from jsonb_array_elements(v_lista) with ordinality as t(valor, ord) order by t.ord;
  end if;
end;
$$;

-- Este sistema sabe o que fazer com o tipo? (0.23.0) Espelhos que o kit mantém, regra
-- ATIVA que abre ou fecha tarefa, ou robô ativo. Falso = o evento fica guardado com o
-- motivo `sem_tratador`, à espera da regra, em vez de sumir como se tivesse sido tratado.
create or replace function public.tarefas_trata_tipo(p_tipo text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return p_tipo in ('kit.rota.teste', 'tarefa.solicitada', 'singu.carteira.transferida',
                    'acesso.provisionar', 'acesso.revogar',
                    'calendario.feriado.criado', 'calendario.feriado.alterado', 'calendario.feriado.removido',
                    'colaborador.criado', 'colaborador.atualizado', 'colaborador.cargo.alterado', 'colaborador.desligado',
                    'ferias.solicitada', 'ferias.aprovada', 'ferias.iniciada', 'ferias.concluida', 'ferias.cancelada', 'ferias.alterada')
      or exists (select 1 from public.regras_tarefa r where r.ativa and (r.evento = p_tipo or r.evento_conclusao = p_tipo))
      or exists (select 1 from public.tarefa_robos b where b.ativo and b.gatilho = 'evento' and b.evento = p_tipo);
end;
$$;
revoke all on function public.tarefas_trata_tipo(text) from public, anon, authenticated;
grant execute on function public.tarefas_trata_tipo(text) to service_role;

-- Recebe um evento da malha e cria/conclui tarefas pelas regras ativas.
-- Chamada só pela edge `tarefas-inbox` (service_role), depois de conferir a assinatura.
create or replace function public.tarefas_processar_evento(
  p_evento_id uuid,
  p_tipo text,
  p_origem text,
  p_dados jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.regras_tarefa%rowtype;
  v_chave text;
  v_id uuid;
  v_resp uuid;
  v_prazo timestamptz;
  v_criadas uuid[] := '{}';
  v_concluidas uuid[] := '{}';
  v_retidas jsonb := '[]'::jsonb;
  v_avisos jsonb := '[]'::jsonb;
  v_item jsonb;                                        -- dados desta tarefa (com `item`, na regra para_cada)
  v_coluna uuid;
  v_retida uuid;
  v_hint text;
  v_resultado jsonb;
  v_quem jsonb;
  v_aplicado jsonb;
  v_vagas jsonb := '[]'::jsonb;
  v_vagas_fechadas uuid[] := '{}';
  rb record;                                           -- tarefa_robos (criada na seção 8)
  v_robos jsonb := '[]'::jsonb;
  v_exec uuid;
  v_achou boolean;
  v_fer_id text;                                       -- feriados.id no DP V3
  v_fer_data date;
  v_fer_uf text;
  v_fer_cidade text;
begin
  if p_evento_id is null or coalesce(btrim(p_tipo), '') = '' then
    raise exception 'evento sem evento_id ou tipo' using errcode = '22023';
  end if;

  -- Trava 1: o mesmo evento_id só entra uma vez (repetido = nada a fazer).
  insert into public.tarefa_inbox (evento_id, tipo, origem, dados)
  values (p_evento_id, p_tipo, p_origem, coalesce(p_dados, '{}'::jsonb))
  on conflict (evento_id) do nothing;
  if not found then
    -- 0.23.0: o que ninguém tratou da primeira vez pode ser processado de novo.
    update public.tarefa_inbox set resultado = null
     where evento_id = p_evento_id and processado_em is null and resultado->>'sem_tratador' = 'true';
    if not found then
      return jsonb_build_object('repetido', true, 'criadas', '[]'::jsonb, 'concluidas', '[]'::jsonb);
    end if;
  end if;

  -- 0.23.0: tipo que nada aqui usa fica guardado COM motivo e sem processado_em
  -- (tarefa_inbox_sem_tratador). Antes saía carimbado como processado, sem criar nada.
  if not public.tarefas_trata_tipo(p_tipo) then
    v_resultado := jsonb_build_object('repetido', false, 'criadas', '[]'::jsonb, 'concluidas', '[]'::jsonb,
                                      'sem_tratador', true);
    update public.tarefa_inbox set resultado = v_resultado where evento_id = p_evento_id;
    return v_resultado;
  end if;

  -- Espelho do calendário do DP V3 (DD-89): o mesmo caminho assinado do inbox,
  -- com a trava 1 acima garantindo que o evento repetido não aplica duas vezes.
  if p_tipo in ('calendario.feriado.criado', 'calendario.feriado.alterado', 'calendario.feriado.removido') then
    if nullif(p_dados->>'data', '') is null then
      raise exception 'calendario_feriado_sem_data' using errcode = '22023';
    end if;
    -- Chave = id do feriado no DP: `ids.dp_feriado_id` do contrato (o inbox junta
    -- `ids` em `dados`); `feriado_id` é como o gatilho do DP manda hoje em `dados`.
    -- Sem id (evento antigo), a chave é a data + abrangência (uf, cidade).
    v_fer_id := coalesce(nullif(btrim(p_dados->>'dp_feriado_id'), ''), nullif(btrim(p_dados->>'feriado_id'), ''));
    v_fer_data := (p_dados->>'data')::date;
    v_fer_uf := nullif(btrim(p_dados->>'uf'), '');
    v_fer_cidade := nullif(btrim(p_dados->>'cidade'), '');
    if p_tipo = 'calendario.feriado.criado' then
      -- `criado` depois de `removido` do mesmo id reativa (removido_em volta a nulo).
      if v_fer_id is not null then
        update public.tarefa_feriados
           set data = v_fer_data, nome = nullif(p_dados->>'nome', ''), origem = nullif(p_dados->>'origem', ''),
               uf = v_fer_uf, cidade = v_fer_cidade, removido_em = null, atualizado_em = now()
         where dp_feriado_id = v_fer_id;
        if not found then
          -- Linha antiga (sem id) do mesmo dia e lugar: é este feriado, ganha o id.
          update public.tarefa_feriados
             set dp_feriado_id = v_fer_id, nome = nullif(p_dados->>'nome', ''), origem = nullif(p_dados->>'origem', ''),
                 removido_em = null, atualizado_em = now()
           where dp_feriado_id is null and data = v_fer_data
             and coalesce(lower(btrim(uf)), '') = coalesce(lower(v_fer_uf), '')
             and coalesce(lower(btrim(cidade)), '') = coalesce(lower(v_fer_cidade), '');
        end if;
        if not found then
          insert into public.tarefa_feriados (dp_feriado_id, data, nome, origem, uf, cidade)
          values (v_fer_id, v_fer_data, nullif(p_dados->>'nome', ''), nullif(p_dados->>'origem', ''), v_fer_uf, v_fer_cidade)
          on conflict (dp_feriado_id) where dp_feriado_id is not null do update
            set data = excluded.data, nome = excluded.nome, origem = excluded.origem,
                uf = excluded.uf, cidade = excluded.cidade, removido_em = null, atualizado_em = now();
        end if;
      else
        insert into public.tarefa_feriados (data, nome, origem, uf, cidade)
        values (v_fer_data, nullif(p_dados->>'nome', ''), nullif(p_dados->>'origem', ''), v_fer_uf, v_fer_cidade)
        on conflict (data, coalesce(lower(btrim(uf)), ''), coalesce(lower(btrim(cidade)), '')) where dp_feriado_id is null
        do update set nome = excluded.nome, origem = excluded.origem, removido_em = null, atualizado_em = now();
      end if;
    elsif p_tipo = 'calendario.feriado.alterado' then
      -- `alterado` regrava a linha daquele id (data, nome, origem, uf, cidade) e
      -- NÃO mexe em `removido_em`: feriado removido segue removido (só `criado`
      -- reativa). Sem id não há como saber qual linha mudou.
      if v_fer_id is null then
        raise exception 'calendario_feriado_alterado_sem_id' using errcode = '22023';
      end if;
      update public.tarefa_feriados
         set data = v_fer_data, nome = nullif(p_dados->>'nome', ''), origem = nullif(p_dados->>'origem', ''),
             uf = v_fer_uf, cidade = v_fer_cidade, atualizado_em = now()
       where dp_feriado_id = v_fer_id;
      if not found then
        -- Id que o espelho não conhece (evento fora de ordem): a linha antiga
        -- (sem id) do dia e lugar de destino é este feriado e ganha o id, no
        -- estado em que está; sem ela, entra uma linha nova.
        update public.tarefa_feriados
           set dp_feriado_id = v_fer_id, nome = nullif(p_dados->>'nome', ''), origem = nullif(p_dados->>'origem', ''),
               atualizado_em = now()
         where dp_feriado_id is null and data = v_fer_data
           and coalesce(lower(btrim(uf)), '') = coalesce(lower(v_fer_uf), '')
           and coalesce(lower(btrim(cidade)), '') = coalesce(lower(v_fer_cidade), '');
      end if;
      if not found then
        insert into public.tarefa_feriados (dp_feriado_id, data, nome, origem, uf, cidade)
        values (v_fer_id, v_fer_data, nullif(p_dados->>'nome', ''), nullif(p_dados->>'origem', ''), v_fer_uf, v_fer_cidade)
        on conflict (dp_feriado_id) where dp_feriado_id is not null do update
          set data = excluded.data, nome = excluded.nome, origem = excluded.origem,
              uf = excluded.uf, cidade = excluded.cidade, atualizado_em = now();
      end if;
      -- O feriado mudou para um dia e lugar onde já havia linha antiga (sem id):
      -- vale a linha com id; a antiga sai de cena por `removido_em`, nunca apagada.
      -- Só quando a linha com id está ativa — removida, ela não substitui ninguém.
      update public.tarefa_feriados set removido_em = now(), atualizado_em = now()
       where dp_feriado_id is null and removido_em is null and data = v_fer_data
         and coalesce(lower(btrim(uf)), '') = coalesce(lower(v_fer_uf), '')
         and coalesce(lower(btrim(cidade)), '') = coalesce(lower(v_fer_cidade), '')
         and exists (select 1 from public.tarefa_feriados f
                      where f.dp_feriado_id = v_fer_id and f.removido_em is null);
    else
      -- Remoção nunca apaga: marca `removido_em` só no feriado daquele id.
      if v_fer_id is not null then
        update public.tarefa_feriados set removido_em = now(), atualizado_em = now()
         where dp_feriado_id = v_fer_id and removido_em is null;
      end if;
      if v_fer_id is null
         or not exists (select 1 from public.tarefa_feriados f where f.dp_feriado_id = v_fer_id) then
        -- Id que o espelho não conhece (linha antiga, gravada sem id) ou evento
        -- antigo sem id: vale a linha sem id do mesmo dia e lugar. Evento sem id
        -- e sem lugar tira as linhas sem id do dia, como sempre foi.
        update public.tarefa_feriados set removido_em = now(), atualizado_em = now()
         where dp_feriado_id is null and removido_em is null and data = v_fer_data
           and ((v_fer_id is null and v_fer_uf is null and v_fer_cidade is null)
             or (coalesce(lower(btrim(uf)), '') = coalesce(lower(v_fer_uf), '')
                 and coalesce(lower(btrim(cidade)), '') = coalesce(lower(v_fer_cidade), '')));
      end if;
    end if;
  end if;

  -- Quem é quem (A-08..A-10), pelo mesmo caminho assinado e com a mesma trava 1:
  -- cargo, chefe e situação do DP; papéis do promo-acessos; dono da carteira do Singu.
  if p_tipo in ('colaborador.criado', 'colaborador.atualizado', 'colaborador.cargo.alterado', 'colaborador.desligado') then
    v_aplicado := public.tarefas_aplicar_colaborador(p_tipo, p_dados);
  elsif p_tipo like 'ferias.%' then
    v_aplicado := public.tarefas_aplicar_ferias(p_tipo, p_dados);
  elsif p_tipo in ('acesso.provisionar', 'acesso.revogar') then
    v_aplicado := public.tarefas_aplicar_acesso(p_tipo, p_evento_id, p_dados);
  elsif p_tipo = 'singu.carteira.transferida' then
    v_aplicado := public.tarefas_aplicar_carteira(p_evento_id, p_dados);
  end if;
  if p_tipo like 'colaborador.%' or p_tipo like 'acesso.%' or p_tipo like 'ferias.%' then
    v_vagas_fechadas := public.tarefas_fechar_papeis_preenchidos(p_tipo);
  end if;

  -- Pedido de outro sistema (A-20, robô "criar tarefa" de lá): tarefa.solicitada v1.
  -- O mesmo pedido (sistema_dono + solicitacao_id) vira uma tarefa só, mesmo com outro evento_id.
  if p_tipo = 'tarefa.solicitada' then
    if nullif(btrim(p_dados->>'sistema_destino'), '') is null or nullif(btrim(p_dados->>'titulo'), '') is null
       or nullif(btrim(p_dados->>'solicitacao_id'), '') is null then
      raise exception 'tarefa_solicitada_incompleta' using errcode = '22023';
    end if;
    v_chave := 'solicitada:' || coalesce(p_dados->>'sistema_dono', p_origem) || ':' || (p_dados->>'solicitacao_id');
    if not exists (select 1 from public.tarefas t where t.chave_idempotencia = v_chave) then
      v_quem := public.tarefas_resolver_responsavel(
        case when public.tarefas_responsavel_valido(p_dados->'responsavel') then p_dados->'responsavel'
             else '{"tipo":"fila"}'::jsonb end,
        p_dados, p_dados->>'time_id');
      insert into public.tarefas (
        sistema, tipo, titulo, descricao, responsavel_id, responsavel_origem, time_id, status, prioridade,
        prazo, sla_horas_uteis, origem_evento, origem_evento_id, pedido_id, tarefa_mae_sistema, tarefa_mae_id,
        chave_idempotencia
      ) values (
        p_dados->>'sistema_destino', coalesce(nullif(p_dados->>'tipo', ''), 'solicitada'),
        left(p_dados->>'titulo', 300), p_dados->>'descricao',
        nullif(v_quem->>'colaborador_id', '')::uuid, v_quem->>'origem', p_dados->>'time_id', 'todo',
        case when p_dados->>'prioridade' in ('low', 'medium', 'high', 'urgent') then p_dados->>'prioridade' else 'medium' end,
        case when jsonb_typeof(p_dados->'prazo_horas_uteis') = 'number'
             then public.tarefas_prazo_horas_uteis(now(), (p_dados->>'prazo_horas_uteis')::numeric) end,
        case when jsonb_typeof(p_dados->'prazo_horas_uteis') = 'number' then (p_dados->>'prazo_horas_uteis')::numeric end,
        p_tipo, p_evento_id, nullif(p_dados->>'pedido_id', '')::uuid,
        p_dados->>'sistema_dono', nullif(p_dados->>'tarefa_mae_id', '')::uuid, v_chave
      )
      on conflict (chave_idempotencia) where chave_idempotencia is not null do nothing
      returning id into v_id;
      if v_id is not null then
        v_criadas := v_criadas || v_id;
      end if;
    end if;
  end if;

  -- Criar
  for r in select * from public.regras_tarefa where ativa and evento = p_tipo order by criado_em, id loop
    -- 0.23.0: uma tarefa por elemento da lista (para_cada). Lista que não veio não pode
    -- passar calada: ex.: pedido.formalizado v1, que não traz itens.
    if r.para_cada is not null and coalesce(jsonb_typeof(public.tarefas_valor(p_dados, r.para_cada)), '') <> 'array' then
      v_avisos := v_avisos || jsonb_build_object('regra_id', r.id, 'motivo', 'lista_ausente', 'campo', r.para_cada);
    end if;
    for v_item in select d from public.tarefas_dados_por_item(r.para_cada, p_dados) as d loop
      continue when not public.tarefas_avaliar_condicao(r.condicao, v_item);
      v_chave := r.id::text || ':' || coalesce(nullif(public.tarefas_preencher_modelo(r.chave_negocio, v_item), ''), p_evento_id::text);
      -- Mesmo fato já virou tarefa: nem resolve o responsável (o rodízio não anda à toa).
      continue when exists (select 1 from public.tarefas t where t.chave_idempotencia = v_chave);
      -- A-08..A-10: fixo, campo, papel, chefe imediato, rodízio, carteira ou fila
      -- (e a distribuição do quadro, quando a regra manda para a fila).
      v_quem := public.tarefas_resolver_responsavel(r.responsavel, v_item, r.time_id, r.quadro_id);
      v_resp := nullif(v_quem->>'colaborador_id', '')::uuid;
      -- Prazo: data pronta no evento vence; senão, o prazo da regra (RB-005 · DD-89, §0.1).
      v_prazo := public.tarefas_prazo_da_regra(r, v_item);

      -- Trava 2: mesma chave de negócio por regra = mesma tarefa.
      -- A-05: coluna cheia não perde o fato nem trava o remetente: a tarefa nasce
      -- fora da coluna (coluna_id nulo, coluna_retida_id = a pedida) e entra em `retidas`.
      v_coluna := r.coluna_id;
      v_retida := null;
      loop
        begin
          insert into public.tarefas (
            sistema, tipo, titulo, descricao, responsavel_id, responsavel_origem, time_id, quadro_id, coluna_id, coluna_retida_id,
            status, prioridade, prazo, sla_horas_uteis, origem_evento, origem_evento_id,
            ref_tipo, ref_id, pedido_id, item_id, os_id, compra_id,
            regra_id, conclusao, evento_conclusao, campos_travados, chave_idempotencia
          ) values (
            r.sistema, r.tipo,
            public.tarefas_preencher_modelo(r.titulo_modelo, v_item),
            public.tarefas_preencher_modelo(r.descricao_modelo, v_item),
            v_resp, v_quem->>'origem', r.time_id, r.quadro_id, v_coluna, v_retida,
            coalesce((select c.status from public.tarefa_colunas c where c.id = r.coluna_id), 'todo'),
            r.prioridade, v_prazo, r.sla_horas_uteis, p_tipo, p_evento_id,
            v_item->>'ref_tipo',
            nullif(v_item->>'ref_id', '')::uuid, nullif(v_item->>'pedido_id', '')::uuid,
            nullif(v_item->>'item_id', '')::uuid, nullif(v_item->>'os_id', '')::uuid,
            nullif(v_item->>'compra_id', '')::uuid,
            r.id, r.conclusao, r.evento_conclusao, r.campos_travados, v_chave
          )
          on conflict (chave_idempotencia) where chave_idempotencia is not null do nothing
          returning id into v_id;
          exit;
        exception when sqlstate 'P0001' then
          get stacked diagnostics v_hint = pg_exception_hint;
          if v_hint is distinct from 'coluna_cheia' or v_coluna is null then
            raise;
          end if;
          v_retida := v_coluna;
          v_coluna := null;
        end;
      end loop;
      if v_id is not null and v_retida is not null then
        v_retidas := v_retidas || jsonb_build_object('tarefa_id', v_id, 'coluna_id', v_retida, 'motivo', 'coluna_cheia');
      end if;

      if v_id is not null then
        insert into public.tarefa_checklist (tarefa_id, item, obrigatorio, posicao)
        select v_id, i->>'item', coalesce((i->>'obrigatorio')::boolean, false), (ord - 1)::int
          from jsonb_array_elements(r.checklist_modelo) with ordinality as t(i, ord);
        v_criadas := v_criadas || v_id;
        -- Papel vago (A-08): a tarefa fica na fila e o coordenador recebe (uma) "definir responsável".
        if v_quem ? 'papel_vago' then
          v_vagas := v_vagas || jsonb_build_object('tarefa_id', v_id, 'papel', v_quem->>'papel_vago',
            'vaga_tarefa_id', public.tarefas_abrir_papel_vago(v_quem->>'papel_vago', v_quem->>'escopo',
                                                              v_quem->>'sistema_papel', r.sistema, r.time_id, p_evento_id));
        end if;
      end if;
    end loop;
  end loop;

  -- Concluir (trava 3: tarefa já concluída ignora o evento repetido do mesmo fato).
  perform set_config('promo_tarefas.via_evento', 'sim', true);
  for r in select * from public.regras_tarefa where ativa and evento_conclusao = p_tipo loop
    continue when not public.tarefas_avaliar_condicao(r.condicao_conclusao, p_dados);   -- 0.23.0
    v_chave := nullif(public.tarefas_preencher_modelo(r.chave_negocio, p_dados), '');
    continue when v_chave is null;
    v_chave := r.id::text || ':' || v_chave;
    for v_id in
      update public.tarefas t
         set status = 'done',
             -- A-06: o fato que fechou a tarefa É o resultado (quem escreveu antes, fica).
             resultado = coalesce(nullif(btrim(t.resultado), ''), 'Concluída pelo evento ' || p_tipo)
       where t.regra_id = r.id
         and t.chave_idempotencia = v_chave
         and t.status not in ('done', 'cancelled')
      returning t.id
    loop
      v_concluidas := v_concluidas || v_id;
    end loop;
  end loop;
  perform set_config('promo_tarefas.via_evento', '', true);

  -- Mover por evento (A-22): robô com gatilho 'evento' acha a tarefa aberta da regra
  -- pela mesma chave de negócio e roda na hora (ex.: credito.decidido move o pedido
  -- para "Liberado"). O mesmo fato com outro evento_id não roda de novo (chave da
  -- execução); sem tarefa aberta, fica registrado "nada_a_mover" no resultado.
  for rb in select * from public.tarefa_robos x where x.ativo and x.gatilho = 'evento' and x.evento = p_tipo
             order by x.criado_em, x.id loop
    v_chave := nullif(public.tarefas_preencher_modelo(rb.chave_negocio, p_dados), '');
    v_achou := false;
    if v_chave is not null then
      for v_id in select t.id from public.tarefas t
                   where t.regra_id = rb.regra_id and t.chave_idempotencia = rb.regra_id::text || ':' || v_chave
                     and t.status not in ('done', 'cancelled') loop
        v_achou := true;
        v_exec := public.tarefas_robo_enfileirar(rb.id, rb.versao, v_id, 'evento',
          'robo:' || rb.id || ':' || v_id || ':evento:' || v_chave,
          jsonb_build_object('evento', p_dados, 'evento_id', p_evento_id, 'evento_tipo', p_tipo));
        v_robos := v_robos || case when v_exec is null
          then jsonb_build_object('robo_id', rb.id, 'tarefa_id', v_id, 'repetido', true)
          else jsonb_build_object('robo_id', rb.id, 'tarefa_id', v_id, 'execucao_id', v_exec,
                                  'status', public.tarefas_robo_executar(v_exec)) end;
      end loop;
    end if;
    if not v_achou then
      v_robos := v_robos || jsonb_build_object('robo_id', rb.id, 'nada_a_mover', true,
                                               'motivo', case when v_chave is null then 'sem_chave' else 'sem_tarefa_aberta' end);
    end if;
  end loop;

  v_resultado := jsonb_build_object('repetido', false,
                                    'criadas', to_jsonb(v_criadas),
                                    'concluidas', to_jsonb(v_concluidas));
  if jsonb_array_length(v_retidas) > 0 then
    v_resultado := v_resultado || jsonb_build_object('retidas', v_retidas);
  end if;
  if jsonb_array_length(v_avisos) > 0 then
    v_resultado := v_resultado || jsonb_build_object('avisos', v_avisos);
  end if;
  if v_aplicado is not null then
    v_resultado := v_resultado || jsonb_build_object('aplicado', v_aplicado);
  end if;
  if jsonb_array_length(v_vagas) > 0 then
    v_resultado := v_resultado || jsonb_build_object('papeis_vagos', v_vagas);
  end if;
  if cardinality(v_vagas_fechadas) > 0 then
    v_resultado := v_resultado || jsonb_build_object('vagas_fechadas', to_jsonb(v_vagas_fechadas));
  end if;
  if jsonb_array_length(v_robos) > 0 then
    v_resultado := v_resultado || jsonb_build_object('robos', v_robos);
  end if;
  update public.tarefa_inbox set processado_em = now(), resultado = v_resultado where evento_id = p_evento_id;
  return v_resultado;
end;
$$;
-- 0.23.0: o que chegou pelo tarefas-inbox e nada aqui trata, por tipo e origem.
create or replace view public.tarefa_inbox_sem_tratador with (security_invoker = true) as
select i.tipo, i.origem, count(*)::bigint as quantidade,
       min(i.recebido_em) as mais_antigo, max(i.recebido_em) as mais_recente
  from public.tarefa_inbox i
 where i.processado_em is null and i.resultado->>'sem_tratador' = 'true'
 group by i.tipo, i.origem;
revoke all on public.tarefa_inbox_sem_tratador from public, anon, authenticated;
grant select on public.tarefa_inbox_sem_tratador to service_role;
revoke all on function public.tarefas_processar_evento(uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.tarefas_processar_evento(uuid, text, text, jsonb) to service_role;

-- Atualização vinda de fora (edge `tarefas-api`, ex.: "Minhas tarefas" do Zapp, §2.4):
-- confere a versão (quem tem a versão velha perde: 409) e os campos travados.
create or replace function public.tarefas_api_atualizar(
  p_tarefa_id uuid,
  p_versao bigint,
  p_patch jsonb,
  p_autor_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tarefas%rowtype;
  -- coluna_id (A-05): mover de coluna pela API passa pelas MESMAS travas da tela
  -- (coluna_cheia, limite_por_pessoa, coluna_incoerente); sem `status` no patch,
  -- o status é o da coluna de destino.
  -- motivo_cancelamento (A-04) e resultado (A-06) passam pelas travas do gatilho de fechamento.
  v_permitidos constant text[] := array['status','motivo_espera','prioridade','prazo','lembrar_em','descricao','titulo','posicao','coluna_id',
                                        'motivo_cancelamento','resultado'];
  k text;
  v_coluna uuid;
  v_status text;
begin
  select * into t from public.tarefas where id = p_tarefa_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'erro', 'nao_encontrada');
  end if;
  if t.versao <> p_versao then
    return jsonb_build_object('ok', false, 'erro', 'versao_desatualizada', 'versao', t.versao);
  end if;
  for k in select jsonb_object_keys(p_patch) loop
    if not (k = any (v_permitidos)) then
      return jsonb_build_object('ok', false, 'erro', 'campo_nao_permitido', 'campo', k);
    end if;
    if k = any (t.campos_travados) then
      return jsonb_build_object('ok', false, 'erro', 'campo_travado', 'campo', k);
    end if;
  end loop;

  v_coluna := case when p_patch ? 'coluna_id' then nullif(p_patch->>'coluna_id', '')::uuid else t.coluna_id end;
  v_status := coalesce(p_patch->>'status',
                       case when p_patch ? 'coluna_id' and v_coluna is not null
                            then (select c.status from public.tarefa_colunas c where c.id = v_coluna) end,
                       t.status);
  update public.tarefas set
    status        = v_status,
    coluna_id     = v_coluna,
    motivo_espera = case when p_patch ? 'motivo_espera' then p_patch->>'motivo_espera' else motivo_espera end,
    prioridade    = coalesce(p_patch->>'prioridade', prioridade),
    prazo         = case when p_patch ? 'prazo' then (p_patch->>'prazo')::timestamptz else prazo end,
    lembrar_em    = case when p_patch ? 'lembrar_em' then (p_patch->>'lembrar_em')::timestamptz else lembrar_em end,
    descricao     = case when p_patch ? 'descricao' then p_patch->>'descricao' else descricao end,
    titulo        = coalesce(p_patch->>'titulo', titulo),
    posicao       = coalesce((p_patch->>'posicao')::int, posicao),
    motivo_cancelamento = case when p_patch ? 'motivo_cancelamento' then p_patch->>'motivo_cancelamento' else motivo_cancelamento end,
    resultado     = case when p_patch ? 'resultado' then p_patch->>'resultado' else resultado end
  where id = p_tarefa_id
  returning * into t;

  update public.tarefa_eventos set autor_id = p_autor_id
   where tarefa_id = p_tarefa_id and versao = t.versao and autor_id is null;
  return jsonb_build_object('ok', true, 'versao', t.versao);
end;
$$;
revoke all on function public.tarefas_api_atualizar(uuid, bigint, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.tarefas_api_atualizar(uuid, bigint, jsonb, uuid) to service_role;

-- Leitura para outro sistema (edge `tarefas-api`): tarefas do colaborador
-- (abertas + fechadas nos últimos 30 dias) e o histórico depois de `p_desde_seq`.
create or replace function public.tarefas_api_listar(p_responsavel_id uuid, p_desde_seq bigint default 0)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'tarefas', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.prazo nulls last, t.created_at)
        from public.tarefas t
       where t.responsavel_id = p_responsavel_id
         and (t.status not in ('done', 'cancelled') or t.updated_at > now() - interval '30 days')
    ), '[]'::jsonb),
    'eventos', coalesce((
      select jsonb_agg(to_jsonb(e) order by e.seq)
        from (select ev.* from public.tarefa_eventos ev
                join public.tarefas t on t.id = ev.tarefa_id
               where t.responsavel_id = p_responsavel_id and ev.seq > coalesce(p_desde_seq, 0)
               order by ev.seq limit 500) e
    ), '[]'::jsonb),
    'ultimo_seq', (select coalesce(max(ev.seq), 0) from public.tarefa_eventos ev)
  )
$$;
revoke all on function public.tarefas_api_listar(uuid, bigint) from public, anon, authenticated;
grant execute on function public.tarefas_api_listar(uuid, bigint) to service_role;

-- -----------------------------------------------------------------------------
-- 7. GRANT + RLS + policy (nada de DELETE para o app; anon não vê nada)
-- -----------------------------------------------------------------------------
alter table public.tarefa_quadros     enable row level security;
alter table public.tarefa_colunas     enable row level security;
alter table public.regras_tarefa      enable row level security;
alter table public.tarefas            enable row level security;
alter table public.tarefa_checklist   enable row level security;
alter table public.tarefa_comentarios enable row level security;
alter table public.tarefa_anexos      enable row level security;
alter table public.tarefa_eventos     enable row level security;
alter table public.tarefa_inbox       enable row level security;
alter table public.tarefa_motivos_cancelamento enable row level security;

revoke all on public.tarefa_quadros, public.tarefa_colunas, public.regras_tarefa, public.tarefas,
              public.tarefa_checklist, public.tarefa_comentarios, public.tarefa_anexos,
              public.tarefa_eventos, public.tarefa_inbox
  from anon, authenticated;
grant all on public.tarefa_quadros, public.tarefa_colunas, public.regras_tarefa, public.tarefas,
             public.tarefa_checklist, public.tarefa_comentarios, public.tarefa_anexos,
             public.tarefa_eventos, public.tarefa_inbox
  to service_role;
revoke all on public.tarefa_motivos_cancelamento from anon, authenticated;
grant all on public.tarefa_motivos_cancelamento to service_role;

-- Quem vê o quadro (A-03): 'time' e 'rotina' para quem é do time_id; 'cargo'
-- para quem tem o cargo_id; 'departamento' para quem é do departamento_id. Conta
-- inativa ou vencida não vê nenhum. As colunas seguem o quadro. A visão de outro
-- departamento (diretoria) nasce com o promo-acessos, como em tarefas_pode.
create or replace function public.tarefas_pode_ver_quadro(p_quadro_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select case q.tipo
             when 'cargo'        then u.cargo_id is not null and u.cargo_id = q.cargo_id
             when 'departamento' then u.departamento_id is not null and u.departamento_id = q.departamento_id
             else u.departamento_id is not null and u.departamento_id = q.time_id
           end
      from public.tarefa_quadros q
      join public.acesso_usuario u on u.colaborador_id = public.tarefas_meu_colaborador_id()
     where q.id = p_quadro_id), false)
$$;
revoke all on function public.tarefas_pode_ver_quadro(uuid) from public, anon;
grant execute on function public.tarefas_pode_ver_quadro(uuid) to authenticated, service_role;

-- Configuração (quadros, colunas, regras): quadro e coluna, quem vê o quadro (acima);
-- regra, qualquer colaborador ativo. Mudar é do coordenador do time pela ação
-- "Robôs/Configurar" do promo-acessos (por enquanto, TI via service_role).
grant select on public.tarefa_quadros, public.tarefa_colunas, public.regras_tarefa to authenticated;
drop policy if exists tarefa_quadros_ler on public.tarefa_quadros;
create policy tarefa_quadros_ler on public.tarefa_quadros
  for select to authenticated using (public.tarefas_pode_ver_quadro(id));
drop policy if exists tarefa_colunas_ler on public.tarefa_colunas;
create policy tarefa_colunas_ler on public.tarefa_colunas
  for select to authenticated using (public.tarefas_pode_ver_quadro(quadro_id));
-- Motivos (A-04): a lista padrão para qualquer colaborador ativo; a do quadro, para
-- quem vê o quadro. Mudar a lista é configuração (TI via service_role, depois o
-- coordenador pelo promo-acessos).
grant select on public.tarefa_motivos_cancelamento to authenticated;
drop policy if exists tarefa_motivos_cancelamento_ler on public.tarefa_motivos_cancelamento;
create policy tarefa_motivos_cancelamento_ler on public.tarefa_motivos_cancelamento
  for select to authenticated
  using (case when quadro_id is null then public.tarefas_meu_colaborador_id() is not null
              else public.tarefas_pode_ver_quadro(quadro_id) end);
drop policy if exists regras_tarefa_ler on public.regras_tarefa;
create policy regras_tarefa_ler on public.regras_tarefa
  for select to authenticated using (public.tarefas_meu_colaborador_id() is not null);

-- -----------------------------------------------------------------------------
-- Configurar regra pela tela (RG-01)
--
-- Até aqui `regras_tarefa` só tinha SELECT: a escrita era "TI via service_role"
-- (comentário acima), e sem nenhuma linha o motor fica inerte — a edge
-- `tarefas-inbox` grava o evento em `tarefa_inbox` e `tarefas_processar_evento`
-- não acha regra para casar, então nenhuma tarefa nasce.
--
-- O desenho já diz de quem é a ação: "do coordenador do time pela ação
-- Robôs/Configurar do promo-acessos". Como `acesso_pode(...)` ainda não existe,
-- o gancho abaixo deriva coordenador do dado que já existe (`acesso_usuario.chefe_id`)
-- e aceita, além dele, os papéis que o dono listar em `tarefa_config` — padrão
-- `[]`, fail-closed, para ligar papel novo sem DDL. Quando `acesso_pode` existir,
-- o corpo vira `select public.acesso_pode('tarefa_regra', 'configurar', p_time_id)`.
--
-- A escrita entra por RPC `security definer`, não por GRANT em `authenticated`:
-- assim a tabela continua fechada e a validação roda num lugar só.
create or replace function public.tarefas_pode_configurar(p_time_id text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();
  v_papeis text[];
begin
  if v_eu is null or p_time_id is null then
    return false;                                   -- sem login, inativo, vencido ou sem time
  end if;
  -- Coordenador do time: chefia ao menos uma pessoa lotada nesse departamento.
  if exists (
       select 1
         from public.acesso_usuario u
        where u.chefe_id = v_eu
          and u.departamento_id = p_time_id) then
    return true;
  end if;
  -- Papel administrativo, se o dono tiver ligado algum.
  select array(select jsonb_array_elements_text(
           public.tarefas_config('papeis_configuram_regra', '[]'::jsonb)))
    into v_papeis;
  if array_length(v_papeis, 1) is null then
    return false;
  end if;
  return exists (
    select 1
      from public.acesso_papeis p
     where p.colaborador_id = v_eu
       and p.ativo
       and (p.valido_ate is null or p.valido_ate > now())
       and p.papel = any (v_papeis));
end;
$$;

revoke all on function public.tarefas_pode_configurar(text) from public;
grant execute on function public.tarefas_pode_configurar(text) to authenticated, service_role;

-- Grava (cria ou altera) uma regra. Devolve {ok, id} ou {ok:false, error}, o
-- mesmo contrato das outras RPCs de tela. Valida com as MESMAS funções que os
-- checks da tabela usam (`tarefas_condicao_valida`, `tarefas_responsavel_valido`),
-- para a tela nunca gravar algo que o check da tabela recusaria depois.
create or replace function public.tarefas_regra_salvar(p_regra jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := nullif(p_regra->>'id', '')::uuid;
  v_time text := nullif(btrim(coalesce(p_regra->>'time_id', '')), '');
  v_time_atual text;
  v_cond jsonb := coalesce(p_regra->'condicao', '[]'::jsonb);
  v_resp jsonb := coalesce(p_regra->'responsavel', '{"tipo":"fila"}'::jsonb);
  v_check jsonb := coalesce(p_regra->'checklist_modelo', '[]'::jsonb);
  v_concl text := coalesce(nullif(p_regra->>'conclusao', ''), 'manual');
  v_evento_concl text := nullif(btrim(coalesce(p_regra->>'evento_conclusao', '')), '');
  v_chave text := nullif(btrim(coalesce(p_regra->>'chave_negocio', '')), '');
  v_sla numeric := nullif(p_regra->>'sla_horas_uteis', '')::numeric;
  -- 0.23.0. A tela antiga não manda estes quatro: ausente = fica como está.
  v_dias integer := nullif(p_regra->>'prazo_dias_uteis', '')::integer;
  v_corridas numeric := nullif(p_regra->>'prazo_horas_corridas', '')::numeric;
  v_para_cada text := nullif(btrim(coalesce(p_regra->>'para_cada', '')), '');
  v_cond_concl jsonb := coalesce(p_regra->'condicao_conclusao', '[]'::jsonb);
begin
  if v_time is null then
    return jsonb_build_object('ok', false, 'error', 'time_obrigatorio');
  end if;
  -- Alterar regra existente exige poder no time ATUAL dela e no time de destino:
  -- sem isso um coordenador moveria a regra de outro time para o seu.
  if v_id is not null then
    select r.time_id into v_time_atual from public.regras_tarefa r where r.id = v_id;
    if v_time_atual is null then
      return jsonb_build_object('ok', false, 'error', 'regra_nao_encontrada');
    end if;
    if not public.tarefas_pode_configurar(v_time_atual) then
      return jsonb_build_object('ok', false, 'error', 'sem_permissao');
    end if;
  end if;
  if not public.tarefas_pode_configurar(v_time) then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;

  if length(btrim(coalesce(p_regra->>'sistema', ''))) = 0
     or length(btrim(coalesce(p_regra->>'nome', ''))) = 0
     or length(btrim(coalesce(p_regra->>'evento', ''))) = 0
     or length(btrim(coalesce(p_regra->>'tipo', ''))) = 0
     or length(btrim(coalesce(p_regra->>'titulo_modelo', ''))) = 0 then
    return jsonb_build_object('ok', false, 'error', 'campo_obrigatorio_vazio');
  end if;
  if not public.tarefas_condicao_valida(v_cond) then
    return jsonb_build_object('ok', false, 'error', 'condicao_invalida');
  end if;
  if not public.tarefas_responsavel_valido(v_resp) then
    return jsonb_build_object('ok', false, 'error', 'responsavel_invalido');
  end if;
  if jsonb_typeof(v_check) <> 'array' then
    return jsonb_build_object('ok', false, 'error', 'checklist_invalido');
  end if;
  if v_concl not in ('manual', 'por_evento', 'no_dono') then
    return jsonb_build_object('ok', false, 'error', 'conclusao_invalida');
  end if;
  if coalesce(nullif(p_regra->>'prioridade', ''), 'medium')
       not in ('low', 'medium', 'high', 'urgent') then
    return jsonb_build_object('ok', false, 'error', 'prioridade_invalida');
  end if;
  if v_sla <= 0 or v_dias < 0 or v_corridas <= 0 then
    return jsonb_build_object('ok', false, 'error', 'sla_invalido');
  end if;
  if not public.tarefas_condicao_valida(v_cond_concl) then
    return jsonb_build_object('ok', false, 'error', 'condicao_invalida');
  end if;
  -- Os dois checks de coerência da tabela, antecipados com nome de erro legível.
  if v_concl = 'por_evento' and v_evento_concl is null then
    return jsonb_build_object('ok', false, 'error', 'evento_conclusao_obrigatorio');
  end if;
  if v_chave is null and (v_evento_concl is not null or v_para_cada is not null
       or (not p_regra ? 'para_cada' and exists (select 1 from public.regras_tarefa r where r.id = v_id and r.para_cada is not null))) then
    return jsonb_build_object('ok', false, 'error', 'chave_negocio_obrigatoria');
  end if;

  if v_id is null then
    insert into public.regras_tarefa (
      sistema, nome, evento, condicao, tipo, titulo_modelo, descricao_modelo, time_id,
      quadro_id, coluna_id, responsavel, sla_horas_uteis, prazo_campo, checklist_modelo,
      chave_negocio, conclusao, evento_conclusao, prioridade, campos_travados, ativa, chave_regra,
      prazo_dias_uteis, prazo_horas_corridas, para_cada, condicao_conclusao)
    values (
      btrim(p_regra->>'sistema'), btrim(p_regra->>'nome'), btrim(p_regra->>'evento'),
      v_cond, btrim(p_regra->>'tipo'), btrim(p_regra->>'titulo_modelo'),
      nullif(btrim(coalesce(p_regra->>'descricao_modelo', '')), ''), v_time,
      nullif(p_regra->>'quadro_id', '')::uuid, nullif(p_regra->>'coluna_id', '')::uuid,
      v_resp, v_sla, nullif(btrim(coalesce(p_regra->>'prazo_campo', '')), ''), v_check,
      v_chave, v_concl, v_evento_concl,
      coalesce(nullif(p_regra->>'prioridade', ''), 'medium'),
      coalesce((select array(select jsonb_array_elements_text(p_regra->'campos_travados'))), '{}'),
      coalesce((p_regra->>'ativa')::boolean, true),
      nullif(btrim(coalesce(p_regra->>'chave_regra', '')), ''),
      v_dias, v_corridas, v_para_cada, v_cond_concl)
    returning id into v_id;
  else
    update public.regras_tarefa set
      sistema = btrim(p_regra->>'sistema'),
      nome = btrim(p_regra->>'nome'),
      evento = btrim(p_regra->>'evento'),
      condicao = v_cond,
      tipo = btrim(p_regra->>'tipo'),
      titulo_modelo = btrim(p_regra->>'titulo_modelo'),
      descricao_modelo = nullif(btrim(coalesce(p_regra->>'descricao_modelo', '')), ''),
      time_id = v_time,
      quadro_id = nullif(p_regra->>'quadro_id', '')::uuid,
      coluna_id = nullif(p_regra->>'coluna_id', '')::uuid,
      responsavel = v_resp,
      sla_horas_uteis = v_sla,
      prazo_campo = nullif(btrim(coalesce(p_regra->>'prazo_campo', '')), ''),
      checklist_modelo = v_check,
      chave_negocio = v_chave,
      conclusao = v_concl,
      evento_conclusao = v_evento_concl,
      prioridade = coalesce(nullif(p_regra->>'prioridade', ''), 'medium'),
      campos_travados =
        coalesce((select array(select jsonb_array_elements_text(p_regra->'campos_travados'))), '{}'),
      ativa = coalesce((p_regra->>'ativa')::boolean, true),
      prazo_dias_uteis = case when p_regra ? 'prazo_dias_uteis' then v_dias else prazo_dias_uteis end,
      prazo_horas_corridas = case when p_regra ? 'prazo_horas_corridas' then v_corridas else prazo_horas_corridas end,
      para_cada = case when p_regra ? 'para_cada' then v_para_cada else para_cada end,
      condicao_conclusao = case when p_regra ? 'condicao_conclusao' then v_cond_concl else condicao_conclusao end,
      atualizado_em = now()
    where id = v_id;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

revoke all on function public.tarefas_regra_salvar(jsonb) from public;
grant execute on function public.tarefas_regra_salvar(jsonb) to authenticated, service_role;

-- Desligar é o caminho normal (`ativa=false`): a regra fica no histórico e as
-- tarefas que ela gerou continuam apontando para ela (`tarefas.regra_id`).
-- Apagar de verdade só quando a regra nunca gerou tarefa — senão o FK barraria
-- e o histórico perderia a origem.
create or replace function public.tarefas_regra_remover(p_id uuid, p_apagar boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_time text;
  v_usos integer;
begin
  select r.time_id into v_time from public.regras_tarefa r where r.id = p_id;
  if v_time is null then
    return jsonb_build_object('ok', false, 'error', 'regra_nao_encontrada');
  end if;
  if not public.tarefas_pode_configurar(v_time) then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  if not p_apagar then
    update public.regras_tarefa set ativa = false, atualizado_em = now() where id = p_id;
    return jsonb_build_object('ok', true, 'desligada', true);
  end if;
  select count(*) into v_usos from public.tarefas t where t.regra_id = p_id;
  if v_usos > 0 then
    return jsonb_build_object('ok', false, 'error', 'regra_com_tarefas', 'tarefas', v_usos);
  end if;
  delete from public.regras_tarefa where id = p_id;
  return jsonb_build_object('ok', true, 'apagada', true);
end;
$$;

revoke all on function public.tarefas_regra_remover(uuid, boolean) from public;
grant execute on function public.tarefas_regra_remover(uuid, boolean) to authenticated, service_role;

-- Tarefas: o app grava só as colunas de trabalho; origem, regra, conclusão,
-- travas e versão são da regra/gatilho. A chave idempotente da tela (duplo envio
-- do "+") entra só no espaço `tela:<criado_por_id>:` (policy abaixo): a chave de
-- regra é `<regra_id>:<chave de negócio>` e a tela não consegue ocupá-la.
grant select on public.tarefas to authenticated;
grant insert (sistema, tipo, titulo, descricao, responsavel_id, time_id, criado_por_id, quadro_id, coluna_id,
              posicao, status, motivo_espera, prioridade, etiquetas, prazo, lembrar_em, inicio_previsto,
              fim_previsto, recurso_id, ref_tipo, ref_id, pedido_id, item_id, os_id, compra_id,
              estimativa_minutos, chave_idempotencia)
  on public.tarefas to authenticated;
drop policy if exists tarefas_ler on public.tarefas;
create policy tarefas_ler on public.tarefas
  for select to authenticated
  using (public.tarefas_pode('ler', responsavel_id, criado_por_id, time_id));
drop policy if exists tarefas_criar on public.tarefas;
create policy tarefas_criar on public.tarefas
  for insert to authenticated
  with check (
    criado_por_id = public.tarefas_meu_colaborador_id()
    and regra_id is null and conclusao = 'manual'
    and (chave_idempotencia is null
         or starts_with(chave_idempotencia, 'tela:' || criado_por_id::text || ':'))
  );
drop policy if exists tarefas_editar on public.tarefas;
create policy tarefas_editar on public.tarefas
  for update to authenticated
  using (public.tarefas_pode('editar', responsavel_id, criado_por_id, time_id))
  with check (public.tarefas_pode('editar', responsavel_id, criado_por_id, time_id));

grant update (titulo, descricao, responsavel_id, quadro_id, coluna_id, posicao, status, motivo_espera,
              prioridade, etiquetas, prazo, lembrar_em, avisado_em, inicio_previsto, fim_previsto,
              recurso_id, motivo_cancelamento, resultado, estimativa_minutos)
  on public.tarefas to authenticated;

-- Checklist, comentários e anexos seguem a tarefa.
create or replace function public.tarefas_pode_na_tarefa(p_acao text, p_tarefa_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select public.tarefas_pode(p_acao, t.responsavel_id, t.criado_por_id, t.time_id)
      from public.tarefas t where t.id = p_tarefa_id), false)
$$;
revoke all on function public.tarefas_pode_na_tarefa(text, uuid) from public, anon;
grant execute on function public.tarefas_pode_na_tarefa(text, uuid) to authenticated, service_role;

grant select, insert on public.tarefa_checklist to authenticated;
grant update (feito, feito_por_id, feito_em, item, posicao) on public.tarefa_checklist to authenticated;
drop policy if exists tarefa_checklist_ler on public.tarefa_checklist;
create policy tarefa_checklist_ler on public.tarefa_checklist
  for select to authenticated using (public.tarefas_pode_na_tarefa('ler', tarefa_id));
drop policy if exists tarefa_checklist_criar on public.tarefa_checklist;
create policy tarefa_checklist_criar on public.tarefa_checklist
  for insert to authenticated with check (public.tarefas_pode_na_tarefa('editar', tarefa_id));
drop policy if exists tarefa_checklist_editar on public.tarefa_checklist;
create policy tarefa_checklist_editar on public.tarefa_checklist
  for update to authenticated
  using (public.tarefas_pode_na_tarefa('editar', tarefa_id))
  with check (public.tarefas_pode_na_tarefa('editar', tarefa_id)
              and (feito_por_id is null or feito_por_id = public.tarefas_meu_colaborador_id()));

grant select, insert on public.tarefa_comentarios to authenticated;
drop policy if exists tarefa_comentarios_ler on public.tarefa_comentarios;
create policy tarefa_comentarios_ler on public.tarefa_comentarios
  for select to authenticated using (public.tarefas_pode_na_tarefa('ler', tarefa_id));
drop policy if exists tarefa_comentarios_criar on public.tarefa_comentarios;
create policy tarefa_comentarios_criar on public.tarefa_comentarios
  for insert to authenticated
  with check (autor_tipo = 'pessoa' and robo_id is null
              and autor_id = public.tarefas_meu_colaborador_id() and public.tarefas_pode_na_tarefa('comentar', tarefa_id));

grant select, insert on public.tarefa_anexos to authenticated;
drop policy if exists tarefa_anexos_ler on public.tarefa_anexos;
create policy tarefa_anexos_ler on public.tarefa_anexos
  for select to authenticated using (public.tarefas_pode_na_tarefa('ler', tarefa_id));
drop policy if exists tarefa_anexos_criar on public.tarefa_anexos;
create policy tarefa_anexos_criar on public.tarefa_anexos
  for insert to authenticated
  with check (enviado_por_id = public.tarefas_meu_colaborador_id() and public.tarefas_pode_na_tarefa('editar', tarefa_id));

-- Cronômetro (A-06): iniciar, pausar e lançar minutos à mão. Tempo gasto só muda
-- por aqui (o app não tem GRANT na coluna); cada passo entra no histórico pelo
-- gatilho (dados.cronometro / tempo_gasto_minutos). Não mexe em pontos.
create or replace function public.tarefas_cronometro(p_tarefa_id uuid, p_acao text, p_minutos int default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tarefas%rowtype;
begin
  if public.tarefas_meu_colaborador_id() is null or not public.tarefas_pode_na_tarefa('editar', p_tarefa_id) then
    raise exception 'sem permissão na tarefa %', p_tarefa_id using errcode = '42501', hint = 'sem_permissao';
  end if;
  select * into t from public.tarefas where id = p_tarefa_id for update;
  if p_acao = 'iniciar' then
    if t.status in ('done', 'cancelled') then
      raise exception 'tarefa % está fechada', p_tarefa_id using errcode = 'P0001', hint = 'tarefa_fechada';
    end if;
    update public.tarefas set cronometro_iniciado_em = coalesce(cronometro_iniciado_em, now())
     where id = p_tarefa_id and cronometro_iniciado_em is null;
  elsif p_acao = 'pausar' then
    update public.tarefas
       set tempo_gasto_minutos = tempo_gasto_minutos
             + greatest(0, round(extract(epoch from (now() - cronometro_iniciado_em)) / 60))::int,
           cronometro_iniciado_em = null
     where id = p_tarefa_id and cronometro_iniciado_em is not null;
  elsif p_acao = 'lancar' then
    if p_minutos is null or p_minutos not between 1 and 1440 then
      raise exception 'minutos fora de 1..1440' using errcode = 'P0001', hint = 'minutos_invalidos';
    end if;
    update public.tarefas set tempo_gasto_minutos = tempo_gasto_minutos + p_minutos where id = p_tarefa_id;
  else
    raise exception 'ação % desconhecida', p_acao using errcode = 'P0001', hint = 'acao_invalida';
  end if;
  select * into t from public.tarefas where id = p_tarefa_id;
  return jsonb_build_object('tempo_gasto_minutos', t.tempo_gasto_minutos,
                            'cronometro_iniciado_em', t.cronometro_iniciado_em, 'versao', t.versao);
end;
$$;
revoke all on function public.tarefas_cronometro(uuid, text, int) from public, anon;
grant execute on function public.tarefas_cronometro(uuid, text, int) to authenticated, service_role;

-- Anexos no Storage (A-06): bucket privado `tarefas-anexos`, até 25 MB, caminho
-- `<tarefa_id>/<sha256>-<nome>`. Lê quem vê a tarefa; envia quem edita; ninguém
-- troca nem apaga pelo app (sem policy de update/delete). Só onde há Storage.
create or replace function public.tarefas_pode_no_anexo(p_acao text, p_caminho text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case when p_caminho ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+$'
              then public.tarefas_pode_na_tarefa(p_acao, split_part(p_caminho, '/', 1)::uuid)
              else false end
$$;
revoke all on function public.tarefas_pode_no_anexo(text, text) from public, anon;
grant execute on function public.tarefas_pode_no_anexo(text, text) to authenticated, service_role;
do $$ begin
  if to_regclass('storage.objects') is not null then
    execute $q$insert into storage.buckets (id, name, public, file_size_limit)
               values ('tarefas-anexos', 'tarefas-anexos', false, 26214400)
               on conflict (id) do update set public = false, file_size_limit = 26214400$q$;
    execute 'drop policy if exists tarefas_anexos_ler on storage.objects';
    execute $q$create policy tarefas_anexos_ler on storage.objects for select to authenticated
               using (bucket_id = 'tarefas-anexos' and public.tarefas_pode_no_anexo('ler', name))$q$;
    execute 'drop policy if exists tarefas_anexos_enviar on storage.objects';
    execute $q$create policy tarefas_anexos_enviar on storage.objects for insert to authenticated
               with check (bucket_id = 'tarefas-anexos' and public.tarefas_pode_no_anexo('editar', name))$q$;
  end if;
end $$;

-- Histórico: só leitura para quem vê a tarefa (escrita pelo gatilho).
grant select on public.tarefa_eventos to authenticated;
drop policy if exists tarefa_eventos_ler on public.tarefa_eventos;
create policy tarefa_eventos_ler on public.tarefa_eventos
  for select to authenticated using (public.tarefas_pode_na_tarefa('ler', tarefa_id));

-- tarefa_inbox: sem policy para authenticated/anon (só service_role, que ignora RLS).

-- ---------------------------------------------------------------------------
-- 8. Robôs por coluna (plano 200, A-19 a A-22)
-- ---------------------------------------------------------------------------
-- Robô = gatilho + condição (árvore do A-21) + lista de ações, configurado por
-- quadro (o Bitrix tinha ~300 robôs de estágio; aqui eles viram linhas, sem código).
--   gatilho        entrar_coluna | sair_coluna (coluna_id), criada, comentario,
--                  campo_mudou (campo), prazo_vencido, evento (evento + regra_id +
--                  chave_negocio: "mover por evento", A-22)
--   acoes          [{"acao":"mover","coluna_id":...}, {"acao":"avisar","modelo_id":...},
--                   {"acao":"atribuir","responsavel":{...}}, {"acao":"comentar","texto":...},
--                   {"acao":"cancelar","motivo":...}, {"acao":"criar_tarefa","titulo":...,
--                   "sistema"?: outro sistema vira o evento tarefa.solicitada}]
-- Disparo na MESMA transação da mudança (fila tarefa_robo_execucoes, chave única):
-- o mesmo fato nunca dispara duas vezes, sair e voltar à coluna é fato novo (versão
-- da tarefa na chave). Cascata: o robô que mexe na tarefa dispara outros até o 3º
-- nível; o 4º é gravado como ignorado (profundidade_maxima), não roda.
-- Execução: tarefas_robos_rodar() (pg_cron a cada minuto, se existir). Cada execução
-- roda num subbloco: falhou, desfaz TODAS as ações dela, grava os passos e o erro e
-- tenta de novo em 30 s, 1, 2 e 4 min; na 5ª falha vira 'morta' e abre "Tratar robô
-- parado" para o coordenador do time (tarefa_config). A tarefa nunca se perde: ela
-- fica onde estava. Robô não se apaga: desliga (ativo = false); toda versão é copiada.

-- Modelos de aviso (A-20, "avisar"): só modelo aprovado sai. Quem aprova é decisão
-- do dono (aprovado_por_id/aprovado_em, gravados pelo servidor).
create table if not exists public.tarefa_modelos_aviso (
  id               uuid primary key default gen_random_uuid(),
  sistema          text not null,
  nome             text not null check (length(btrim(nome)) > 0),
  canal            text not null default 'interno' check (canal in ('interno', 'whatsapp', 'email')),
  texto            text not null check (length(btrim(texto)) between 1 and 2000),
  ativo            boolean not null default true,
  aprovado_por_id  uuid,
  aprovado_em      timestamptz,
  criado_em        timestamptz not null default now()
);

-- Ação válida (o robô inválido é recusado ao gravar, não descoberto ao rodar).
create or replace function public.tarefas_robo_acao_valida(a jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(a) = 'object' and case a->>'acao'
    when 'mover'        then (a->>'coluna_id') ~* '^[0-9a-f-]{36}$'
    when 'avisar'       then (a->>'modelo_id') ~* '^[0-9a-f-]{36}$'
                             and coalesce(a->>'para', 'responsavel') in ('responsavel', 'criador')
    when 'atribuir'     then public.tarefas_responsavel_valido(a->'responsavel')
    when 'comentar'     then length(btrim(coalesce(a->>'texto', ''))) between 1 and 2000
    when 'cancelar'     then length(btrim(coalesce(a->>'motivo', ''))) > 0
    when 'criar_tarefa' then length(btrim(coalesce(a->>'titulo', ''))) > 0
                             and (a->'responsavel' is null or public.tarefas_responsavel_valido(a->'responsavel'))
                             and (a->'prazo_horas_uteis' is null or jsonb_typeof(a->'prazo_horas_uteis') = 'number')
    else false end
$$;

create table if not exists public.tarefa_robos (
  id             uuid primary key default gen_random_uuid(),
  sistema        text not null,
  quadro_id      uuid references public.tarefa_quadros(id),
  nome           text not null check (length(btrim(nome)) > 0),
  gatilho        text not null check (gatilho in ('entrar_coluna', 'sair_coluna', 'criada', 'comentario',
                                                  'campo_mudou', 'prazo_vencido', 'evento')),
  coluna_id      uuid references public.tarefa_colunas(id),
  campo          text,
  evento         text,
  regra_id       uuid references public.regras_tarefa(id),
  chave_negocio  text,
  condicao       jsonb not null default '[]'::jsonb check (public.tarefas_condicao_valida(condicao)),
  acoes          jsonb not null check (jsonb_typeof(acoes) = 'array' and jsonb_array_length(acoes) between 1 and 10),
  ativo          boolean not null default true,
  versao         int not null default 1,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  check (gatilho not in ('entrar_coluna', 'sair_coluna') or coluna_id is not null),
  check (gatilho = 'evento' or quadro_id is not null),
  check (gatilho <> 'campo_mudou' or campo in ('status', 'prioridade', 'responsavel_id', 'prazo', 'etiquetas',
                                                'titulo', 'descricao', 'coluna_id', 'motivo_espera', 'resultado')),
  check (gatilho <> 'evento' or (length(btrim(coalesce(evento, ''))) > 0 and regra_id is not null
                                 and length(btrim(coalesce(chave_negocio, ''))) > 0))
);
do $$ begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.tarefa_robos'::regclass and conname = 'tarefa_robos_acoes_validas') then
    alter table public.tarefa_robos add constraint tarefa_robos_acoes_validas
      check (jsonb_typeof(acoes) = 'array'
             and public.tarefas_robo_acao_valida(acoes->0)
             and (jsonb_array_length(acoes) < 2 or public.tarefas_robo_acao_valida(acoes->1))
             and (jsonb_array_length(acoes) < 3 or public.tarefas_robo_acao_valida(acoes->2))
             and (jsonb_array_length(acoes) < 4 or public.tarefas_robo_acao_valida(acoes->3))
             and (jsonb_array_length(acoes) < 5 or public.tarefas_robo_acao_valida(acoes->4))
             and (jsonb_array_length(acoes) < 6 or public.tarefas_robo_acao_valida(acoes->5))
             and (jsonb_array_length(acoes) < 7 or public.tarefas_robo_acao_valida(acoes->6))
             and (jsonb_array_length(acoes) < 8 or public.tarefas_robo_acao_valida(acoes->7))
             and (jsonb_array_length(acoes) < 9 or public.tarefas_robo_acao_valida(acoes->8))
             and (jsonb_array_length(acoes) < 10 or public.tarefas_robo_acao_valida(acoes->9)));
  end if;
end $$;
create index if not exists tarefa_robos_quadro_idx on public.tarefa_robos (quadro_id, gatilho) where ativo;
create index if not exists tarefa_robos_evento_idx on public.tarefa_robos (evento) where ativo and gatilho = 'evento';
-- tarefa_robos_quadro_idx é parcial (where ativo): não serve à conferência da chave estrangeira.
create index if not exists tarefa_robos_quadro_id_idx on public.tarefa_robos (quadro_id);
create index if not exists tarefa_robos_coluna_id_idx on public.tarefa_robos (coluna_id);
create index if not exists tarefa_robos_regra_id_idx on public.tarefa_robos (regra_id);

-- Cada versão do robô fica guardada (quem mudou o quê, e qual versão rodou cada execução).
create table if not exists public.tarefa_robo_versoes (
  robo_id    uuid not null references public.tarefa_robos(id),
  versao     int not null,
  dados      jsonb not null,
  gravado_em timestamptz not null default now(),
  primary key (robo_id, versao)
);

create table if not exists public.tarefa_robo_execucoes (
  id               uuid primary key default gen_random_uuid(),
  robo_id          uuid not null references public.tarefa_robos(id),
  robo_versao      int not null,
  tarefa_id        uuid not null references public.tarefas(id),
  gatilho          text not null,
  chave_unica      text not null unique,
  profundidade     int not null default 1,
  status           text not null default 'pendente'
                   check (status in ('pendente', 'ok', 'erro', 'morta', 'ignorada')),
  tentativas       int not null default 0,
  proxima_em       timestamptz not null default now(),
  ultimo_erro      text,
  dados            jsonb not null default '{}'::jsonb,
  tarefa_alerta_id uuid references public.tarefas(id),
  criado_em        timestamptz not null default now(),
  terminada_em     timestamptz
);
create index if not exists tarefa_robo_execucoes_fila_idx
  on public.tarefa_robo_execucoes (proxima_em) where status in ('pendente', 'erro');
create index if not exists tarefa_robo_execucoes_tarefa_idx on public.tarefa_robo_execucoes (tarefa_id, criado_em);
create index if not exists tarefa_robo_execucoes_robo_id_idx on public.tarefa_robo_execucoes (robo_id);
create index if not exists tarefa_robo_execucoes_tarefa_alerta_id_idx on public.tarefa_robo_execucoes (tarefa_alerta_id);

create table if not exists public.tarefa_robo_passos (
  id           bigint generated always as identity primary key,
  execucao_id  uuid not null references public.tarefa_robo_execucoes(id),
  tentativa    int not null,
  ordem        int not null,
  acao         text,
  status       text not null check (status in ('ok', 'pulado', 'sem_destino', 'erro', 'desfeito')),
  detalhe      jsonb not null default '{}'::jsonb,
  erro         text,
  criado_em    timestamptz not null default now()
);
create index if not exists tarefa_robo_passos_execucao_idx on public.tarefa_robo_passos (execucao_id, tentativa, ordem);

alter table public.tarefa_modelos_aviso enable row level security;
alter table public.tarefa_robos enable row level security;
alter table public.tarefa_robo_versoes enable row level security;
alter table public.tarefa_robo_execucoes enable row level security;
alter table public.tarefa_robo_passos enable row level security;
revoke all on public.tarefa_modelos_aviso, public.tarefa_robos, public.tarefa_robo_versoes,
              public.tarefa_robo_execucoes, public.tarefa_robo_passos from anon, authenticated;
grant all on public.tarefa_modelos_aviso, public.tarefa_robos, public.tarefa_robo_versoes,
             public.tarefa_robo_execucoes, public.tarefa_robo_passos to service_role;
-- O app LÊ os robôs, execuções e passos dos quadros que vê (tela "robôs" e o histórico do
-- cartão); quem grava é o servidor (configuração do coordenador passa por função/edge).
grant select on public.tarefa_modelos_aviso, public.tarefa_robos, public.tarefa_robo_versoes,
                public.tarefa_robo_execucoes, public.tarefa_robo_passos to authenticated;
drop policy if exists tarefa_modelos_aviso_ler on public.tarefa_modelos_aviso;
create policy tarefa_modelos_aviso_ler on public.tarefa_modelos_aviso
  for select to authenticated using (public.tarefas_meu_colaborador_id() is not null);
drop policy if exists tarefa_robos_ler on public.tarefa_robos;
create policy tarefa_robos_ler on public.tarefa_robos
  for select to authenticated using (quadro_id is not null and public.tarefas_pode_ver_quadro(quadro_id));
drop policy if exists tarefa_robo_versoes_ler on public.tarefa_robo_versoes;
create policy tarefa_robo_versoes_ler on public.tarefa_robo_versoes
  for select to authenticated using (exists (select 1 from public.tarefa_robos r where r.id = robo_id));
drop policy if exists tarefa_robo_execucoes_ler on public.tarefa_robo_execucoes;
create policy tarefa_robo_execucoes_ler on public.tarefa_robo_execucoes
  for select to authenticated using (exists (select 1 from public.tarefa_robos r where r.id = robo_id));
drop policy if exists tarefa_robo_passos_ler on public.tarefa_robo_passos;
create policy tarefa_robo_passos_ler on public.tarefa_robo_passos
  for select to authenticated using (exists (select 1 from public.tarefa_robo_execucoes e where e.id = execucao_id));

-- RG-02 — configurar robô pela tela. A tabela só tem policy de SELECT (o comentário
-- acima diz "quem grava é o servidor: configuração do coordenador passa por
-- função/edge"), então a escrita vem por estas funções, com a mesma permissão das
-- regras (`tarefas_pode_configurar`, seção 7). Robô NÃO se apaga — o desenho do
-- motor (comentário da seção 8) manda desligar, para o histórico de versões e de
-- execuções continuar fazendo sentido; por isso aqui só há ligar/desligar.
create or replace function public.tarefas_robo_salvar(p_robo jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id        uuid  := nullif(btrim(coalesce(p_robo->>'id', '')), '')::uuid;
  v_quadro    uuid  := nullif(btrim(coalesce(p_robo->>'quadro_id', '')), '')::uuid;
  v_gatilho   text  := btrim(coalesce(p_robo->>'gatilho', ''));
  v_acoes     jsonb := coalesce(p_robo->'acoes', '[]'::jsonb);
  v_condicao  jsonb := coalesce(p_robo->'condicao', '[]'::jsonb);
  v_coluna    uuid  := nullif(btrim(coalesce(p_robo->>'coluna_id', '')), '')::uuid;
  v_campo     text  := nullif(btrim(coalesce(p_robo->>'campo', '')), '');
  v_evento    text  := nullif(btrim(coalesce(p_robo->>'evento', '')), '');
  v_regra     uuid  := nullif(btrim(coalesce(p_robo->>'regra_id', '')), '')::uuid;
  v_chave     text  := nullif(btrim(coalesce(p_robo->>'chave_negocio', '')), '');
  v_time      text;
  v_time_atual text;
  v_acao      jsonb;
  v_modelo    uuid;
begin
  if v_quadro is null then
    return jsonb_build_object('ok', false, 'error', 'quadro_obrigatorio');
  end if;
  select q.time_id into v_time from public.tarefa_quadros q where q.id = v_quadro;
  if v_time is null then
    return jsonb_build_object('ok', false, 'error', 'quadro_nao_encontrado');
  end if;

  -- Alterar confere o time ATUAL e o de destino: sem isso, quem manda num quadro
  -- puxaria para ele o robô de outro time só trocando o `quadro_id`.
  if v_id is not null then
    select q.time_id into v_time_atual
      from public.tarefa_robos r join public.tarefa_quadros q on q.id = r.quadro_id
     where r.id = v_id;
    if v_time_atual is null then
      return jsonb_build_object('ok', false, 'error', 'robo_nao_encontrado');
    end if;
    if not public.tarefas_pode_configurar(v_time_atual) then
      return jsonb_build_object('ok', false, 'error', 'sem_permissao');
    end if;
  end if;
  if not public.tarefas_pode_configurar(v_time) then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;

  if length(btrim(coalesce(p_robo->>'sistema', ''))) = 0
     or length(btrim(coalesce(p_robo->>'nome', ''))) = 0 then
    return jsonb_build_object('ok', false, 'error', 'campo_obrigatorio_vazio');
  end if;
  if v_gatilho not in ('entrar_coluna', 'sair_coluna', 'criada', 'comentario',
                       'campo_mudou', 'prazo_vencido', 'evento') then
    return jsonb_build_object('ok', false, 'error', 'gatilho_invalido');
  end if;
  if v_gatilho in ('entrar_coluna', 'sair_coluna') and v_coluna is null then
    return jsonb_build_object('ok', false, 'error', 'coluna_obrigatoria');
  end if;
  if v_coluna is not null and not exists (
       select 1 from public.tarefa_colunas c where c.id = v_coluna and c.quadro_id = v_quadro) then
    return jsonb_build_object('ok', false, 'error', 'coluna_de_outro_quadro');
  end if;
  if v_gatilho = 'campo_mudou' and coalesce(v_campo, '') not in
       ('status', 'prioridade', 'responsavel_id', 'prazo', 'etiquetas',
        'titulo', 'descricao', 'coluna_id', 'motivo_espera', 'resultado') then
    return jsonb_build_object('ok', false, 'error', 'campo_invalido');
  end if;
  -- O gatilho `evento` exige a regra e a chave que casam o evento com a tarefa.
  if v_gatilho = 'evento' and (v_evento is null or v_regra is null or v_chave is null) then
    return jsonb_build_object('ok', false, 'error', 'evento_incompleto');
  end if;
  if v_regra is not null and not exists (select 1 from public.regras_tarefa g where g.id = v_regra) then
    return jsonb_build_object('ok', false, 'error', 'regra_nao_encontrada');
  end if;
  if not public.tarefas_condicao_valida(v_condicao) then
    return jsonb_build_object('ok', false, 'error', 'condicao_invalida');
  end if;
  if jsonb_typeof(v_acoes) <> 'array' or jsonb_array_length(v_acoes) < 1 then
    return jsonb_build_object('ok', false, 'error', 'sem_acao');
  end if;
  if jsonb_array_length(v_acoes) > 10 then
    return jsonb_build_object('ok', false, 'error', 'acoes_demais');
  end if;

  for v_acao in select * from jsonb_array_elements(v_acoes) loop
    if not public.tarefas_robo_acao_valida(v_acao) then
      return jsonb_build_object('ok', false, 'error', 'acao_invalida', 'acao', v_acao->>'acao');
    end if;
    -- "mover" para coluna de outro quadro passa no check da ação (que só olha o
    -- formato do id) e só quebraria ao rodar, com a tarefa já parada.
    if v_acao->>'acao' = 'mover' and not exists (
         select 1 from public.tarefa_colunas c
          where c.id = (v_acao->>'coluna_id')::uuid and c.quadro_id = v_quadro) then
      return jsonb_build_object('ok', false, 'error', 'coluna_de_outro_quadro');
    end if;
    -- "avisar" com modelo não aprovado monta um robô que nunca avisa: o motor
    -- exige modelo aprovado na hora de executar.
    if v_acao->>'acao' = 'avisar' then
      v_modelo := (v_acao->>'modelo_id')::uuid;
      if not exists (select 1 from public.tarefa_modelos_aviso m
                      where m.id = v_modelo and m.ativo and m.aprovado_em is not null) then
        return jsonb_build_object('ok', false, 'error', 'modelo_nao_aprovado');
      end if;
    end if;
  end loop;

  if v_id is null then
    insert into public.tarefa_robos
      (sistema, quadro_id, nome, gatilho, coluna_id, campo, evento, regra_id,
       chave_negocio, condicao, acoes, ativo)
    values
      (btrim(p_robo->>'sistema'), v_quadro, btrim(p_robo->>'nome'), v_gatilho, v_coluna,
       v_campo, v_evento, v_regra, v_chave, v_condicao, v_acoes,
       coalesce((p_robo->>'ativo')::boolean, true))
    returning id into v_id;
  else
    update public.tarefa_robos set
      sistema       = btrim(p_robo->>'sistema'),
      quadro_id     = v_quadro,
      nome          = btrim(p_robo->>'nome'),
      gatilho       = v_gatilho,
      coluna_id     = v_coluna,
      campo         = v_campo,
      evento        = v_evento,
      regra_id      = v_regra,
      chave_negocio = v_chave,
      condicao      = v_condicao,
      acoes         = v_acoes,
      ativo         = coalesce((p_robo->>'ativo')::boolean, ativo)
    where id = v_id;
  end if;

  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;
revoke all on function public.tarefas_robo_salvar(jsonb) from public;
grant execute on function public.tarefas_robo_salvar(jsonb) to authenticated, service_role;

-- Ligar/desligar. Não há apagar de propósito: ver o comentário acima.
create or replace function public.tarefas_robo_ligar(p_id uuid, p_ativo boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_time text;
begin
  select q.time_id into v_time
    from public.tarefa_robos r join public.tarefa_quadros q on q.id = r.quadro_id
   where r.id = p_id;
  if v_time is null then
    return jsonb_build_object('ok', false, 'error', 'robo_nao_encontrado');
  end if;
  if not public.tarefas_pode_configurar(v_time) then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  update public.tarefa_robos set ativo = p_ativo where id = p_id;
  return jsonb_build_object('ok', true, 'ativo', p_ativo);
end;
$$;
revoke all on function public.tarefas_robo_ligar(uuid, boolean) from public;
grant execute on function public.tarefas_robo_ligar(uuid, boolean) to authenticated, service_role;

-- Modelos de aviso pela tela (RG-04). `tarefa_modelos_aviso` só tem GRANT de
-- `select`: sem estas funções, o único jeito de cadastrar um modelo era
-- `service_role`, e por isso a tabela está vazia e a ação "avisar" do robô é
-- inalcançável — o formulário do robô desabilita "+ avisar" quando não há
-- modelo aprovado, que é sempre.
--
-- São DUAS permissões diferentes de propósito:
--  - ESCREVER o modelo é de quem configura robô (coordenador de algum time);
--  - APROVAR é do dono, porque o texto aprovado sai da empresa por WhatsApp ou
--    e-mail. O comentário da tabela já dizia isso ("quem aprova é decisão do
--    dono"); aqui o critério é `tarefa_config('papeis_aprovam_aviso')`,
--    fail-closed como `papeis_configuram_regra`: enquanto o dono não listar um
--    papel, ninguém aprova pela tela e o cadastro fica "aguardando aprovação".

-- Configura robô/regra em ALGUM time: o modelo de aviso é por sistema, não por
-- time, então não há `p_time_id` para perguntar.
create or replace function public.tarefas_pode_configurar_algum()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();
  v_papeis text[];
begin
  if v_eu is null then
    return false;
  end if;
  -- Coordenador de qualquer time: chefia ao menos uma pessoa lotada em algum.
  if exists (select 1 from public.acesso_usuario u
              where u.chefe_id = v_eu and u.departamento_id is not null) then
    return true;
  end if;
  select array(select jsonb_array_elements_text(
           public.tarefas_config('papeis_configuram_regra', '[]'::jsonb)))
    into v_papeis;
  if array_length(v_papeis, 1) is null then
    return false;
  end if;
  return exists (
    select 1 from public.acesso_papeis p
     where p.colaborador_id = v_eu
       and p.ativo
       and (p.valido_ate is null or p.valido_ate > now())
       and p.papel = any (v_papeis));
end;
$$;
revoke all on function public.tarefas_pode_configurar_algum() from public;
grant execute on function public.tarefas_pode_configurar_algum() to authenticated, service_role;

-- Aprova texto de aviso. Fail-closed: sem papel listado pelo dono, ninguém.
create or replace function public.tarefas_pode_aprovar_aviso()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();
  v_papeis text[];
begin
  if v_eu is null then
    return false;
  end if;
  select array(select jsonb_array_elements_text(
           public.tarefas_config('papeis_aprovam_aviso', '[]'::jsonb)))
    into v_papeis;
  if array_length(v_papeis, 1) is null then
    return false;                                   -- o dono ainda não ligou ninguém
  end if;
  return exists (
    select 1 from public.acesso_papeis p
     where p.colaborador_id = v_eu
       and p.ativo
       and (p.valido_ate is null or p.valido_ate > now())
       and p.papel = any (v_papeis));
end;
$$;
revoke all on function public.tarefas_pode_aprovar_aviso() from public;
grant execute on function public.tarefas_pode_aprovar_aviso() to authenticated, service_role;

-- Grava (cria ou altera) um modelo de aviso. Valida com os MESMOS limites dos
-- checks da tabela, para a tela nunca gravar o que o check recusaria depois.
-- Mexer no texto ou no canal de um modelo JÁ APROVADO derruba a aprovação: do
-- contrário bastaria aprovar "oi" e depois trocar o texto por qualquer coisa.
create or replace function public.tarefas_modelo_aviso_salvar(p_modelo jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id      uuid := nullif(p_modelo->>'id', '')::uuid;
  v_sistema text := btrim(coalesce(p_modelo->>'sistema', ''));
  v_nome    text := btrim(coalesce(p_modelo->>'nome', ''));
  v_canal   text := coalesce(nullif(btrim(coalesce(p_modelo->>'canal', '')), ''), 'interno');
  v_texto   text := btrim(coalesce(p_modelo->>'texto', ''));
  v_ativo   boolean := coalesce((p_modelo->>'ativo')::boolean, true);
  v_antes   public.tarefa_modelos_aviso%rowtype;
  v_caiu    boolean := false;
begin
  if not public.tarefas_pode_configurar_algum() then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  if v_sistema = '' or v_nome = '' or v_texto = '' then
    return jsonb_build_object('ok', false, 'error', 'campo_obrigatorio_vazio');
  end if;
  if v_canal not in ('interno', 'whatsapp', 'email') then
    return jsonb_build_object('ok', false, 'error', 'canal_invalido');
  end if;
  if length(v_texto) > 2000 then
    return jsonb_build_object('ok', false, 'error', 'texto_longo_demais');
  end if;

  if v_id is null then
    insert into public.tarefa_modelos_aviso (sistema, nome, canal, texto, ativo)
    values (v_sistema, v_nome, v_canal, v_texto, v_ativo)
    returning id into v_id;
    -- Nasce sem aprovação: o robô não pode usá-lo ainda, e a tela diz isso.
    return jsonb_build_object('ok', true, 'id', v_id, 'aprovado', false);
  end if;

  select * into v_antes from public.tarefa_modelos_aviso where id = v_id;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'modelo_nao_encontrado');
  end if;
  v_caiu := v_antes.aprovado_em is not null
            and (v_antes.texto is distinct from v_texto or v_antes.canal is distinct from v_canal);

  update public.tarefa_modelos_aviso
     set sistema = v_sistema,
         nome    = v_nome,
         canal   = v_canal,
         texto   = v_texto,
         ativo   = v_ativo,
         aprovado_em     = case when v_caiu then null else aprovado_em end,
         aprovado_por_id = case when v_caiu then null else aprovado_por_id end
   where id = v_id;

  return jsonb_build_object('ok', true, 'id', v_id, 'aprovacao_caiu', v_caiu,
                            'aprovado', not v_caiu and v_antes.aprovado_em is not null);
end;
$$;
revoke all on function public.tarefas_modelo_aviso_salvar(jsonb) from public;
grant execute on function public.tarefas_modelo_aviso_salvar(jsonb) to authenticated, service_role;

-- Aprova ou tira a aprovação. Guarda QUEM aprovou, que é o ponto da coluna
-- `aprovado_por_id`: o texto sai para fora da empresa com um nome por trás.
create or replace function public.tarefas_modelo_aviso_aprovar(p_id uuid, p_aprovar boolean default true)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();
begin
  if not public.tarefas_pode_aprovar_aviso() then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao_aprovar');
  end if;
  if not exists (select 1 from public.tarefa_modelos_aviso where id = p_id) then
    return jsonb_build_object('ok', false, 'error', 'modelo_nao_encontrado');
  end if;
  update public.tarefa_modelos_aviso
     set aprovado_em     = case when p_aprovar then now() end,
         aprovado_por_id = case when p_aprovar then v_eu end
   where id = p_id;
  return jsonb_build_object('ok', true, 'aprovado', p_aprovar);
end;
$$;
revoke all on function public.tarefas_modelo_aviso_aprovar(uuid, boolean) from public;
grant execute on function public.tarefas_modelo_aviso_aprovar(uuid, boolean) to authenticated, service_role;

-- Liga/desliga sem mexer no texto (um clique na lista). Desligar NÃO derruba a
-- aprovação: o modelo volta a valer ao ser religado.
create or replace function public.tarefas_modelo_aviso_ligar(p_id uuid, p_ativo boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.tarefas_pode_configurar_algum() then
    return jsonb_build_object('ok', false, 'error', 'sem_permissao');
  end if;
  if not exists (select 1 from public.tarefa_modelos_aviso where id = p_id) then
    return jsonb_build_object('ok', false, 'error', 'modelo_nao_encontrado');
  end if;
  update public.tarefa_modelos_aviso set ativo = p_ativo where id = p_id;
  return jsonb_build_object('ok', true, 'ativo', p_ativo);
end;
$$;
revoke all on function public.tarefas_modelo_aviso_ligar(uuid, boolean) from public;
grant execute on function public.tarefas_modelo_aviso_ligar(uuid, boolean) to authenticated, service_role;

insert into public.tarefa_config (chave, valor, descricao)
values ('papeis_aprovam_aviso', '[]'::jsonb,
        'Papéis (acesso_papeis.papel) que podem APROVAR texto de aviso do robô. Vazio = ninguém aprova pela tela; o dono liga o papel sem DDL.')
on conflict (chave) do nothing;

-- Versão do robô: muda a configuração, sobe a versão e guarda a cópia.
create or replace function public.tarefas_robo_antes_de_gravar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.coluna_id is not null and not exists (
       select 1 from public.tarefa_colunas c where c.id = new.coluna_id and c.quadro_id = new.quadro_id) then
    raise exception 'coluna % não é do quadro % do robô', new.coluna_id, new.quadro_id
      using errcode = '23514', hint = 'robo_coluna_de_outro_quadro';
  end if;
  if tg_op = 'UPDATE' then
    if (to_jsonb(new) - 'versao' - 'atualizado_em') is distinct from (to_jsonb(old) - 'versao' - 'atualizado_em') then
      new.versao := old.versao + 1;
      new.atualizado_em := now();
    else
      new.versao := old.versao;
    end if;
  end if;
  return new;
end;
$$;
create or replace function public.tarefas_robo_guardar_versao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.tarefa_robo_versoes (robo_id, versao, dados)
  values (new.id, new.versao, to_jsonb(new))
  on conflict (robo_id, versao) do nothing;
  return null;
end;
$$;
revoke all on function public.tarefas_robo_antes_de_gravar() from public, anon, authenticated;
revoke all on function public.tarefas_robo_guardar_versao() from public, anon, authenticated;
drop trigger if exists tarefas_robo_antes_de_gravar on public.tarefa_robos;
create trigger tarefas_robo_antes_de_gravar before insert or update on public.tarefa_robos
  for each row execute function public.tarefas_robo_antes_de_gravar();
drop trigger if exists tarefas_robo_guardar_versao on public.tarefa_robos;
create trigger tarefas_robo_guardar_versao after insert or update on public.tarefa_robos
  for each row execute function public.tarefas_robo_guardar_versao();

-- Põe uma execução na fila (chave única: o mesmo fato não entra duas vezes).
-- Profundidade acima de 3 é gravada como ignorada: a cascata para e deixa registro.
create or replace function public.tarefas_robo_enfileirar(
  p_robo_id uuid, p_robo_versao int, p_tarefa_id uuid, p_gatilho text, p_chave text, p_dados jsonb default '{}'::jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prof int := coalesce(nullif(current_setting('promo_tarefas.robo_profundidade', true), '')::int, 0) + 1;
  v_id uuid;
begin
  insert into public.tarefa_robo_execucoes (robo_id, robo_versao, tarefa_id, gatilho, chave_unica, profundidade,
                                            status, ultimo_erro, dados, terminada_em)
  values (p_robo_id, p_robo_versao, p_tarefa_id, p_gatilho, p_chave, v_prof,
          case when v_prof > 3 then 'ignorada' else 'pendente' end,
          case when v_prof > 3 then 'profundidade_maxima' end,
          coalesce(p_dados, '{}'::jsonb),
          case when v_prof > 3 then now() end)
  on conflict (chave_unica) do nothing
  returning id into v_id;
  return v_id;
end;
$$;

-- Gatilho da tarefa: entrar/sair da coluna, criada e campo mudou (na mesma transação).
create or replace function public.tarefas_robos_disparar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quadro uuid := coalesce(new.quadro_id, (select c.quadro_id from public.tarefa_colunas c where c.id = new.coluna_id));
  v_quadro_antes uuid;
  rb public.tarefa_robos%rowtype;
  v_chave text;
begin
  if tg_op = 'UPDATE' then
    v_quadro_antes := coalesce(old.quadro_id, (select c.quadro_id from public.tarefa_colunas c where c.id = old.coluna_id));
  end if;
  if v_quadro is null and v_quadro_antes is null then
    return null;
  end if;
  for rb in
    select * from public.tarefa_robos r
     where r.ativo and r.quadro_id in (v_quadro, v_quadro_antes)
       and r.gatilho in ('entrar_coluna', 'sair_coluna', 'criada', 'campo_mudou')
     order by r.criado_em, r.id
  loop
    v_chave := null;
    if rb.gatilho = 'entrar_coluna' and new.coluna_id = rb.coluna_id
       and (tg_op = 'INSERT' or old.coluna_id is distinct from new.coluna_id) then
      v_chave := 'entrar:v' || new.versao;
    elsif rb.gatilho = 'sair_coluna' and tg_op = 'UPDATE' and old.coluna_id = rb.coluna_id
          and new.coluna_id is distinct from old.coluna_id then
      v_chave := 'sair:v' || new.versao;
    elsif rb.gatilho = 'criada' and tg_op = 'INSERT' and rb.quadro_id = v_quadro then
      v_chave := 'criada';
    elsif rb.gatilho = 'campo_mudou' and tg_op = 'UPDATE' and rb.quadro_id = v_quadro
          and (to_jsonb(new) -> rb.campo) is distinct from (to_jsonb(old) -> rb.campo) then
      v_chave := 'campo:' || rb.campo || ':v' || new.versao;
    end if;
    continue when v_chave is null;
    perform public.tarefas_robo_enfileirar(rb.id, rb.versao, new.id, rb.gatilho,
                                           'robo:' || rb.id || ':' || new.id || ':' || v_chave);
  end loop;
  return null;
end;
$$;

create or replace function public.tarefas_robos_disparar_comentario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_quadro uuid;
  rb public.tarefa_robos%rowtype;
begin
  select coalesce(t.quadro_id, c.quadro_id) into v_quadro
    from public.tarefas t left join public.tarefa_colunas c on c.id = t.coluna_id
   where t.id = new.tarefa_id;
  for rb in select * from public.tarefa_robos r
             where r.ativo and r.gatilho = 'comentario' and r.quadro_id = v_quadro order by r.criado_em, r.id loop
    perform public.tarefas_robo_enfileirar(rb.id, rb.versao, new.tarefa_id, 'comentario',
      'robo:' || rb.id || ':' || new.tarefa_id || ':comentario:' || new.id,
      jsonb_build_object('comentario', jsonb_build_object('id', new.id, 'texto', new.texto, 'autor_tipo', new.autor_tipo)));
  end loop;
  return null;
end;
$$;
revoke all on function public.tarefas_robo_enfileirar(uuid, int, uuid, text, text, jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_robos_disparar() from public, anon, authenticated;
revoke all on function public.tarefas_robos_disparar_comentario() from public, anon, authenticated;
drop trigger if exists tarefas_robos_disparar on public.tarefas;
create trigger tarefas_robos_disparar after insert or update on public.tarefas
  for each row execute function public.tarefas_robos_disparar();
drop trigger if exists tarefas_robos_disparar_comentario on public.tarefa_comentarios;
create trigger tarefas_robos_disparar_comentario after insert on public.tarefa_comentarios
  for each row execute function public.tarefas_robos_disparar_comentario();

-- Uma ação. Devolve o detalhe do passo; erro levanta exceção (a execução inteira desfaz).
create or replace function public.tarefas_robo_acao(
  p_exec public.tarefa_robo_execucoes, p_robo public.tarefa_robos, p_ordem int, a jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.tarefas%rowtype;
  c public.tarefa_colunas%rowtype;
  m public.tarefa_modelos_aviso%rowtype;
  v_hint text;
  v_quem jsonb;
  v_dest uuid;
  v_chave text := 'robo:' || p_exec.id || ':' || p_ordem;
  v_sis text;
  v_id text;                          -- eventos_publicar devolve TEXT (id ou 'sem_destino_ativo')
  v_base jsonb;
begin
  select * into t from public.tarefas where id = p_exec.tarefa_id for update;
  v_base := to_jsonb(t);

  if a->>'acao' = 'mover' then
    select * into c from public.tarefa_colunas where id = (a->>'coluna_id')::uuid and ativo;
    if not found then
      raise exception 'coluna % não existe ou está desligada', a->>'coluna_id' using errcode = 'P0001', hint = 'robo_coluna_inexistente';
    end if;
    if t.coluna_id = c.id then
      return jsonb_build_object('coluna_id', c.id, 'ja_estava', true);
    end if;
    begin
      update public.tarefas
         set coluna_id = c.id, status = c.status, quadro_id = coalesce(quadro_id, c.quadro_id),
             motivo_espera = case when c.status = 'waiting'
                                  then coalesce(nullif(btrim(motivo_espera), ''), 'Movida pelo robô ' || p_robo.nome) end,
             resultado = case when c.status = 'done' then coalesce(nullif(btrim(resultado), ''), a->>'resultado') else resultado end
       where id = t.id;
      return jsonb_build_object('coluna_id', c.id, 'status_tarefa', c.status);
    exception when sqlstate 'P0001' then
      get stacked diagnostics v_hint = pg_exception_hint;
      if v_hint is distinct from 'coluna_cheia' then
        raise;
      end if;
      -- Coluna cheia: o cartão não some nem trava o robô; fica bloqueado esperando vaga.
      update public.tarefas
         set coluna_id = null, status = 'waiting', motivo_espera = 'Bloqueado: coluna cheia', coluna_retida_id = c.id
       where id = t.id;
      return jsonb_build_object('bloqueado', 'coluna_cheia', 'coluna_retida_id', c.id);
    end;

  elsif a->>'acao' = 'avisar' then
    select * into m from public.tarefa_modelos_aviso where id = (a->>'modelo_id')::uuid;
    if not found or not m.ativo or m.aprovado_em is null then
      raise exception 'modelo de aviso % não aprovado', a->>'modelo_id' using errcode = 'P0001', hint = 'modelo_nao_aprovado';
    end if;
    v_dest := case coalesce(a->>'para', 'responsavel') when 'criador' then t.criado_por_id else t.responsavel_id end;
    if v_dest is null then
      return jsonb_build_object('status', 'pulado', 'motivo', 'sem_destinatario');
    end if;
    if to_regprocedure('public.eventos_publicar(text,text,jsonb,jsonb,text,integer)') is null then
      raise exception 'kit de eventos ausente: aviso não sai' using errcode = 'P0001', hint = 'sem_kit_eventos';
    end if;
    v_id := public.eventos_publicar('tarefa.aviso', t.sistema,
      jsonb_strip_nulls(jsonb_build_object(
        'sistema_dono', t.sistema, 'titulo', t.titulo, 'modelo_id', m.id, 'modelo_nome', m.nome, 'canal', m.canal,
        'texto', public.tarefas_preencher_modelo(m.texto, v_base), 'robo_id', p_robo.id, 'robo_nome', p_robo.nome)),
      jsonb_build_object('tarefa_dono_id', t.id, 'dp_colaborador_id', v_dest), v_chave, 1);
    return jsonb_strip_nulls(jsonb_build_object('status', public.tarefas_status_publicacao(v_id),
                                                'outbox_id', case when v_id = 'sem_destino_ativo' then null else v_id end,
                                                'para', v_dest, 'canal', m.canal));

  elsif a->>'acao' = 'atribuir' then
    -- Trava K2: o vendedor da carteira só muda pelo Singu (singu.carteira.transferida).
    if t.responsavel_origem = 'carteira' then
      return jsonb_build_object('status', 'pulado', 'motivo', 'carteira_trava_k2');
    end if;
    v_quem := public.tarefas_resolver_responsavel(a->'responsavel', v_base, t.time_id, t.quadro_id);
    update public.tarefas set responsavel_id = nullif(v_quem->>'colaborador_id', '')::uuid,
                              responsavel_origem = v_quem->>'origem'
     where id = t.id;
    if v_quem ? 'papel_vago' then
      v_quem := v_quem || jsonb_build_object('vaga_tarefa_id', public.tarefas_abrir_papel_vago(
        v_quem->>'papel_vago', v_quem->>'escopo', v_quem->>'sistema_papel', t.sistema, t.time_id, p_exec.id));
    end if;
    return v_quem;

  elsif a->>'acao' = 'comentar' then
    insert into public.tarefa_comentarios (tarefa_id, autor_id, autor_tipo, robo_id, texto)
    values (t.id, null, 'robo', p_robo.id, public.tarefas_preencher_modelo(a->>'texto', v_base))
    returning id into v_id;
    return jsonb_build_object('comentario_id', v_id);

  elsif a->>'acao' = 'cancelar' then
    if t.status = 'cancelled' then
      return jsonb_build_object('ja_estava', true);
    end if;
    update public.tarefas set status = 'cancelled', motivo_cancelamento = a->>'motivo' where id = t.id;
    return jsonb_build_object('motivo', a->>'motivo');

  elsif a->>'acao' = 'criar_tarefa' then
    v_sis := coalesce(nullif(btrim(a->>'sistema'), ''), t.sistema);
    if v_sis = t.sistema then
      v_quem := public.tarefas_resolver_responsavel(coalesce(a->'responsavel', '{"tipo":"fila"}'::jsonb), v_base,
                                                    coalesce(a->>'time_id', t.time_id), nullif(a->>'quadro_id', '')::uuid);
      insert into public.tarefas (
        sistema, tipo, titulo, descricao, responsavel_id, responsavel_origem, time_id, quadro_id, coluna_id, status,
        prioridade, prazo, sla_horas_uteis, ref_tipo, ref_id, pedido_id, tarefa_mae_sistema, tarefa_mae_id, chave_idempotencia
      ) values (
        t.sistema, coalesce(nullif(a->>'tipo', ''), 'robo'),
        public.tarefas_preencher_modelo(a->>'titulo', v_base),
        public.tarefas_preencher_modelo(a->>'descricao', v_base),
        nullif(v_quem->>'colaborador_id', '')::uuid, v_quem->>'origem',
        coalesce(a->>'time_id', t.time_id), nullif(a->>'quadro_id', '')::uuid, nullif(a->>'coluna_id', '')::uuid,
        coalesce((select c2.status from public.tarefa_colunas c2 where c2.id = nullif(a->>'coluna_id', '')::uuid), 'todo'),
        coalesce(nullif(a->>'prioridade', ''), 'medium'),
        case when a ? 'prazo_horas_uteis' then public.tarefas_prazo_horas_uteis(now(), (a->>'prazo_horas_uteis')::numeric) end,
        (a->>'prazo_horas_uteis')::numeric,
        t.ref_tipo, t.ref_id, t.pedido_id, t.sistema, t.id, v_chave
      )
      on conflict (chave_idempotencia) where chave_idempotencia is not null do nothing
      returning id into v_id;
      return jsonb_build_object('tarefa_id', v_id, 'origem', v_quem->>'origem');
    end if;
    -- Outro sistema: pede pelo evento tarefa.solicitada (o dono de lá cria pelo inbox dele).
    if to_regprocedure('public.eventos_publicar(text,text,jsonb,jsonb,text,integer)') is null then
      raise exception 'kit de eventos ausente: pedido a % não sai', v_sis using errcode = 'P0001', hint = 'sem_kit_eventos';
    end if;
    v_id := public.eventos_publicar('tarefa.solicitada', t.sistema,
      jsonb_strip_nulls(jsonb_build_object(
        'sistema_destino', v_sis, 'sistema_dono', t.sistema, 'solicitacao_id', v_chave,
        'titulo', public.tarefas_preencher_modelo(a->>'titulo', v_base),
        'descricao', public.tarefas_preencher_modelo(a->>'descricao', v_base),
        'tipo', nullif(a->>'tipo', ''), 'time_id', nullif(a->>'time_id', ''), 'responsavel', a->'responsavel',
        'prioridade', nullif(a->>'prioridade', ''), 'prazo_horas_uteis', a->'prazo_horas_uteis',
        'robo_id', p_robo.id)),
      jsonb_strip_nulls(jsonb_build_object('tarefa_mae_id', t.id, 'pedido_id', t.pedido_id)), v_chave, 1);
    return jsonb_strip_nulls(jsonb_build_object('status', public.tarefas_status_publicacao(v_id),
                                                'outbox_id', case when v_id = 'sem_destino_ativo' then null else v_id end,
                                                'sistema_destino', v_sis));
  end if;
  raise exception 'ação de robô desconhecida: %', a->>'acao' using errcode = '22023', hint = 'robo_acao_desconhecida';
end;
$$;

-- Executa uma execução da fila. Devolve o status final (null = não estava na vez).
create or replace function public.tarefas_robo_executar(p_execucao_id uuid, p_agora timestamptz default now())
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.tarefa_robo_execucoes%rowtype;
  rb public.tarefa_robos%rowtype;
  t public.tarefas%rowtype;
  a jsonb;
  v_ordem int := 0;
  v_acao text;
  v_det jsonb;
  v_passos jsonb := '[]'::jsonb;
  v_erro text;
  v_hint text;
  v_codigo text;
  v_status text;
  v_prof_antes text := current_setting('promo_tarefas.robo_profundidade', true);
  v_quem jsonb;
  v_sla numeric;
  v_alerta uuid;
  v_espera interval[] := array[interval '30 seconds', interval '1 minute', interval '2 minutes', interval '4 minutes'];
begin
  select * into e from public.tarefa_robo_execucoes
   where id = p_execucao_id and status in ('pendente', 'erro') for update skip locked;
  if not found then
    return null;
  end if;
  select * into rb from public.tarefa_robos where id = e.robo_id;
  select * into t from public.tarefas where id = e.tarefa_id;
  if not rb.ativo then
    update public.tarefa_robo_execucoes set status = 'ignorada', ultimo_erro = 'robo_desligado', terminada_em = now()
     where id = e.id;
    return 'ignorada';
  end if;
  if not public.tarefas_avaliar_condicao(rb.condicao, to_jsonb(t) || e.dados) then
    update public.tarefa_robo_execucoes set status = 'ignorada', ultimo_erro = 'condicao_falsa', terminada_em = now()
     where id = e.id;
    return 'ignorada';
  end if;

  e.tentativas := e.tentativas + 1;
  perform set_config('promo_tarefas.robo_profundidade', e.profundidade::text, true);
  begin
    for a in select * from jsonb_array_elements(rb.acoes) loop
      v_ordem := v_ordem + 1;
      v_acao := a->>'acao';
      v_det := public.tarefas_robo_acao(e, rb, v_ordem, a);
      v_passos := v_passos || jsonb_build_object('ordem', v_ordem, 'acao', v_acao,
                                                 'status', coalesce(v_det->>'status', 'ok'), 'detalhe', v_det);
    end loop;
    v_status := 'ok';
  exception when others then
    -- Tudo o que esta execução fez é desfeito; a tarefa fica como estava antes do robô.
    get stacked diagnostics v_erro = message_text, v_hint = pg_exception_hint, v_codigo = returned_sqlstate;
    select coalesce(jsonb_agg(p || jsonb_build_object('status', 'desfeito')), '[]'::jsonb) into v_passos
      from jsonb_array_elements(v_passos) p;
    v_passos := v_passos || jsonb_build_object('ordem', v_ordem, 'acao', v_acao, 'status', 'erro',
      'erro', v_erro, 'detalhe', jsonb_strip_nulls(jsonb_build_object('hint', nullif(v_hint, ''), 'codigo', v_codigo)));
    v_status := 'erro';
  end;
  perform set_config('promo_tarefas.robo_profundidade', coalesce(v_prof_antes, ''), true);

  insert into public.tarefa_robo_passos (execucao_id, tentativa, ordem, acao, status, detalhe, erro)
  select e.id, e.tentativas, (p->>'ordem')::int, p->>'acao', p->>'status', coalesce(p->'detalhe', '{}'::jsonb), p->>'erro'
    from jsonb_array_elements(v_passos) p;

  if v_status = 'ok' then
    update public.tarefa_robo_execucoes
       set status = 'ok', tentativas = e.tentativas, ultimo_erro = null, terminada_em = now()
     where id = e.id;
    if e.tarefa_alerta_id is not null then
      update public.tarefas set status = 'done',
             resultado = coalesce(nullif(btrim(resultado), ''), 'O robô voltou a rodar e terminou em ' || now())
       where id = e.tarefa_alerta_id and status not in ('done', 'cancelled');
    end if;
    return 'ok';
  end if;

  if e.tentativas < 5 then
    update public.tarefa_robo_execucoes
       set status = 'erro', tentativas = e.tentativas, ultimo_erro = v_erro,
           proxima_em = p_agora + v_espera[e.tentativas]
     where id = e.id;
    return 'erro';
  end if;

  -- 5ª falha: morta. O coordenador do time recebe a tarefa de tratar (uma por execução).
  v_sla := (public.tarefas_config('robo_parado_sla_horas_uteis', '4'::jsonb) #>> '{}')::numeric;
  v_quem := public.tarefas_resolver_responsavel(
    jsonb_build_object('tipo', 'papel',
                       'papel', public.tarefas_config('papel_coordenador', '"coordenador"'::jsonb) #>> '{}',
                       'departamento_id', coalesce(t.time_id, (select q.time_id from public.tarefa_quadros q where q.id = rb.quadro_id))),
    '{}'::jsonb, t.time_id);
  insert into public.tarefas (
    sistema, tipo, titulo, descricao, responsavel_id, responsavel_origem, time_id, status, prioridade,
    prazo, sla_horas_uteis, ref_tipo, ref_id, chave_idempotencia
  ) values (
    rb.sistema, 'robo_parado',
    left('Tratar robô parado: ' || rb.nome, 200),
    'O robô "' || rb.nome || '" falhou 5 vezes na tarefa "' || t.titulo || '" (' || t.id || '). Último erro: '
      || coalesce(v_erro, '?') || '. A tarefa ficou onde estava. Corrija a causa e reprocesse a execução ' || e.id || '.',
    nullif(v_quem->>'colaborador_id', '')::uuid,
    case when v_quem->>'colaborador_id' is not null then 'papel' else 'fila' end,
    coalesce(t.time_id, (select q.time_id from public.tarefa_quadros q where q.id = rb.quadro_id)),
    'todo', 'high', public.tarefas_prazo_horas_uteis(now(), v_sla), v_sla, 'tarefa', t.id, 'robo_parado:' || e.id
  )
  on conflict (chave_idempotencia) where chave_idempotencia is not null do nothing
  returning id into v_alerta;
  update public.tarefa_robo_execucoes
     set status = 'morta', tentativas = e.tentativas, ultimo_erro = v_erro, terminada_em = now(),
         tarefa_alerta_id = coalesce(v_alerta, tarefa_alerta_id)
   where id = e.id;
  return 'morta';
end;
$$;

-- Executor da fila (pg_cron a cada minuto). Põe também na fila os prazos vencidos.
create or replace function public.tarefas_robos_rodar(p_limite int default 100, p_agora timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_status text;
  v_conta jsonb := '{"ok":0,"erro":0,"morta":0,"ignorada":0}'::jsonb;
  v_prazos int := 0;
  v_n int := 0;
begin
  insert into public.tarefa_robo_execucoes (robo_id, robo_versao, tarefa_id, gatilho, chave_unica)
  select r.id, r.versao, t.id, 'prazo_vencido',
         'robo:' || r.id || ':' || t.id || ':prazo:' || floor(extract(epoch from t.prazo))::bigint
    from public.tarefa_robos r
    join public.tarefas t on coalesce(t.quadro_id, (select c.quadro_id from public.tarefa_colunas c where c.id = t.coluna_id)) = r.quadro_id
   where r.ativo and r.gatilho = 'prazo_vencido'
     and t.prazo < p_agora and t.status not in ('done', 'cancelled')
  on conflict (chave_unica) do nothing;
  get diagnostics v_prazos = row_count;

  loop
    exit when v_n >= p_limite;
    select e.id into v_id from public.tarefa_robo_execucoes e
     where e.status in ('pendente', 'erro') and e.proxima_em <= p_agora
     order by e.proxima_em, e.criado_em, e.id
     limit 1 for update skip locked;
    exit when v_id is null;
    v_status := public.tarefas_robo_executar(v_id, p_agora);
    v_n := v_n + 1;
    if v_status is not null then
      v_conta := jsonb_set(v_conta, array[v_status], to_jsonb((v_conta->>v_status)::int + 1));
    end if;
    v_id := null;
  end loop;
  return v_conta || jsonb_build_object('executadas', v_n, 'prazos_enfileirados', v_prazos);
end;
$$;

-- Reprocessar (depois de corrigir a causa): só o servidor. A tarefa "Tratar robô
-- parado" fecha sozinha quando a execução terminar bem.
create or replace function public.tarefas_robos_reprocessar(p_execucao_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.tarefa_robo_execucoes
     set status = 'pendente', tentativas = 0, proxima_em = now(), terminada_em = null
   where id = p_execucao_id and status in ('morta', 'erro');
  return found;
end;
$$;
revoke all on function public.tarefas_robo_acao(public.tarefa_robo_execucoes, public.tarefa_robos, int, jsonb) from public, anon, authenticated;
revoke all on function public.tarefas_robo_executar(uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.tarefas_robos_rodar(int, timestamptz) from public, anon, authenticated;
revoke all on function public.tarefas_robos_reprocessar(uuid) from public, anon, authenticated;
grant execute on function public.tarefas_robos_rodar(int, timestamptz) to service_role;
grant execute on function public.tarefas_robos_reprocessar(uuid) to service_role;
insert into public.tarefa_config (chave, valor, descricao)
values ('robo_parado_sla_horas_uteis', '4'::jsonb,
        'Prazo (horas úteis) da tarefa "Tratar robô parado" que o coordenador recebe na 5ª falha (decisão do dono).')
on conflict (chave) do nothing;

-- Sem `exception`: com pg_cron presente, erro ao agendar derruba a migration (E093).
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('promo-tarefas-robos', '* * * * *', 'select public.tarefas_robos_rodar()');
  end if;
end $$;

-- Saúde da agenda (E093): uma linha por job que o kit espera no pg_cron.
-- `agendado` = o job existe neste banco; `ativo` = existe e está ligado. Sem
-- pg_cron, devolve os jobs com agendado = false (é o sinal de que o hospedeiro
-- precisa chamar as funções por outro agendador). `ultima_execucao` e
-- `ultimo_status` vêm de cron.job_run_details, quando a tabela existe.
-- SECURITY DEFINER porque service_role não lê o schema `cron`; SQL dinâmico
-- porque o schema pode não existir. Só leitura, sem parâmetro e sem dado pessoal.
create or replace function public.promo_tarefas_agenda_saude()
returns table (nome text, agendado boolean, ativo boolean, ultima_execucao timestamptz, ultimo_status text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_jobs constant text[] := array['promo-tarefas-varrer-atrasos', 'promo-tarefas-robos'];
  v_historico text := 'null::timestamptz, null::text';
  v_juncao text := '';
begin
  if not exists (select 1 from pg_catalog.pg_extension e where e.extname = 'pg_cron')
     or pg_catalog.to_regclass('cron.job') is null then
    return query select u, false, false, null::timestamptz, null::text
                   from pg_catalog.unnest(v_jobs) as u;
    return;
  end if;
  if pg_catalog.to_regclass('cron.job_run_details') is not null then
    v_historico := 'r.start_time, r.status::text';
    v_juncao := 'left join lateral (select d.start_time, d.status from cron.job_run_details d
                                     where d.jobid = j.jobid order by d.runid desc limit 1) r on true';
  end if;
  return query execute
    'select u, j.jobid is not null, coalesce(j.active, false), ' || v_historico || '
       from pg_catalog.unnest($1) as u
       left join lateral (select c.jobid, c.active from cron.job c
                           where c.jobname = u and c.database = pg_catalog.current_database()
                           order by c.active desc, c.jobid desc limit 1) j on true ' || v_juncao
    using v_jobs;
end;
$$;
revoke all on function public.promo_tarefas_agenda_saude() from public, anon, authenticated;
grant execute on function public.promo_tarefas_agenda_saude() to service_role;

-- -----------------------------------------------------------------------------
-- Compatibilidade com o DP V3 (E027 §2, aplicada pelo E031/E072). O `acesso_usuario`
-- e do promo-acessos, mas a alimentacao dele hoje e o DP V3, que entrega o
-- colaborador como pessoa (`dp_colaborador_id`) e nao como conta desta aplicacao.
-- Estas tres colunas chegam por ALTER, como o E031/E072 fazem no Finance:
--   dp_colaborador_id  a pessoa no DP V3 (uuid de colaboradores.id), que o app ja
--                      mostrava em acesso_usuario.exibir como `colaborador_id` antigo
--   time_id            o time do DP (taxonomia Parte 4.0) que `tarefas_pode` compara
--   chefe_id           PESSOA do chefe do time (id do DP), como sempre foi; a FK
--                      aponta para `acesso_usuario(colaborador_id)`
-- `add column if not exists` para a reaplicacao nao quebrar em banco que ja tem.
-- -----------------------------------------------------------------------------
alter table public.acesso_usuario add column if not exists dp_colaborador_id uuid;
alter table public.acesso_usuario add column if not exists time_id text;
alter table public.acesso_usuario add column if not exists chefe_id uuid;
create index if not exists acesso_usuario_time_idx on public.acesso_usuario (time_id);
create index if not exists acesso_usuario_dp_idx on public.acesso_usuario (dp_colaborador_id);

-- FK do chefe para a PESSOA (`colaborador_id`), quando as duas colunas existem. NOT
-- VALID porque banco antigo pode ter chefe de pessoa que ainda nao tem linha aqui.
do $$
begin
  if to_regclass('public.acesso_usuario') is null then
    return;
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'acesso_usuario'
                    and column_name in ('chefe_id', 'colaborador_id')
                  having count(*) = 2) then
    return;                                   -- tabela no desenho antigo: sem chefe para referenciar
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.acesso_usuario'::regclass
                    and conname = 'acesso_usuario_chefe_fk') then
    alter table public.acesso_usuario
      add constraint acesso_usuario_chefe_fk
      foreign key (chefe_id) references public.acesso_usuario (colaborador_id)
      not valid;
  end if;
end
$$;

-- `tarefas_pode`: o chefe imediato do responsavel vem de `chefe_id` (o chefe do
-- time) e o time sem dono compara `time_id`, nao mais `departamento_id`. Mesmas
-- regras de antes (nivel P, chefe do responsavel, fila do meu time); so a coluna
-- que alimenta cada uma mudou com o E027 §1.
create or replace function public.tarefas_pode(
  p_acao text,
  p_responsavel_id uuid,
  p_criado_por_id uuid,
  p_time_id text
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_eu uuid := public.tarefas_meu_colaborador_id();   -- pessoa (dp_colaborador_id)
  v_meu_time text;
begin
  if v_eu is null then
    return false;                                   -- sem login, inativo ou vencido
  end if;
  if p_acao not in ('ler', 'editar', 'comentar') then
    return false;                                   -- outras ações nascem com o promo-acessos
  end if;
  if p_responsavel_id = v_eu or p_criado_por_id = v_eu then
    return true;                                    -- nível P
  end if;
  if p_responsavel_id is not null and exists (
       select 1 from public.acesso_usuario r
        where r.colaborador_id = p_responsavel_id and r.chefe_id = v_eu) then
    return true;                                    -- chefe imediato do responsável
  end if;
  if p_responsavel_id is null and p_time_id is not null then
    select u.time_id into v_meu_time from public.acesso_usuario u where u.colaborador_id = v_eu;
    return v_meu_time is not null and v_meu_time = p_time_id;  -- fila sem dono do meu time
  end if;
  return false;
end;
$$;
revoke all on function public.tarefas_pode(text, uuid, uuid, text) from public, anon;
grant execute on function public.tarefas_pode(text, uuid, uuid, text) to authenticated, service_role;
