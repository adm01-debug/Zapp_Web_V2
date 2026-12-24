-- Declarar, no proprio schema, que o deny-all de 10 tabelas e' intencional.
--
-- CAUSA
-- As 269 tabelas de `public` tem RLS habilitada e 31 delas nao tem policy
-- nenhuma. Isso nao e' defeito: nenhuma dessas 31 tem GRANT de SELECT para
-- `authenticated` ou `anon`, e nenhuma e' referenciada pelo front (conferido com
-- busca por `from('<tabela>')` em `src/`, inclusive `src/vendor/`). Elas sao
-- alcancadas so por `service_role` ou por RPC SECURITY DEFINER, que e' o desenho
-- correto: o acesso passa pela funcao, nao pela tabela.
--
-- O projeto ja marca isso com o prefixo `[RLS-sem-policy: intencional]` no
-- COMMENT ON TABLE, e 20 das 31 o tem. As 10 abaixo nao tem comentario nenhum, e
-- por isso o catalogo semantico imprime nelas "verificar se o acesso restrito e'
-- intencional" e `scripts/regras_negocio/generate.py:1479` as conta como lacuna
-- ("o significado de negocio nao esta no schema"). Custa um diagnostico inteiro
-- por agente que varre o banco; custou um nesta sessao.
--
-- PRODUTOR DE CADA UMA, verificado em producao (21/12/2026, so leitura)
-- Cruzei `pg_proc.prosrc` e os grants de cada tabela. Nenhuma esta orfa:
--
--   evento_destinos ......... eventos_publicar, eventos_finalizar,
--                             eventos_reservar_lote, eventos_republicar_sem_destino
--   evento_inbox ............ eventos_receber, eventos_reprocessar_entrada,
--                             eventos_reaplicar_colaboradores
--   evento_publicacao_falha . eventos_publicar, eventos_republicar_sem_destino
--   outbox .................. eventos_publicar, eventos_reservar_lote
--   outbox_entregas ......... eventos_finalizar, eventos_reenfileirar,
--                             eventos_reenviar_janela, eventos_reservar_lote
--   pode_fechar_sinais ...... edge `whatsapp-webhook`
--                             (supabase/functions/whatsapp-webhook/index.ts:315),
--                             via service_role
--   tarefa_carteira ......... tarefas_aplicar_carteira, tarefas_resolver_responsavel
--   tarefa_inbox ............ tarefas_processar_evento
--   tarefa_papeis_vagos ..... tarefas_abrir_papel_vago,
--                             tarefas_fechar_papeis_preenchidos
--   tarefa_rodizio_posicao .. tarefas_rodizio_escolher
--
-- `search_events` tambem nao declara a intencao, mas ja tem comentario: trocar a
-- redacao seria churn, entao fica de fora.
--
-- ESCOPO
-- So COMMENT ON TABLE. Nenhuma policy, grant, coluna ou constraint muda, e por
-- isso `supabase/schema-catalog.json` nao e' tocado (ele nao guarda comentario).
-- Reaplicar e' seguro: COMMENT ON TABLE sobrescreve.
--
-- ROLLBACK
--   COMMENT ON TABLE public.<tabela> IS NULL;
-- para cada uma das 10.

COMMENT ON TABLE public.evento_destinos IS
  '[RLS-sem-policy: intencional] Destinos registrados do kit de eventos. Lida e escrita pelas funcoes SECURITY DEFINER eventos_publicar, eventos_finalizar, eventos_reservar_lote e eventos_republicar_sem_destino. Sem grant a anon/authenticated: o front nunca a toca direto.';

COMMENT ON TABLE public.evento_inbox IS
  '[RLS-sem-policy: intencional] Entrada do kit de eventos (idempotencia por chave de negocio). Escrita por eventos_receber e reprocessada por eventos_reprocessar_entrada / eventos_reaplicar_colaboradores, todas SECURITY DEFINER. Sem grant a anon/authenticated.';

COMMENT ON TABLE public.evento_publicacao_falha IS
  '[RLS-sem-policy: intencional] Trilha das publicacoes que falharam, para republicacao dirigida por eventos_republicar_sem_destino. Preenchida por eventos_publicar (SECURITY DEFINER). Vazia e o estado desejado. Sem grant a anon/authenticated.';

COMMENT ON TABLE public.outbox IS
  '[RLS-sem-policy: intencional] Outbox transacional do kit de eventos: o evento e gravado na mesma transacao do fato que o originou e so depois e despachado. Escrita por eventos_publicar, drenada por eventos_reservar_lote (SECURITY DEFINER). Sem grant a anon/authenticated.';

COMMENT ON TABLE public.outbox_entregas IS
  '[RLS-sem-policy: intencional] Uma linha por tentativa de entrega de cada evento do outbox. Escrita e fechada por eventos_reservar_lote / eventos_finalizar / eventos_reenfileirar / eventos_reenviar_janela (SECURITY DEFINER). O cron promo-eventos-despachante-1min a varre a cada minuto, por isso o alto idx_scan com zero linhas: e despachante acordando, nao defeito. Sem grant a anon/authenticated.';

COMMENT ON TABLE public.pode_fechar_sinais IS
  '[RLS-sem-policy: intencional] Trilha do sinal "pode fechar" detectado no webhook do WhatsApp. Escrita pela edge whatsapp-webhook (supabase/functions/whatsapp-webhook/index.ts:315) via service_role, de proposito fora da transacao da ingestao: falhar aqui nunca pode virar 500 para a Meta, e o desfecho fica registrado em vez de sumir em silencio. Vazia e o estado desejado. Sem grant a anon/authenticated.';

COMMENT ON TABLE public.tarefa_carteira IS
  '[RLS-sem-policy: intencional] Carteira de responsaveis do Tarefas: de quem e cada cliente. Lida por tarefas_resolver_responsavel e mantida por tarefas_aplicar_carteira (SECURITY DEFINER). Sem grant a anon/authenticated.';

COMMENT ON TABLE public.tarefa_inbox IS
  '[RLS-sem-policy: intencional] Entrada de eventos do Tarefas, consumida por tarefas_processar_evento (SECURITY DEFINER), que garante o processamento uma unica vez por evento. Sem grant a anon/authenticated.';

COMMENT ON TABLE public.tarefa_papeis_vagos IS
  '[RLS-sem-policy: intencional] Papeis sem dono no momento, abertos por tarefas_abrir_papel_vago e fechados por tarefas_fechar_papeis_preenchidos (SECURITY DEFINER). Sem grant a anon/authenticated.';

COMMENT ON TABLE public.tarefa_rodizio_posicao IS
  '[RLS-sem-policy: intencional] Posicao corrente do rodizio por papel, avancada por tarefas_rodizio_escolher (SECURITY DEFINER) para distribuir tarefa sem repetir a mesma pessoa. Sem grant a anon/authenticated.';
