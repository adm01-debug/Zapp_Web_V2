-- TC-005, criterio de aceite "admin acessa qualquer canal".
--
-- A lista de canais de departamento ja aparece para admin/supervisor: a policy
-- SELECT de `team_conversations` aceita `is_admin_or_supervisor(auth.uid())`.
-- Ao abrir o canal, porem, o admin caia em "Conteudo Protegido": a policy SELECT
-- de `team_messages` so reconhecia membro do canal, entao a conversa aparecia na
-- lista e as mensagens vinham vazias.
--
-- Esta migration alinha a leitura da mensagem com a da conversa. O INSERT segue
-- exigindo vinculo: leitura de auditoria para admin, envio continua so para membro.
DROP POLICY IF EXISTS "Members can view conversation messages" ON public.team_messages;

CREATE POLICY "Members can view conversation messages"
ON public.team_messages
FOR SELECT
TO authenticated
USING (
  public.is_team_conversation_member(auth.uid(), conversation_id)
  OR public.is_admin_or_supervisor(auth.uid())
);
