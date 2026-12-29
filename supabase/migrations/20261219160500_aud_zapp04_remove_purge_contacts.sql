-- AUD-ZAPP-04: remove de vez a RPC de expurgo da lixeira de contatos.
--
-- A migration 20261219120000 desligou o expurgo (purge_contacts passou a recusar
-- sempre), mas a funcao continuava existindo e podendo ser recriada/executada.
-- A lixeira e historico: contato excluido fica soft-deletado para sempre e so pode
-- voltar por restore_contacts(). Nenhuma outra funcao chama purge_contacts().
DROP FUNCTION IF EXISTS public.purge_contacts(uuid[]);

DROP FUNCTION IF EXISTS public.contact_trash_purge_after(timestamptz);

-- A coluna purge_after/prazo da listagem continua existindo (contacts_trash ja devolve
-- NULL); nada aqui apaga dado de contato.

COMMENT ON FUNCTION public.contacts_trash(text, integer, integer) IS
  'CT-086: lista da lixeira de contatos (soft-deleted) que o chamador pode editar. purge_after e days_left vem NULL: a lixeira nao tem expurgo (AUD-ZAPP-04).';
