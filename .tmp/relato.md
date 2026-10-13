Especialista: worker (geral)

## O que mudou e por quê
- `docs/REALTIME-CHANNELS-INVENTORY.md` (novo): inventário dos canais Realtime da base de hoje. Cada linha da tabela diz canal, tabela assinada e `arquivo:linha`; seção 5 diz qual migration repôs cada tabela na publication `supabase_realtime`; seção 4 diz a política de reconexão do núcleo (tópico físico `zapp:<key>`, revalidação só após queda, limite de 5 s).
- `docs/architecture/JORNADA_MENSAGEM_WHATSAPP.md` (novo): a jornada ponta a ponta com `arquivo:linha` — provedor → webhook (`handleEvolutionWebhook`), webhook → banco pela RPC `ingest_inbound_message`, banco → tela pelo Realtime, tela → fila (a fila é `public.messages` com `status = 'sending'`) → edge `message-delivery` → Evolution → recibo por `messages.update`.
- `docs/adr/ADR-009-fonte-unica-de-mensagens.md` (novo): decisão de fonte única da mensagem visível (`public.messages`), com a flag `USE_EXTERNAL_DB` fixada em `false`, o motivo do legado (declarado no próprio arquivo externo) e a consistência com o ADR equivalente do V3.
- `scripts/docs/verificar-docs-realtime.mjs` (novo): verificador standalone (sem dependência nova) que relê as três páginas e falha se (a) algum `arquivo:linha` citado não existir, (b) um canal não apontar tabela realmente assinada no código, (c) a tabela não estiver na publication pelo replay das migrations, (d) uma linha da tabela de publicação citar migration que não adiciona aquela tabela, ou (e) uma tabela marcada como fora da publication estiver publicada.

## Prova
- verificação da documentação: `node scripts/docs/verificar-docs-realtime.mjs` → `OK: 3 documentos, 118 citações arquivo:linha, 39 canais, 14 migrations de publicação, 22 tabelas assinadas, 1 fora da publication.`
- vermelho antes (mutação da própria página): com `useRealtimeMessages.ts:2150` no lugar de `:215`, o mesmo comando devolveu `FALHOU (1)` com `src/hooks/chat/useRealtimeMessages.ts:2150 passou do fim do arquivo (276 linhas)`, exit 1; revertido com `patch` e hoje sai `OK`.
- verificação do repo: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO` (tipos, lint e migrations OK; banco local não verificado porque o comando não recebeu nome de conjunto).
- `NODE_OPTIONS=--max-old-space-size=6144 npm run typecheck` → `TYPECHECK_EXIT=0` (a primeira execução foi morta por OOM; repetida com heap maior passou).
- `npx eslint scripts/docs/verificar-docs-realtime.mjs` → exit 0.

## O que NÃO fiz e por quê
- Não mexi em código de produção, migration, teste nem Edge Function: o cartão é só documentação (estático).
- Não consertei o canal `team-reactions`: a causa (tabela fora da publication) é achado de outra área; registrado em comentário no cartão, não corrigido aqui.
- Não atualizei `docs/adr/README.md`: não está na lista de arquivos que eu posso tocar neste cartão.

## Achado registrado em comentário no cartão
- `src/hooks/team-chat/useTeamMessageReactions.ts:64` assina `team_message_reactions`, que nenhuma migration adicionou à publication `supabase_realtime`; o evento não chega e a reação só aparece na revalidação (`staleTime: 30_000`, `:58`).
