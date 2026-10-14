Especialista: edgar

## Escopo do diff
- 3 arquivos: `.tmp/relato.md` (este relato), `supabase/functions/connection-health-check/index.ts`
  e `supabase/functions/connection-health-check/index.test.ts` (o ÚNICO arquivo de teste, com 4
  casos de teste novos).

## O que mudou e por quê
- supabase/functions/connection-health-check/index.ts: a função passa a ler o corpo
  (`{ instanceName? }`). Com alvo de formato válido, o select leva `.eq('instance_id', alvo)`
  — a consulta devolve SÓ aquela conexão e as demais não são tocadas. Sem alvo, a varredura
  agora roda com concorrência limitada a 3 (`runWithConcurrency`) e teto total de tempo
  (`TOTAL_TIMEOUT_MS`) em vez do laço serial. O portão de papel (admin/supervisor), o rate
  limit e o caminho do cron com secret ficaram intactos.
- Alvo inválido (fora da regex do cadastro de conexão do projeto, usada em
  `evolution-api` action create-connection: `/^[a-z0-9_]{3,40}$/`) → 400 neutro, ANTES de
  qualquer rede/RPC, sem ecoar o valor recebido. Alvo bem-formado que não casa conexão → 404
  neutro, sem listar nem nomear instâncias.
- supabase/functions/connection-health-check/index.test.ts: o harness passa a aplicar o
  filtro `instance_id` no select e a aceitar `fetchImpl` assíncrono; 4 testes novos cobrem
  alvo único, alvo inválido, alvo desconhecido e a concorrência limitada.

## Prova
- vermelho antes: `deno test --config scripts/ci/deno.json --frozen ... index.test.ts` sobre
  o `index.ts` original (git show HEAD) → `FAILED | 13 passed | 4 failed` (os 4 testes novos
  reprovam: alvo único, inválido, desconhecido e concorrência).
- verde depois: `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read
  --allow-net=127.0.0.1 supabase/functions/connection-health-check/index.test.ts` →
  `ok | 17 passed | 0 failed`.
- verificação do projeto (critério 4): `zapp-verify . --rapido` →
  `VERIFY: VERDE SEM BANCO (199s)` (EXIT=0). O banco local não foi verificado porque o
  cartão não manda migration nem consulta ao banco (a mudança é só de Edge Function).

## Sensibilidade
- O diff alcança a região do requireRole/rateLimit mas NÃO afrouxa nada: o gate de
  admin/supervisor e o rate limit por usuário continuam idênticos; o teste do caso NEGADO
  (sem papel e sem cron secret → 403) segue passando, e o do cron (secret correto) também.
- O alvo só pode vir de `instanceName` do corpo e é validado pela regex antes de virar
  segmento de PATH da URL do provedor ou parâmetro da RPC `get_instance_token`.
- Nenhuma referência a banco/endpoint de produção; testes rodam com cliente e fetch
  injetados (`_injected`), sem rede.
- O que muda para quem chama: a Edge passa a aceitar corpo POST `{ instanceName? }`; sem
  alvo o comportamento é o mesmo (verifica todas), agora em paralelo limitado.

## O que NÃO fiz e por quê
- Não toquei o front: o cartão pede só a Edge; a tela "Verificar agora" passa a poder mandar
  `instanceName` (a Edge tolera a ausência do alvo).
