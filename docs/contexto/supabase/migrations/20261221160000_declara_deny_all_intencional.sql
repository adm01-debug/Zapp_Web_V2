COMMENT ON TABLE public.evento_destinos IS
  '[RLS-sem-policy: intencional] Destinos registrados do kit de eventos. Lida e escrita pelas funcoes SECURITY DEFINER eventos_publicar, eventos_finalizar, eventos_reservar_lote e eventos_republicar_sem_destino. Sem grant a anon/authenticated: o front nunca a toca direto.'

COMMENT ON TABLE public.evento_inbox IS
  '[RLS-sem-policy: intencional] Entrada do kit de eventos (idempotencia por chave de negocio). Escrita por eventos_receber e reprocessada por eventos_reprocessar_entrada / eventos_reaplicar_colaboradores, todas SECURITY DEFINER. Sem grant a anon/authenticated.'

COMMENT ON TABLE public.evento_publicacao_falha IS
  '[RLS-sem-policy: intencional] Trilha das publicacoes que falharam, para republicacao dirigida por eventos_republicar_sem_destino. Preenchida por eventos_publicar (SECURITY DEFINER). Vazia e o estado desejado. Sem grant a anon/authenticated.'

COMMENT ON TABLE public.outbox IS
  '[RLS-sem-policy: intencional] Outbox transacional do kit de eventos: o evento e gravado na mesma transacao do fato que o originou e so depois e despachado. Escrita por eventos_publicar, drenada por eventos_reservar_lote (SECURITY DEFINER). Sem grant a anon/authenticated.'

COMMENT ON TABLE public.outbox_entregas IS
  '[RLS-sem-policy: intencional] Uma linha por tentativa de entrega de cada evento do outbox. Escrita e fechada por eventos_reservar_lote / eventos_finalizar / eventos_reenfileirar / eventos_reenviar_janela (SECURITY DEFINER). O cron promo-eventos-despachante-1min a varre a cada minuto, por isso o alto idx_scan com zero linhas: e despachante acordando, nao defeito. Sem grant a anon/authenticated.'

COMMENT ON TABLE public.pode_fechar_sinais IS
  '[RLS-sem-policy: intencional] Trilha do sinal "pode fechar" detectado no webhook do WhatsApp. Escrita pela edge whatsapp-webhook (supabase/functions/whatsapp-webhook/index.ts:315) via service_role, de proposito fora da transacao da ingestao: falhar aqui nunca pode virar 500 para a Meta, e o desfecho fica registrado em vez de sumir em silencio. Vazia e o estado desejado. Sem grant a anon/authenticated.'

COMMENT ON TABLE public.tarefa_carteira IS
  '[RLS-sem-policy: intencional] Carteira de responsaveis do Tarefas: de quem e cada cliente. Lida por tarefas_resolver_responsavel e mantida por tarefas_aplicar_carteira (SECURITY DEFINER). Sem grant a anon/authenticated.'

COMMENT ON TABLE public.tarefa_inbox IS
  '[RLS-sem-policy: intencional] Entrada de eventos do Tarefas, consumida por tarefas_processar_evento (SECURITY DEFINER), que garante o processamento uma unica vez por evento. Sem grant a anon/authenticated.'

COMMENT ON TABLE public.tarefa_papeis_vagos IS
  '[RLS-sem-policy: intencional] Papeis sem dono no momento, abertos por tarefas_abrir_papel_vago e fechados por tarefas_fechar_papeis_preenchidos (SECURITY DEFINER). Sem grant a anon/authenticated.'

COMMENT ON TABLE public.tarefa_rodizio_posicao IS
  '[RLS-sem-policy: intencional] Posicao corrente do rodizio por papel, avancada por tarefas_rodizio_escolher (SECURITY DEFINER) para distribuir tarefa sem repetir a mesma pessoa. Sem grant a anon/authenticated.'
