-- e117_arquivamento_recuperacao — prova da E117 (PR #4758, migration 20270101060000).
-- Roda em banco de ensaio com a estrutura real (copia de producao) e a migration aplicada:
--   psql "$URL" -X -v ON_ERROR_STOP=1 -f supabase/tests/e117_arquivamento_recuperacao.sql
-- Tudo acontece dentro de UMA transacao que termina em ROLLBACK: nada fica gravado.
-- Falha com excecao (ON_ERROR_STOP) se qualquer ponto nao se comprovar.
\set ON_ERROR_STOP on

BEGIN;

DO $$
DECLARE
  v_admin uuid := '00000000-0000-0000-0000-00000000aaaa';
  v_admin_profile uuid;
  v_comum uuid := '00000000-0000-0000-0000-00000000cccc';
  v_d1 uuid := '33333333-3333-3333-3333-333333333333';
  v_d2 uuid := '44444444-4444-4444-4444-444444444444';
  v_conv uuid := '55555555-5555-5555-5555-555555555555';
  v_a uuid := '11111111-1111-1111-1111-111111111111';
  v_b uuid := '22222222-2222-2222-2222-222222222222';
  v_prim uuid := '66666666-6666-6666-6666-666666666666';
  v_sec  uuid := '77777777-7777-7777-7777-777777777777';
  v_r jsonb;
  v_n integer;
  v_x integer;
BEGIN
  -- ── preparo: usuario admin (auth.users -> profiles por trigger -> user_roles) ──
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = v_admin) THEN
    INSERT INTO auth.users (id, email) VALUES (v_admin, 'admin-e117@teste.local');
  END IF;
  PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
  SELECT id INTO v_admin_profile FROM public.profiles WHERE user_id = v_admin;
  IF v_admin_profile IS NULL THEN RAISE EXCEPTION 'sem profile para o admin'; END IF;
  INSERT INTO public.user_roles (user_id, role) SELECT v_admin, 'admin'
   WHERE NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = v_admin AND role = 'admin');

  INSERT INTO public.departments (id, name) VALUES (v_d1, 'E117 Comercial'), (v_d2, 'E117 Suporte');
  UPDATE public.profiles SET department_id = v_d1 WHERE id = v_admin_profile;
  INSERT INTO public.team_conversations (id, type, name, created_by, department_id)
    VALUES (v_conv, 'department', 'E117 Comercial', v_admin_profile, v_d1);

  INSERT INTO public.contacts (id, name, phone, email, company, tags, conversation_status)
    VALUES (v_a, 'Contato A', '5511900000001', 'a@e117.test', 'Empresa A', ARRAY['vip'], 'open'),
           (v_b, 'Contato B', '5511900000002', 'b@e117.test', 'Empresa B', ARRAY['lead'], 'open'),
           (v_prim, 'Contato Primario', '5511900000003', NULL, 'Sem Empresa', ARRAY['cliente'], 'resolved'),
           (v_sec,  'Contato Secundario', '5511900000004', 'sec@e117.test', 'Empresa Sec', ARRAY['parceiro'], 'open');

  -- ── 1. exclusao de contato: nao some, so arquiva, com autor e data na trilha ──
  PERFORM set_config('role', 'authenticated', true);
  IF public.delete_contact(v_a) IS DISTINCT FROM v_a THEN
    RAISE EXCEPTION '1: delete_contact nao devolveu o id';
  END IF;
  IF (SELECT archived_at IS NULL OR archived_by IS DISTINCT FROM v_admin
        FROM public.contacts WHERE id = v_a) THEN
    RAISE EXCEPTION '1: contato nao foi arquivado com autor';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.contact_archival_audit
                  WHERE entidade_id = v_a AND operacao = 'arquivamento' AND autor = v_admin) THEN
    RAISE EXCEPTION '1: trilha de arquivamento ausente';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.contact_archival_audit a
                  WHERE a.entidade_id = v_a AND a.operacao = 'arquivamento' AND a.criado_em IS NOT NULL) THEN
    RAISE EXCEPTION '1: trilha sem data';
  END IF;

  -- lote: mesmo comportamento para N contatos
  IF public.delete_contacts(ARRAY[v_b]::uuid[]) IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION '1: delete_contacts nao devolveu 1';
  END IF;

  -- sem permissao: contato de outro dono nao volta pela lixeira
  PERFORM set_config('role', 'postgres', true);
  BEGIN
    PERFORM set_config('role', 'authenticated', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_comum, 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', v_comum::text, true);
    PERFORM public.restore_contacts(ARRAY[v_a]::uuid[]);
    RAISE EXCEPTION '1: restore_contacts sem sessao deveria falhar';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
  PERFORM set_config('role', 'postgres', true);

  -- recuperacao: dados originais de volta, nada perdido
  PERFORM set_config('role', 'authenticated', true);
  IF public.restore_contacts(ARRAY[v_a, v_b]::uuid[]) IS DISTINCT FROM 2 THEN
    RAISE EXCEPTION '1: restore_contacts nao devolveu 2';
  END IF;
  SELECT count(*) INTO v_n FROM public.contacts
   WHERE id IN (v_a, v_b)
     AND archived_at IS NULL
     AND name IN ('Contato A', 'Contato B')
     AND email IS NOT NULL AND company IS NOT NULL AND tags IS NOT NULL;
  IF v_n <> 2 THEN
    RAISE EXCEPTION '1: contatos recuperados sem os dados originais (%)', v_n;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.contact_archival_audit
                  WHERE entidade_id = v_a AND operacao = 'recuperacao' AND autor = v_admin) THEN
    RAISE EXCEPTION '1: trilha de recuperacao ausente';
  END IF;

  -- ── 2. mesclagem: origem nao some, os campos anteriores do primario ficam guardados ──
  PERFORM public.merge_contacts_atomic(v_prim, ARRAY[v_sec]::uuid[],
    '{"email":"sec@e117.test","company":"Empresa Sec","tags":["cliente","parceiro"]}'::jsonb);
  PERFORM set_config('role', 'postgres', true);
  IF (SELECT merged_into_contact_id FROM public.contacts WHERE id = v_sec) IS DISTINCT FROM v_prim THEN
    RAISE EXCEPTION '2: origem da mesclagem sem marcador';
  END IF;
  IF (SELECT email FROM public.contacts WHERE id = v_sec) IS DISTINCT FROM 'sec@e117.test' THEN
    RAISE EXCEPTION '2: dados da origem alterados';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.contact_archival_manifest
                  WHERE contact_id = v_prim AND origem_contato_id = v_sec
                    AND coluna = 'campos_do_primario' AND acao = 'desligado'
                    AND dados IS NOT NULL) THEN
    RAISE EXCEPTION '2: valores anteriores do primario nao foram guardados';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.contact_archival_audit
                  WHERE entidade_id = v_prim AND operacao = 'mesclagem' AND autor = v_admin) THEN
    RAISE EXCEPTION '2: trilha da mesclagem ausente';
  END IF;

  -- ── 3. departamento: nenhum membro/conversa some; trilha com autor e data ──
  PERFORM set_config('role', 'authenticated', true);
  v_r := public.delete_department(v_d1, v_d2);
  IF (v_r ->> 'moved_members')::int <> 1 OR (v_r ->> 'moved_conversations')::int <> 1 THEN
    RAISE EXCEPTION '3: delete_department devolveu %', v_r;
  END IF;
  PERFORM set_config('role', 'postgres', true);
  IF NOT EXISTS (SELECT 1 FROM public.departments WHERE id = v_d1 AND archived_at IS NOT NULL AND archived_by = v_admin) THEN
    RAISE EXCEPTION '3: departamento nao arquivado com autor';
  END IF;
  SELECT count(*) INTO v_n FROM public.profiles WHERE id = v_admin_profile AND department_id = v_d2;
  SELECT count(*) INTO v_x FROM public.team_conversations WHERE id = v_conv AND department_id = v_d2;
  IF v_n <> 1 OR v_x <> 1 THEN
    RAISE EXCEPTION '3: membro/conversa sumiram ao arquivar';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.contact_archival_audit
                  WHERE entidade = 'departamento' AND entidade_id = v_d1 AND operacao = 'arquivamento' AND autor = v_admin) THEN
    RAISE EXCEPTION '3: trilha do departamento ausente';
  END IF;

  -- recuperacao com o DESTINO tambem arquivado: membros e conversas voltam juntos
  PERFORM set_config('role', 'authenticated', true);
  PERFORM public.delete_department(v_d2, NULL);
  v_r := public.restore_department(v_d1);
  IF (v_r ->> 'back_members')::int <> 1 OR (v_r ->> 'back_conversations')::int <> 1 THEN
    RAISE EXCEPTION '3: restore_department devolveu %', v_r;
  END IF;
  PERFORM set_config('role', 'postgres', true);
  SELECT count(*) INTO v_n FROM public.profiles WHERE id = v_admin_profile AND department_id = v_d1;
  SELECT count(*) INTO v_x FROM public.team_conversations WHERE id = v_conv AND department_id = v_d1;
  IF v_n <> 1 OR v_x <> 1 THEN
    RAISE EXCEPTION '3: membro/conversa nao voltaram para o departamento';
  END IF;

  -- ── 4. desfazer mesclagem: campo que a mesclagem preencheu volta a ficar vazio ──
  PERFORM set_config('role', 'authenticated', true);
  v_r := public.restore_contact_merge(ARRAY[v_sec]::uuid[]);
  IF (v_r ->> 'restored')::int <> 1 OR jsonb_array_length(v_r -> 'nao_devolvidos') <> 0 THEN
    RAISE EXCEPTION '4: restore_contact_merge devolveu %', v_r;
  END IF;
  PERFORM set_config('role', 'postgres', true);
  IF (SELECT email FROM public.contacts WHERE id = v_prim) IS NOT NULL THEN
    RAISE EXCEPTION '4: campo que a mesclagem preencheu nao voltou a ficar vazio';
  END IF;
  IF (SELECT company FROM public.contacts WHERE id = v_prim) IS DISTINCT FROM 'Sem Empresa' THEN
    RAISE EXCEPTION '4: campo alterado pela mesclagem nao voltou ao valor anterior';
  END IF;
  IF (SELECT merged_into_contact_id IS NULL AND archived_at IS NULL FROM public.contacts WHERE id = v_sec) IS NOT TRUE THEN
    RAISE EXCEPTION '4: origem nao voltou ativa';
  END IF;
  IF (SELECT email FROM public.contacts WHERE id = v_sec) IS DISTINCT FROM 'sec@e117.test' THEN
    RAISE EXCEPTION '4: dados da origem nao foram preservados';
  END IF;

  -- segunda tentativa (repeticao) devolve sucesso sem nova escrita
  PERFORM set_config('role', 'authenticated', true);
  v_r := public.restore_contact_merge(ARRAY[v_sec]::uuid[]);
  IF (v_r ->> 'restored')::int <> 0 THEN
    RAISE EXCEPTION '4: repeticao deveria devolver restored=0, veio %', v_r;
  END IF;

  RAISE NOTICE 'E117 OK: exclusao, mesclagem e departamento nao somem; trilha com autor+data; recuperacao devolve dados e vinculos';
END $$;

ROLLBACK;