-- Resgatado de volume Docker orfao (esquema 9e2db1b2d49d); NAO e migration.
-- Itens: TRIGGER:trg_zapp_publicar_cliente_respondeu
-- Bancos de origem (exemplos): 84c6493c39eb/postgres (+0)

CREATE TRIGGER trg_zapp_publicar_cliente_respondeu AFTER INSERT ON public.messages FOR EACH ROW WHEN ((new.sender = 'contact'::text)) EXECUTE FUNCTION public.zapp_publicar_cliente_respondeu();
