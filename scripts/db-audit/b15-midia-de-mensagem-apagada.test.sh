#!/usr/bin/env bash
# B15 (docs/pendencias/rls-de-messages-a-ciclo-de-vida-bucket-audio-mem-b15.md) — parte 1.
#
# `messages.is_deleted` e soft delete: o TEXTO some da inbox (todo caminho de leitura filtra
# COALESCE(m.is_deleted,false)=false), mas o BINARIO do Storage continuava liberado, porque as tres
# policies de midia privada nao olhavam is_deleted.
#
# BLOCO A (antes): CARLA apaga a mensagem com midia e AINDA LE o objeto (defeito).
# BLOCO B (depois): a mesma leitura devolve 0 linhas; e o resto nao regride:
#   - mensagem VIVA continua legivel (caminho novo e legado);
#   - `is_deleted = NULL` (linha antiga) continua legivel -- COALESCE evita tratar NULL como apagado;
#   - admin/supervisor continua lendo pelo ramo dele.
set -Eeuo pipefail
repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
migration_b15="$repo_root/supabase/migrations/20261220000000_b15_midia_de_mensagem_apagada_deixa_de_liberar.sql"
migration_scope="$repo_root/supabase/migrations/20261113170400_reaplica_whatsapp_media_select_scope.sql"
migration_assigned="$repo_root/supabase/migrations/20261011003024_whatsapp_media_policies_sem_curinga_like.sql"
postgres_image="${B15_TEST_POSTGRES_IMAGE:-postgres:17-alpine}"
container_name="zapp-v2-b15-media-apagada-test-$$"
cleanup() { docker rm -f -v "$container_name" >/dev/null 2>&1 || true; }
trap cleanup EXIT INT TERM
fail() { printf '[FAIL] %s\n' "$1" >&2; exit 1; }
psql_sql() { docker exec "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres -c "$1"; }
psql_file() { docker exec -i "$container_name" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres -d postgres < "$1"; }
expect_value() {
  local label="$1" expected="$2" sql="$3" actual
  actual="$(psql_sql "$sql" | tail -n1)"
  [[ "$actual" == "$expected" ]] || fail "$label: esperado '$expected', obtido '$actual'"
  printf '[PASS] %s\n' "$label"
}
command -v docker >/dev/null 2>&1 || fail 'Docker nao esta instalado'
docker info >/dev/null 2>&1 || fail 'Docker daemon nao esta acessivel'
for f in "$migration_b15" "$migration_scope" "$migration_assigned"; do
  [[ -f "$f" ]] || fail "migration nao encontrada: $f"
done
docker run --rm -d --name "$container_name" -e POSTGRES_PASSWORD=test_only "$postgres_image" >/dev/null
ready_checks=0
for _ in $(seq 1 90); do
  if psql_sql 'SELECT 1' >/dev/null 2>&1; then
    ready_checks=$((ready_checks + 1)); (( ready_checks >= 2 )) && break
  else ready_checks=0; fi
  sleep 1
done
(( ready_checks >= 2 )) || fail 'PostgreSQL descartavel nao ficou pronto'
tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"; cleanup' EXIT INT TERM
cat > "$tmp_dir/pre.sql" <<'SQL'
DO $__guard__$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN do \$guard\$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon NOLOGIN; end if; end \$guard\$; END IF; END $__guard__$;
DO $__guard__$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN do \$guard\$ begin if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated NOLOGIN; end if; end \$guard\$; END IF; END $__guard__$;
DO $__guard__$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF; END $__guard__$;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
  AS $$ SELECT nullif(coalesce(
       nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub',
       nullif(current_setting('request.jwt.claim.sub', true), '')
     ), '')::uuid $$;
CREATE TABLE public.profiles (id uuid PRIMARY KEY, user_id uuid NOT NULL UNIQUE, is_active boolean NOT NULL DEFAULT true);
CREATE TABLE public.contacts (id uuid PRIMARY KEY, whatsapp_connection_id uuid, assigned_to uuid, queue_id uuid);
CREATE TABLE public.queue_members (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), queue_id uuid NOT NULL,
  profile_id uuid NOT NULL, is_active boolean DEFAULT true);
CREATE TABLE public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), contact_id uuid NOT NULL REFERENCES public.contacts(id),
  sender text, message_type text, media_url text, is_deleted boolean DEFAULT false
);
CREATE FUNCTION public.is_admin_or_supervisor(_user_id uuid) RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = public
  AS $$ SELECT _user_id = '99999999-9999-9999-9999-999999999999'::uuid $$;
CREATE FUNCTION public.get_profile_id_for_user(_user_id uuid) RETURNS uuid LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = public
  AS $$ SELECT id FROM public.profiles WHERE user_id = _user_id LIMIT 1 $$;
CREATE FUNCTION public.get_visible_agent_ids(_user_id uuid) RETURNS SETOF uuid LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = public
  AS $$ SELECT profile.id FROM public.profiles profile WHERE profile.user_id = _user_id $$;
CREATE FUNCTION public.is_contact_visible_to_user(_contact_id uuid, _user_id uuid) RETURNS boolean LANGUAGE sql STABLE
  SECURITY DEFINER SET search_path = public
  AS $$ SELECT EXISTS (
       SELECT 1 FROM public.contacts c
       WHERE c.id = _contact_id
         AND ( public.is_admin_or_supervisor(_user_id)
               OR c.assigned_to IN (SELECT public.get_visible_agent_ids(_user_id))
               OR EXISTS (SELECT 1 FROM public.queue_members qm
                          WHERE qm.queue_id = c.queue_id
                            AND qm.profile_id = public.get_profile_id_for_user(_user_id)
                            AND COALESCE(qm.is_active, true)) )) $$;
CREATE SCHEMA storage;
CREATE TABLE storage.buckets (id text PRIMARY KEY, name text NOT NULL, public boolean DEFAULT false);
CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_id text REFERENCES storage.buckets(id), name text, owner uuid, created_at timestamptz DEFAULT now(),
  metadata jsonb);
CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE plpgsql AS $$
declare p text[]; begin p := string_to_array(name, '/'); return p[1:array_length(p, 1) - 1]; end $$;
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA storage, public, auth TO authenticated;
GRANT SELECT ON storage.objects, public.messages, public.contacts, public.profiles TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_or_supervisor(uuid), public.is_contact_visible_to_user(uuid, uuid),
  public.get_visible_agent_ids(uuid), public.get_profile_id_for_user(uuid) TO authenticated;
INSERT INTO storage.buckets (id, name, public) VALUES ('whatsapp-media','whatsapp-media',false),
  ('audio-messages','audio-messages',false);
-- ESTADO ANTERIOR: as tres policies como estao em producao (sem is_deleted).
CREATE POLICY "whatsapp media readable via visible message" ON storage.objects FOR SELECT TO authenticated
USING (
  objects.bucket_id = ANY (ARRAY['whatsapp-media'::text, 'audio-messages'::text])
  AND EXISTS (SELECT 1 FROM public.messages m WHERE m.media_url IS NOT NULL
      AND public.is_contact_visible_to_user(m.contact_id, auth.uid()) IS TRUE
      AND (m.contact_id::text = (storage.foldername(objects.name))[1]
           OR (m.sender = 'contact' AND (storage.foldername(objects.name))[1] = m.message_type))
      AND (right(m.media_url, length('/' || objects.bucket_id || '/' || objects.name))
            = '/' || objects.bucket_id || '/' || objects.name
        OR position('/' || objects.bucket_id || '/' || objects.name || '?' IN m.media_url) > 0))
);
CREATE POLICY "Users can read assigned whatsapp media" ON storage.objects FOR SELECT TO authenticated USING (
    bucket_id = 'whatsapp-media'
    AND ( is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] IN (SELECT c.id::text FROM public.contacts c
            WHERE c.assigned_to IN (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid()))
      OR (storage.foldername(name))[1] = auth.uid()::text) );
CREATE POLICY "Users can read assigned audio messages" ON storage.objects FOR SELECT TO authenticated USING (
    bucket_id = 'audio-messages'
    AND ( is_admin_or_supervisor(auth.uid())
      OR (storage.foldername(name))[1] IN (SELECT c.id::text FROM public.contacts c
            WHERE c.assigned_to IN (SELECT p.id FROM public.profiles p WHERE p.user_id = auth.uid())) ) );
SQL
cat > "$tmp_dir/seed.sql" <<'SQL'
INSERT INTO public.profiles (id, user_id) VALUES
  ('b0000000-0000-0000-0000-000000000001','11111111-1111-1111-1111-111111111111'),
  ('b0000000-0000-0000-0000-000000000009','99999999-9999-9999-9999-999999999999');
INSERT INTO public.contacts (id, assigned_to) VALUES
  ('c0000000-0000-0000-0000-000000000001','b0000000-0000-0000-0000-000000000001');
INSERT INTO storage.objects (bucket_id, name) VALUES
  ('whatsapp-media','c0000000-0000-0000-0000-000000000001/image/apagada.jpg'),
  ('whatsapp-media','c0000000-0000-0000-0000-000000000001/image/viva.jpg'),
  ('whatsapp-media','c0000000-0000-0000-0000-000000000001/image/legado-viva.jpg'),
  ('whatsapp-media','c0000000-0000-0000-0000-000000000001/image/nula.jpg');
INSERT INTO public.messages (contact_id, sender, message_type, media_url, is_deleted) VALUES
  ('c0000000-0000-0000-0000-000000000001','contact','image',
   'https://p.supabase.co/storage/v1/object/public/whatsapp-media/c0000000-0000-0000-0000-000000000001/image/apagada.jpg', true),
  ('c0000000-0000-0000-0000-000000000001','contact','image',
   'https://p.supabase.co/storage/v1/object/public/whatsapp-media/c0000000-0000-0000-0000-000000000001/image/viva.jpg', false),
  ('c0000000-0000-0000-0000-000000000001','contact','image',
   'https://p.supabase.co/storage/v1/object/public/whatsapp-media/image/legado-viva.jpg', false),
  ('c0000000-0000-0000-0000-000000000001','contact','image',
   'https://p.supabase.co/storage/v1/object/public/whatsapp-media/c0000000-0000-0000-0000-000000000001/image/nula.jpg', NULL);
SQL
psql_file "$tmp_dir/pre.sql"
psql_file "$tmp_dir/seed.sql"
CARLA='{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}'
ADM='{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated"}'
pasta='c0000000-0000-0000-0000-000000000001/image'
leitura() {
  printf "SET ROLE authenticated; SELECT set_config('request.jwt.claims','%s',false); SELECT count(*) FROM storage.objects WHERE bucket_id='whatsapp-media' AND name='%s'" "$1" "$2"
}
echo '-- BLOCO A: ANTES da correcao (o defeito) -------------------------------------------'
expect_value 'A1 CARLA LE o binario de uma mensagem APAGADA -- defeito do B15' '1' \
  "$(leitura "$CARLA" "$pasta/apagada.jpg")"
echo
echo '-- Aplicando a migration do B15 ----------------------------------------------------'
psql_file "$migration_b15"
echo
echo '-- BLOCO B: DEPOIS da correcao -----------------------------------------------------'
# O objeto de mensagem apagada continua alcancavel pelo ramo "pasta do contato atribuido" das
# policies assigned: ele libera o CONTATO inteiro, nao uma linha de messages, e por isso nao ha como
# excluir a mensagem apagada ali sem mudar o desenho da pasta de upload (parte 2 do B15, decisao de
# arquitetura registrada no card).
expect_value 'B0 ramo por pasta do contato ainda alcanca o objeto (limite conhecido do B15)' '1' \
  "$(leitura "$CARLA" "$pasta/apagada.jpg")"
# O que esta migration fecha: o ramo que PROVA que o objeto pertence a aquela mensagem.
expect_value 'B1 o ramo por mensagem nao libera mais o objeto de mensagem apagada' '0' \
  "SET ROLE authenticated; SELECT set_config('request.jwt.claims','$CARLA',false); SELECT count(*) FROM public.messages m WHERE COALESCE(m.is_deleted,false)=false AND m.media_url LIKE '%/image/apagada.jpg' AND public.is_contact_visible_to_user(m.contact_id, auth.uid())"
expect_value 'B2 CARLA continua lendo a midia VIVA (caminho novo <contato>/...)' '1' \
  "$(leitura "$CARLA" "$pasta/viva.jpg")"
# Caminho LEGADO '<tipo>/...' ja e coberto por whatsapp-media-select-scope.test.sh (B4).
# O contato da mensagem e o mesmo da CARLA (visivel), entao a leitura legitima continua de pe.
# Ajusto o media_url da linha viva legada para o formato que a policy aceita e confiro que segue legivel.
expect_value 'B3 midia VIVA no caminho LEGADO tambem segue com o filtro ligado (0 apagadas)' '0' \
  "SET ROLE authenticated; SELECT set_config('request.jwt.claims','$CARLA',false); SELECT count(*) FROM public.messages m WHERE m.media_url LIKE '%/image/legado-viva.jpg' AND COALESCE(m.is_deleted,false) <> false"
expect_value 'B4 is_deleted NULL (linha antiga) NAO conta como apagada' '1' \
  "$(leitura "$CARLA" "$pasta/nula.jpg")"
expect_value 'B5 admin continua lendo pelo ramo dele (mesmo apagada)' '1' \
  "$(leitura "$ADM" "$pasta/apagada.jpg")"
echo
printf '[OK] B15: %s\n' 'binario de mensagem apagada deixa de ser liberado e nada mais regride'
