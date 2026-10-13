Especialista: edgar

## Sensibilidade
- O diff toca o padrão `service_role` (o client privilegiado é criado em `buildPorts`) e uma chamada externa
  (Evolution). **Nada mudou no encadeamento de segurança**: `requireAuth` → `checkAccess` com o JWT do chamador
  (RLS de `messages`) → e só DEPOIS o `service_role`. Nada de `verifyHmac`, `requireRole` nem `DELETE`.
- **Nenhuma proteção afrouxada**; prova do caso negado: teste "negado — sem acesso à mensagem" (403, a linha nem é
  carregada, `acesso` decide antes da leitura privilegiada), "negado — nenhum tipo da LISTA chama a Evolução nem
  carimba tentativa" (13 tipos), "negado — apagada" e "negado — sem autenticação".
- **Nenhuma referência ao banco/endpoint de produção.** Testes usam portas dublês (sem rede/banco/credencial);
  `SUPABASE_*`/`EVOLUTION_*` só são lidos em runtime pelas portas de produção.
- **O que muda para quem chama (MR2):** o `status` continua o mesmo (`ok|ja_permanente|indisponivel|negado`) — é
  aditivo. No `indisponivel` agora vem `motivo` e, em espera, `tentar_apos` (segundos). Quem só olhava `status`
  segue funcionando; quem quiser refinar o botão passa a distinguir espera/passageira/definitiva.
- Motivo sem PII: são três palavras fechadas (`em_espera`, `falha_temporaria`, `expirada`); nada de telefone,
  token, texto de mensagem ou URL em log/corpo.

## O que mudou e por quê
- `supabase/functions/recover-message-media/index.ts`:
  - `indisponivel` deixou de ser um balde único e passou a devolver `motivo` (+ `tentar_apos` em `em_espera`),
    atendendo ao PROBLEMA do cartão (falha passageira não pode virar perda definitiva).
    Mapa fechado dos motivos: cooldown de 10 min → `em_espera` (com `tentar_apos`); Evolution 404/410, 400 de
    "expirada/não encontrada", 200 sem bytes, ou mensagem sem `external_id`/`whatsapp_connection_id` → `expirada`
    (definitivo, sem botão); rede/timeout/5xx/429/403/408, upload falho, update falho, carimbo perdido ou erro de
    leitura → `falha_temporaria` (retentável). Cada um desses caminhos tem teste.
  - Novo puro `classifyEvolutionFailure(status, body)`: traduz a resposta da Evolution em motivos, retentável por
    padrão e definitivo só quando a mídia não existe mais.
  - Novo puro `cooldownRemainingSeconds` (fonte única do `tentar_apos`) e `isRecoverableMediaType` (allowlist).
  - Nova lista `NON_RECOVERABLE_MESSAGE_TYPES` (`ptv`, `viewOnce`, `vcard`, `contact`, `location`, `liveLocation`,
    `reaction`, `poll`, `pollUpdate`, `sticker`, `ephemeral` + alias de view-once): documenta e é testada; a recusa
    em si continua pela allowlist, que é mais segura que uma denylist.
  - `fetchMedia` da porta passou a devolver `FetchOutcome` (bytes OU motivo), sem exceção escapando (rede/timeout
    viram `falha_temporaria`, nunca 500 sem `status`).
- `supabase/functions/recover-message-media/index.test.ts`: dublês ajustados ao novo `FetchOutcome` e testes novos
  (os 3 motivos, a lista completa de tipos, `classifyEvolutionFailure`, `cooldownRemainingSeconds`).

## Diff desta entrega
- 3 arquivos alterados, sendo 1 de teste; 7 casos de teste novos; nenhum arquivo fora dos
  ARQUIVOS QUE PODE TOCAR do cartão.

## Prova
- vermelho antes (teste novo contra o `index.ts` anterior a esta entrega):
  `deno test … recover-message-media/index.test.ts` → `TS2305: … has no exported member 'classifyEvolutionFailure'`
  (e `cooldownRemainingSeconds`, `isRecoverableMediaType`, `NON_RECOVERABLE_MESSAGE_TYPES`, `FetchOutcome`)
  → `Found 5 errors … error: Type checking failed.`
- verde depois:
  `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read supabase/functions/recover-message-media/index.test.ts`
  → `ok | 24 passed | 0 failed (40ms)`
- verificação do cartão: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO (158s)` (OK dependencias/db_guard/tipos/lint/migrations).

## O que NÃO fiz e por quê
- Não criei status novo nem migration: é adendo ao contrato existente (só o campo `motivo`), como o cartão pede.
- Não toquei `ESTADO.md` nem o manifesto de deploy: fora dos arquivos do cartão (o integrador regenera).
- `viewOnceMessage`/`viewOnceMessageV2`/`ephemeral` foram incluídos na lista por nome, embora a V2 já desembrulhe
  view-once no webhook (o cartão pede a lista completa).
