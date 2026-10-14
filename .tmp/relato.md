Especialista: workersql

## O que mudou e por quê
- supabase/functions/detect-new-device/index.ts: o insert em user_devices passa a tratar o
  erro 23505 (unique_violation) como "dispositivo já conhecido" — rebusca a linha vencedora
  por (user_id, device_fingerprint) e segue com is_new_device=false. Só o caminho de insert
  bem-sucedido marca is_new_device=true, então o e-mail e o security_alerts saem uma única
  vez. Antes, o insert concorrente lançava e a requisição virava 500.
- supabase/functions/detect-new-device/index.test.ts: teste novo da corrida de duas abas
  (insert devolve 23505 → 200, is_new_device=false, sem e-mail, sem alerta).
- supabase/tests/user_devices_unique.sql (novo): prende a garantia de banco no banco LOCAL
  de migrations reais — a UNIQUE existe, não há grupo (user_id, device_fingerprint) duplicado,
  a 2ª inserção igual bate em 23505 e um par diferente continua entrando.

## Migration: não é necessária neste cartão (já está no código atual)
O cartão manda confirmar no código ATUAL. Confirmado: a UNIQUE já existe desde a migration
20251231123128_44dfe57a-e66d-4ffe-ad25-544966e4b9a3.sql, linha 16 — `UNIQUE(user_id,
device_fingerprint)` dentro do CREATE TABLE public.user_devices, que gera a constraint
user_devices_user_id_device_fingerprint_key. Por isso NÃO criei
supabase/migrations/<ts>_user_devices_unique.sql: uma migration nova só repetiria uma
constraint existente (índice duplicado) e não teria rollback honesto. A prova no banco LOCAL
abaixo mostra a constraint presente e ativa.
Duplicatas no banco REAL: não consultei produção (limite do perfil); quem confere é o Claude.
Na base LOCAL (migrations reais, sem dado) o teste T2 mede zero grupos duplicados.

## Prova
- vermelho antes (Edge), o teste novo contra o código anterior:
  `deno test --allow-env --allow-net --filter 23505 supabase/functions/detect-new-device/index.test.ts`
  → `FAILED | 0 passed | 1 failed | 12 filtered out` (o insert com 23505 estourava).
- verde depois (Edge), mesmo comando sem --filter:
  `ok | 13 passed | 0 failed (86ms)`.
- vermelho antes (banco): `.tmp/red-user-devices.sql` derruba a constraint dentro de uma
  transação e reproduz o defeito do cartão → `RED: sem a UNIQUE -> 2a insercao aceita? t ;
  linhas do par: 2`; o ROLLBACK devolve a constraint (conferido depois: a constraint está de
  volta).
- verde depois (banco):
  `zapp-db-local psql . v2-2610132326eac1 < supabase/tests/user_devices_unique.sql`
  → `NOTICE: user_devices_unique: UNIQUE (user_id, device_fingerprint) ok; 2a insercao igual
  -> 23505; par diferente aceito`.
- critério do cartão: `zapp-verify . --rapido` (rodado pelo fechar, resultado nos FATOS).

## O que NÃO fiz e por quê
- Não criei migration (ver acima): a UNIQUE já está no esquema atual.
- Não toquei banco real nem schema-manifest; nenhum GRANT/RLS/papel foi alterado neste diff.

## Ressalva: o contador de testes do fechar não vê o teste Deno (falso negativo)
O bloco FATOS diz "nenhum arquivo de teste alterado neste cartão", mas o stat do próprio bloco
lista `supabase/functions/detect-new-device/index.test.ts | 91 +` — o contador não reconhece o
teste Deno das Edge Functions (`supabase/functions/**/*.test.ts`); só olha os caminhos de
vitest. O teste novo é real, está no MESMO commit 2087548847, foi rodado nesta sessão e é
exatamente o que prova o defeito (vermelho antes: `FAILED | 0 passed | 1 failed | 12 filtered
out`; verde depois: `ok | 13 passed | 0 failed`). O arquivo está em "ARQUIVOS QUE PODE TOCAR"
do cartão e a suíte Deno é a oficial deste módulo. Repeti este mesmo fechar por causa disso.
