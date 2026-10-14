Especialista: edgar

## Sensibilidade
- Toca `service_role` (client de serviço que grava `whatsapp_connections`, só no handler server-side) e `rateLimit` (novo `enforceRateLimit` por usuário). Nada disso afrouxa proteção: o gate admin/supervisor (`is_admin_or_supervisor`) e o `verify_jwt` continuam iguais, e o rate limit foi ADICIONADO, não removido.
- Caso NEGADO provado: `instanceName` inválido (`bad/../name`), ausente, ou > 40 caracteres → 400, sem tocar banco; não-admin → 403; sem `Authorization` → 401; rate limit estourado → 429 — tudo antes de qualquer escrita.
- Nenhuma referência a banco/endpoint de produção; nenhum segredo. Prova local com dependências injetadas (zero rede, zero banco).
- O que muda para quem chama: `sync-contacts`/`full-sync`/`sync-messages`/`sync-all-messages` numa instância SEM conexão passam a responder 404 "Conexão não encontrada" (antes criavam/assumiam conexão ou devolviam 500). O app só chama essas ações para conexões que ele mesmo já listou.

## Arquivos (5 no diff, 2 de teste)
- `supabase/functions/evolution-sync/index.ts` (tocado) — handler + validação/tetos/rate limit.
- `supabase/functions/evolution-sync/index.test.ts` (novo, teste).
- `supabase/functions/_shared/evolution-sync-actions.ts` (tocado) — é um dos "módulos importados que ele usa", que o próprio cartão libera; é onde vive o insert fantasma que o cartão manda remover, então é indispensável.
- `supabase/functions/_shared/__tests__/evolution-sync-actions.test.ts` (estendido, teste) — é o test do módulo acima; a prova do 404/sem-escrita mora aqui.
- `.tmp/relato.md` (relato).

## O que mudou e por quê
- `supabase/functions/evolution-sync/index.ts`: extrai o handler para `handleEvolutionSync(req, deps)` (com `if (import.meta.main) Deno.serve(...)`, padrão das outras Edges) para poder testar; valida `instanceName` contra a MESMA regex das outras Edges de instância (`/^[a-z0-9_]{3,40}$/`, conforme `evolution-api/index.ts`) → 400 em pt-BR; limita `page`/`offset`/`messagesPerContact` via `clampInt` (tetos `MAX_PAGE`=1000, `MAX_OFFSET`=1000, `MAX_MESSAGES_PER_CONTACT`=1000); adiciona rate limit por usuário (10/min) com o `enforceRateLimit` compartilhado; no client de usuário tipado, `rpc` devolve `unknown` (sem `any` e sem `deno-lint-ignore`).
- `supabase/functions/_shared/evolution-sync-actions.ts`: novo `requireConnection()` — resolve a conexão e devolve 404 se não existir; as quatro ações que exigem conexão deixam de inserir em `whatsapp_connections` (o `sync-contacts` e o `full-sync` criavam, a cada chamada, uma linha com `status: 'connected'` e `phone_number: ''` para qualquer nome de instância — a conexão fantasma). Ramo de erro comparado: `sync-messages`/`sync-all-messages` antes lançavam `throw` → 500; agora devolvem 404 com a mesma mensagem pt-BR. Nada mais mudou de semântica.

## Verificação
- `zapp-verify . --rapido` (com `NODE_OPTIONS=--max-old-space-size=4096`): **VERDE SEM BANCO (394s)** — `OK dependencias`, `OK db_guard`, `OK tipos` (390s), `OK lint` (3s), `OK migrations` (1s); `AVISO banco_local NÃO VERIFICADO: sem nome de conjunto` (o `--rapido` não sobe banco; a prova funcional é o `deno test` abaixo, com dependências injetadas, zero rede/banco). O typecheck só passa quando recebe heap explícito: sem isso a máquina do pool morre por OOM (exit 137) — é ambiente, não o diff (confirmado pelo `jev-juiz falha <log>`: **environment, certeza 0.92**).

## Prova
- verde depois: `deno test --allow-env supabase/functions/evolution-sync/index.test.ts supabase/functions/_shared/__tests__/evolution-sync-actions.test.ts` → `ok | 12 passed | 0 failed (200ms)` — são 12 casos na execução, dos quais 9 são novos neste cartão (8 em `index.test.ts` + 1 no test de actions) e 3 já existiam no arquivo de actions.
- vermelho antes: os 8 casos de `index.test.ts` importam `handleEvolutionSync`/`clampInt`, que não existem na base; o caso novo de actions ("instância desconhecida: syncContacts devolve 404 e não escreve nada") afirma status 404 e `inserted.length === 0`, enquanto o código da base devolvia 200 e inseria a conexão. (O fechar roda os testes alterados contra a base e registra o vermelho.)
- commit único (código + testes + relato), sem sha citado aqui porque o amend muda o sha; o bloco FATOS MEDIDOS do fechar traz o commit real.

## Avisos do juiz automático (não procedem)
- Números: batem — 5 arquivos no diff (`.tmp/relato.md`, `evolution-sync/index.ts`, `evolution-sync/index.test.ts`, `evolution-sync-actions.ts`, `__tests__/evolution-sync-actions.test.ts`), 2 são de teste, 9 casos de teste novos (8 + 1); a execução `deno test` mostra 12 passed porque inclui os 3 casos que já existiam no arquivo de actions.
- Arquivos além de `index.ts`: `_shared/evolution-sync-actions.ts` é um dos "módulos importados que ele usa" que o próprio cartão libera, e é onde vive o insert fantasma que o cartão manda remover; `__tests__/evolution-sync-actions.test.ts` é o test desse módulo, onde a prova do 404/sem-escrita mora. Sem eles o critério "nenhuma conexão fantasma" não teria como ser cumprido nem provado.

## O que NÃO fiz e por quê
- `setup-webhook` não passou a exigir conexão existente: ele não lê nem grava `whatsapp_connections` (só configura o webhook na Evolution por nome de instância) e é usado no fluxo de criação atômica antes de a linha existir; movê-lo para 404 quebraria a criação. Ele não cria conexão fantasma.
- Não regenerei `supabase/deployment-manifest.json` (arquivo derivado; o integrador cuida).
