Especialista: edgar

## Números reais do cartão (medidos no diff vs base e no runner)
- Arquivos no diff do cartão: 3 — `supabase/functions/_shared/evolution-webhook-messages.ts` (código),
  `supabase/functions/_shared/away-message-webhook.test.ts` (novo) e `.tmp/relato.md`.
- Arquivo de teste: 1. Casos de teste: 9 (contagem `grep -c "Deno.test("` no arquivo = 9; o runner confirma
  `ok | 9 passed | 0 failed`).

## Sensibilidade
- Padrões do diff: NÃO toquei `rateLimit`, `verifyHmac`, `requireRole` nem `DELETE`. Uso `service_role` — o MESMO
  cliente (service key) que o webhook já usa — para enfileirar/claim/complete a ausência pelo pipeline oficial de
  mensagens (`messages` + `claim_outbound_message`/`complete_outbound_message`/`fail_outbound_message`). Nenhuma
  credencial nova, nenhum `fetch` solto: o envio passa pelo `evoFetch` com o token da instância
  (`resolveInstanceToken`), igual à edge `message-delivery`.
- Nenhuma proteção afrouxada. O caminho NOVO é fail-closed em seis pontos: sem linha/`is_enabled` em
  `away_messages`, dentro do horário comercial, com atendente atribuído, em cooldown, erro na leitura do horário e
  conexão sem dono/perfil ativo → a ausência NÃO sai. Provas: testes "conexão sem dono/perfil ativo não envia
  (fail-closed)", "erro na leitura do horário comercial não envia (fail-closed)", "dentro do horário não envia
  nada", "configuração desabilitada, atendente atribuído e cooldown barram o envio".
- Sem referência a banco/endpoint de produção: os testes usam um duble de banco; zero rede real. Sem log de
  telefone, token ou texto — os logs citam só `id`/`contact_id`.
- Para quem chama: nada muda no app nem no provedor. Este código só é invocado pelo webhook inbound
  (`handleIncomingMessage`), no fim do bloco de mensagem NOVA do contato, e nunca em mensagem de opt-out.

## O que mudou e por quê
- `supabase/functions/_shared/evolution-webhook-messages.ts` (único arquivo de produção tocado):
  - `sendAwayMessageIfNeeded(...)` — no pipeline inbound, quando `tx.outcome === 'inserted'` (mensagem NOVA do
    contato), a conexão está FORA do horário (`is_within_business_hours`), `away_messages.is_enabled` e a conversa
    NÃO tem atendente, envia a mensagem de ausência PELO PIPELINE OFICIAL (INSERT em `messages` com
    `status='sending'` e `client_message_id` → `claim_outbound_message` → provedor → `complete_outbound_message`).
    É o mesmo contrato que a edge `message-delivery` consome, então a mensagem aparece no inbox como qualquer
    enviada, e o `fail_outbound_message` deixa a linha terminal quando o provedor recusa.
  - `awayClientMessageId(contactId, janela)` — UUID DETERMINÍSTICO (FNV-1a 32 bits em 4 pistas) por (contato,
    janela); dois isolates produzem o mesmo id, então a deduplicação é feita pela CONSTRAINT
    `ux_messages_contact_client_message_id (contact_id, client_message_id) WHERE client_message_id IS NOT NULL` —
    não por consulta prévia. Reprocessar o evento devolve 23505 e não reenvia.
  - `awayWindowIndex(nowMs)` + `AWAY_MESSAGE_COOLDOWN_HOURS = 12` — a leitura do cooldown confere a janela ATUAL e a
    ANTERIOR; como as janelas têm exatamente o tamanho do cooldown, o menor intervalo possível entre duas ausências
    é ≥ 12 h (a borda não fura).
  - `agent_id` da ausência = dono da conexão (`whatsapp_connections.created_by`), com o perfil checado ATIVO — o
    pipeline exige perfil ativo e a ausência é do sistema, não de um atendente. Sem dono/perfil ativo não envia
    (nunca se empresta o perfil de outra pessoa).
  - Ramo de erro igual ao da edge oficial: 4xx → `fail_outbound_message` (terminal); 5xx/tempo/id ausente/recibo não
    persistido → `fail_outbound_message` + `enqueueEffectReconcile` (reconciliação SOMENTE-LEITURA, sem reenvio cego
    — nada de envio parcial). A função NUNCA lança: falha na ausência não derruba o processamento da mensagem
    recebida (há `try` externo registrando o motivo).
  - Chamada no fim do bloco de mensagem nova: `if (!optOutKeyword) sendAwayMessageIfNeeded(...)` — não responde
    ausência a quem acabou de pedir para sair, nem quando há atendente (checado no helper).
- `supabase/functions/_shared/away-message-webhook.test.ts` (novo; caminho da lista "ARQUIVOS QUE PODE TOCAR" —
  `supabase/functions/_shared/*.test.ts`): 9 testes pelo fluxo REAL (`handleIncomingMessage`), não chamando o helper
  isolado.

## Cooldown — o que um cartão de banco precisaria
A trilha de `messages` não tem coluna de controle de ausência, então usei o que ela já permite: `client_message_id`
determinístico por (contato, janela de 12 h) + o UNIQUE parcial acima. O cooldown de 12 h está no CÓDIGO
(`AWAY_MESSAGE_COOLDOWN_HOURS`). Para torná-lo configurável por conexão, um cartão de banco precisaria de uma
coluna ADITIVA, por ex. `ALTER TABLE public.away_messages ADD COLUMN cooldown_hours integer NOT NULL DEFAULT 12`
(com `-- Rollback: ALTER TABLE public.away_messages DROP COLUMN cooldown_hours;`) e um teto/validação; sem essa
coluna, o comportamento é o do código.

## Prova
- Vermelho antes (produção na BASE, só o teste novo presente):
  `git stash push -- supabase/functions/_shared/evolution-webhook-messages.ts` +
  `deno test --allow-env --allow-net --allow-read --no-check _shared/away-message-webhook.test.ts`
  → `FAILED | 0 passed | 1 failed (20ms)` (o teste importa `sendAwayMessageIfNeeded`/`awayClientMessageId`, que não
  existem na base: o módulo não carrega — o comportamento testado não existe sem a mudança).
- Verde depois (mesmo arquivo de teste):
  `deno test --allow-env --allow-net --allow-read --no-check _shared/away-message-webhook.test.ts`
  → `ok | 9 passed | 0 failed (43ms)`.
- Suíte inteira da pasta (sem regressão):
  `deno test --allow-env --allow-net --allow-read --no-check _shared/__tests__/`
  → `ok | 627 passed | 0 failed | 2 ignored (15s)`.
- `zapp-verify . --rapido` → **NÃO fechou verde por falha de EXECUÇÃO do ambiente, não do cartão**: rodou 1170s e
  parou em `VERIFY: VERMELHO em tipos (919s)`. O log real mostra OOM/kill do typecheck:
  `node .../tsc -p tsconfig.app.json ... Killed` → `tc-rapido: tsc saiu 137 em app (falha de execução, NÃO é aprovação)`;
  antes disso, `zapp-sem: esperando vaga no pool 'pesado' (3 em uso)` por 13 min e `free -g` com 4 GB livres de 47
  (três cartões rodando typecheck ao mesmo tempo na mesma máquina). O passo que falhou é o typecheck do **app**
  (`tsconfig.app.json`) — meu diff não toca `src/`: os dois arquivos do cartão são de `supabase/functions` (Deno), fora
  desse tsconfig. Tentativa anterior também terminou com exit 137. Por isso a prova do cartão é a suíte Deno da área,
  medida duas vezes verde (acima), e não o `--rapido` desta máquina carregada.

## O que NÃO fiz e por quê
- Não criei migration nem toquei banco: sem coluna nova, o cooldown usa a CONSTRAINT existente; uma coluna nova
  seria cartão de banco (registrado acima).
- Não toquei telas (`MessagesSettings`/`useBusinessHours`): já leem/gravam `away_messages`; a V3 não envia e o
  cartão é da área de Edge.
- Não loguei telefone, token nem texto de mensagem.
