Especialista: edgar

Tarefa t_a3d49435 — o convite de CSAT é AGENDADO no encerramento e ENTREGUE depois pelo cron.

O que fiz (diff):
- `supabase/functions/csat-auto-send/index.ts`: no encerramento a Edge agora só AGENDA — grava em `csat_surveys` (`status='scheduled'`, `send_at = agora + delay_minutes`, `message_text` já renderizado, `agent_id` do encerramento, `conversation_id` da conversa), como o CHAMADOR (a RLS de INSERT decide; nada de service role aqui). Nenhum RPC de fila é mais chamado no encerramento.
- Cooldown do convite passa a ser por CONTATO (janela de 30 dias) contando convite VIVO: `scheduled`, `sent` ou `responded`. O pendente precisa contar: o índice único do PK-03 é por CONVERSA, então dois encerramentos seguidos do mesmo contato criariam dois convites e a RPC `claim_due_csat_surveys` reivindicaria o lote inteiro (o cooldown dela só olha `sent`/`responded`).
- Repetição na MESMA conversa: decidida pelo índice único (o INSERT devolve 23505 → `scheduled:false, reason:"already_scheduled"`), nunca por select prévio. O 23505 é a trava da corrida entre duas chamadas simultâneas (as duas passam pelo cooldown e só uma grava).
- `supabase/functions/csat-dispatch/index.ts` (nova): worker de cron. Autorização `x-cron-secret` == `CRON_SECRET` (fail-closed: segredo ausente/vazio nega; a service-role key no Bearer serve para rodada manual), método POST, credenciais do provedor conferidas ANTES de reivindicar. Depois: `claim_due_csat_surveys` (PK-03) e, por convite, resolve conexão de envio (escolha da configuração de CSAT → a do contato → a mais recente conectada), resolve perfil ativo (o do convite, senão o dono da conexão), ENFILEIRA em `messages` com `client_message_id` derivado do id do convite e entrega pelo pipeline oficial: `claim_outbound_message` → `evoFetch`/sendText com o token da instância → `complete_outbound_message`. Em erro do provedor: `fail_outbound_message` + `enqueueEffectReconcile` (`message.send`).
- Falha em qualquer passo marca o convite `failed` com UPDATE escopado (`eq status='sent'`), devolve o motivo no corpo e nunca derruba o lote.

Divergências e limites (explícitos):
- A `csat_surveys` do PK-03 não tem coluna de erro: o motivo sai no log estruturado e no corpo (`failures[].motivo`), não em `feedback` — gravar diagnóstico ali misturaria com a resposta do contato.
- A resposta deixou de ter `sent` (virou `scheduled`), porque no encerramento nada é enviado. Nenhum chamador quebra: `git grep -n "csat-auto-send" -- src` = 0 resultados.
- `supabase/config.toml`: entrou `[functions.csat-dispatch] verify_jwt = false` (o cron chama com `x-cron-secret`, sem JWT).
- Convite marcado `sent` pelo claim cujo lease é de outro worker fica como está: `sent` significa "entregue ao pipeline", e a entrega em si é do pipeline de mensagens.
- A conexão de envio vem da configuração de CSAT (mesma config da `csat-auto-send`), não de uma variável de ambiente nova.

Como verificar:
- `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read supabase/functions/csat-dispatch/index.test.ts` → 22 passaram, 0 falharam (401 sem segredo / segredo errado / `CRON_SECRET` vazio; 405; 503 sem credencial do provedor e nada reivindicado; caminho feliz com `client_message_id` determinístico + claim + complete; repetição sem segundo POST; 500 do provedor → `failed` + reconciliação; recibo ausente; sem conexão conectada; sem atendente ativo; convite já respondido nunca virar failed; um convite falho não derruba o lote; escolha de conexão da config e queda para a do contato).
- `deno test ... supabase/functions/csat-auto-send/index.test.ts` → 26 passaram, 0 falharam (agendamento com atraso de 45 min em `send_at`, atraso inválido/negativo = 0, teto de 30 dias, cooldown por convite vivo, consentimento revogado, sem telefone, RLS 403, corrida do 23505).
