-- Audit ZAPP-18 (AUDITORIA-SAIDA-DE-INFORMACAO.md §2.7): a nota de contato era
-- apagada de verdade pelo autor (`DELETE FROM contact_notes`). A nota é
-- histórico de atendimento e deve sobreviver à exclusão: passa a ser ARQUIVADA
-- (`deleted_at` + `deleted_by`), some das listas e o registro fica para
-- auditoria. O banco deixa de aceitar DELETE.

-- 1) Colunas de arquivamento.
ALTER TABLE public.contact_notes
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS deleted_by UUID;

COMMENT ON COLUMN public.contact_notes.deleted_at IS
  'Quando a nota foi arquivada (exclusao logica). NULL = nota ativa.';
COMMENT ON COLUMN public.contact_notes.deleted_by IS
  'Perfil que arquivou a nota.';

-- 2) Índice das notas ativas de um contato (a leitura sempre filtra deleted_at).
CREATE INDEX IF NOT EXISTS contact_notes_ativas_idx
  ON public.contact_notes (contact_id, created_at DESC)
  WHERE deleted_at IS NULL;

-- 3) Invariantes do arquivamento: quem arquiva é o usuário logado; data e autor
--    são coerentes entre si; o arquivamento é definitivo enquanto a linha existir.
CREATE OR REPLACE FUNCTION public.contact_notes_marca_arquivamento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL THEN
    IF auth.uid() IS NOT NULL THEN
      NEW.deleted_by := public.get_profile_id_for_user(auth.uid());
    END IF;
    IF NEW.deleted_by IS NULL THEN
      RAISE EXCEPTION 'contact note archival requires an author'
        USING ERRCODE = '23502';
    END IF;
  ELSIF NEW.deleted_at IS NULL AND OLD.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'contact note archival is final'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS contact_notes_marca_arquivamento ON public.contact_notes;
CREATE TRIGGER contact_notes_marca_arquivamento
  BEFORE UPDATE ON public.contact_notes
  FOR EACH ROW
  EXECUTE FUNCTION public.contact_notes_marca_arquivamento();

-- 4) Sem DELETE: fora a policy de exclusão e fora o privilégio do role.
DROP POLICY IF EXISTS "contact_notes_delete_policy" ON public.contact_notes;

DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT policyname FROM pg_policy
    WHERE polrelid = 'public.contact_notes'::regclass AND polcmd = 'd'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.contact_notes', p.policyname);
  END LOOP;
END;
$$;

REVOKE DELETE ON public.contact_notes FROM authenticated, anon;

-- Rollback (manual, decisão do dono):
--   DROP TRIGGER IF EXISTS contact_notes_marca_arquivamento ON public.contact_notes;
--   DROP FUNCTION IF EXISTS public.contact_notes_marca_arquivamento();
--   DROP INDEX IF EXISTS public.contact_notes_ativas_idx;
--   ALTER TABLE public.contact_notes DROP COLUMN IF EXISTS deleted_by, DROP COLUMN IF EXISTS deleted_at;
--   GRANT DELETE ON public.contact_notes TO authenticated;
