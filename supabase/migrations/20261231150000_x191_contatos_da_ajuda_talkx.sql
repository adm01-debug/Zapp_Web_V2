-- X191 — contatos da Ajuda do Talk X ("Falar com suporte" e "Falar com especialista").
--
-- HOJE: a tela lê `support_contact` e `specialist_contact` em `talkx_settings`, mas as linhas
-- não existem. A policy de escrita da tabela é só UPDATE (admin/supervisor), então o cadastro
-- pela tela não teria o que atualizar.
--
-- MUDA: cria as duas linhas vazias. Vazio = botão desabilitado com o motivo. Quem preenche é
-- o gestor, em Talk X > Analytics > Configurações. Não altera tabela, policy nem linha existente.
--
-- rollback: DELETE FROM public.talkx_settings WHERE key IN ('support_contact', 'specialist_contact') AND value = '{}'::jsonb;

INSERT INTO public.talkx_settings (key, value, description) VALUES
  ('support_contact',    '{}'::jsonb, 'Destino do botão "Falar com suporte" da Ajuda (canal, destino, horário)'),
  ('specialist_contact', '{}'::jsonb, 'Destino do botão "Falar com especialista" da Ajuda (canal, destino, horário)')
ON CONFLICT (key) DO NOTHING;
