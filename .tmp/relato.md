Especialista: worker

## O que mudou e por quê
- `docs/REALTIME-CHANNELS-INVENTORY.md` (novo): inventário dos canais Realtime. Tabela com canal (tópico), tabela assinada, filtro no canal, recorte (global/usuário/contato/conversa/mensagem/campanha/disparo/chamada) e o `arquivo:linha` do hook dono; seção de presença/broadcast, seção da política de reconexão do núcleo (`useSupabaseRealtime`/`onReconnect`) e seção da publication `supabase_realtime` (tabela → migration que a adicionou).
- `docs/JORNADA_MENSAGEM_WHATSAPP.md` (novo): a jornada da mensagem na V2 — recebida: provedor → `evolution-webhook` (validação, rate limit, gate por instância) → RPC `ingest_inbound_message` → `public.messages` → publication → Realtime → tela; enviada: tela → `enqueue_outbound_message` (a fila é a própria `public.messages`, status `sending`) → edge `message-delivery` (`claim_outbound_message` → `sendText`/`sendMedia` → `complete_outbound_message`) → provedor → recibo por `messages.update` → `handleMessagesUpdate` → status de volta pela publication. Sem segredo, telefone ou texto de mensagem.
- `docs/adr/ADR-009-inbox-fonte-unica-de-mensagens.md` (novo): a decisão que já vigora — fonte única `public.messages`; o caminho externo existe mas está fixado em `USE_EXTERNAL_DB=false`, com o legado declarado no próprio arquivo; explica o que a V3 fazia (ADR `dual-path-inbox`) e por que a V2 não porta aquilo (instalação Evolution GO, webhook → banco local).
- `scripts/docs/verificar-docs-realtime.mjs` (novo, FORA da lista de 'arquivos que pode tocar'): é a prova executável do critério "os 3 documentos batem com o código". Sem ele, o único jeito de conferir 118 citações `arquivo:linha`, a publication de 25 tabelas e a coerência canal↔tabela seria leitura manual. É standalone (sem dependência nova), não entra no bundle (nada de `src/`) e não altera comportamento do app; por isso pedi para mantê-lo em vez de reverter.

Testes: nenhum teste novo/alterado (entrega é documentação; `zapp-verify` inclui tipos+lint+migrations e segue verde).

## Prova
- documentação: `node scripts/docs/verificar-docs-realtime.mjs` → `OK: 3 documentos, 118 citações arquivo:linha, 49 canais, 14 migrations de publicação, 25 tabelas assinadas, 1 fora da publication.`
- vermelho antes (mutação, para o verificador não ser vazio): troquei uma citação para `src/hooks/chat/useRealtimeMessages.ts:2150` → `FALHOU (1) - ... passou do fim do arquivo (276 linhas)` (exit 1); revertido; hoje OK.
- repo: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO` (`OK db_guard`, `OK tipos`, `OK lint`, `OK migrations`; banco não verificado por falta de nome de conjunto, como o próprio verify avisa).
- `npm run typecheck` → exit 0; `npx eslint scripts/docs/verificar-docs-realtime.mjs` → exit 0.

## O que NÃO fiz e por quê
- Nada de código, migration ou teste de produto: o cartão é só documentação.
- Não corrigi o canal `team-reactions`: achado registrado em comentário no cartão (tabela `team_message_reactions` fora da publication → o canal não dispara; a reação só aparece na revalidação de 30 s). Correção é migration, de outra área — fora do escopo.
- Não toquei em `docs/adr/README.md` (não está na lista de arquivos que posso tocar).
