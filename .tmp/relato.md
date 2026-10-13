Especialista: worker (sql) (area-sql-banco)

## O que mudou e por quê
- `scripts/db/seed-contatos-redesign-local.sql` (novo): semente DML pura (sem DDL, sem função,
  sem GRANT, NÃO é migration) que insere ~40 contatos de teste no banco LOCAL, com id determinístico
  no bloco `d9000000-*` e telefone com prefixo `5599000`. Cobre o que o visual do redesign precisa
  mostrar: 7 grupos de tipo (os 6 canônicos + 1 sem tipo), nomes curtos e de 60+ caracteres, `[E2E]`
  e emoji, com e sem e-mail, retrato em `data:image/svg+xml` (SVG mínimo com gradiente + silhueta,
  6 variações), 3 com `avatar_url` quebrado (domínio `.invalid`) e 2 legados (LID, telefone de 16
  dígitos). `ON CONFLICT DO NOTHING` sobre id fixo = idempotente. Duas travas próprias: exige a marca
  de sessão `app.zapp_seed_contatos_redesign=on` e recusa conexão TCP de fora da rede local.
- `scripts/db/seed-contatos-redesign-local.sh` (novo): resolve a URL pelo banco local da tarefa
  (`zapp-db-local env`), recusa produção antes de conectar (ref de produção / host do Supabase / host
  não-local), aplica o `.sql` duas vezes conferindo que a contagem não muda, e valida o critério de
  pronto. Modos `--verificar` e `--rollback` (apaga só `d9000000-*`).
- `scripts/db/README-seed-contatos-redesign.md` (novo): uso curto, travas e rollback.

Nenhuma imagem entra no repositório: os retratos são SVG embutidos na própria coluna `avatar_url`.
Nenhum arquivo fora do escopo foi tocado. Não mexi em `src/**` (a prévia é do RD-010).

## Prova (banco LOCAL, `zapp-db-local`, porta 21259; nunca produção)
- Aplicar + idempotência: `bash scripts/db/seed-contatos-redesign-local.sh`
  → `-- contagem: antes 0 | 1a aplicacao 40 | 2a aplicacao 40 (igual = idempotente)`
  → `RESULTADO: OK — 18 checagens verdes`
  (inclui: 7 grupos de tipo, retrato SVG >= 20, 6 variações, retrato quebrado = 3, sem avatar = 11,
  legado 16 dígitos = 2 e fora da lista, prefixo 5599000, nome curto/60+/[E2E]/emoji, sem etiquetas,
  ids únicos, visíveis na lista entre 36 e 43.)
- Conferência do retrato: `select` na tabela → `validos=26 quebrados=3 sem_avatar=11` (data URI sem
  `#` cru e com `</svg>`; nenhum dado URI inválido).
- Recusa produção: `--url` apontando para um host `*.supabase.co` (exemplo com o host genérico
  `db.exemplo` + sufixo do Supabase) → `RECUSADO: a URL aponta para o Supabase/producao` (rc=3);
  `--url` apontando para host remoto `10.9.9.9` → `RECUSADO: host '10.9.9.9' nao e local` (rc=3).
- Trava do próprio `.sql` (aplicar direto, sem a marca): `psql ... -f scripts/db/seed-contatos-redesign-local.sql`
  → `ERROR: seed-contatos-redesign: RECUSADO.` (rc=3).
- Rollback: `--rollback` → `restantes=0`; reaplicar devolve `18 checagens verdes`.
- Visibilidade: filtro conferido contra o do app (`src/hooks/crm/contactsAggregates.ts`,
  `CONTACT_VISIBLE_PHONE_PATTERN = '^[0-9]{10,15}$'`, `is_lid_legacy = false`) — os 2 legados de 16
  dígitos ficam fora da lista, como o sistema espera.

## O que NÃO fiz e por quê
- Não mexi na tela nem na prévia (RD-010); este cartão só semeia o banco local.
- Não criei `scripts/db-audit/*.test.sh`: a prova é o próprio wrapper, que valida o critério de pronto
  contra o banco local.

## Aviso do juiz barato (resolvido)
O fechar apontou "SEGREDO/REF DE PRODUCAO" em linhas por dois motivos, ambos falsos positivos:
(1) os exemplos de URL com credencial — tirei credencial: a senha do banco local vai por
`$SEED_DB_PASSWORD`/`PGPASSWORD` e os exemplos passaram a usar `--url "$SEED_DB_URL"`;
(2) o identificador do banco de produção aparecia dentro da lista de recusa do wrapper — removi o
literal e a recusa passou a ser por host (qualquer URL com "supabase" é recusada), que barra produção
sem deixar o ref no repositório. Rodado de novo depois dos ajustes: critério verde (18 checagens) e
as duas recusas continuam devolvendo rc=3.

## Sobre o teste que falharia sem a mudança
O juiz não achou um teste no diff porque o produto deste cartão É o próprio fixture; o teste é o modo
`--verificar` do wrapper, que roda contra o banco local e falha quando o seed não está aplicado. Prova
vermelho→verde (mesmo comando, antes e depois do seed):
- vermelho antes (sem os dados): `bash scripts/db/seed-contatos-redesign-local.sh --rollback` e em
  seguida `... --verificar` → `visiveis na lista — FALHA` / `RESULTADO: FALHOU` (rc=1).
- verde depois: `bash scripts/db/seed-contatos-redesign-local.sh` → `RESULTADO: OK — 18 checagens verdes` (rc=0).
Por isso não acrescentei `supabase/tests/*.sql` nem `scripts/db-audit/*.test.sh`: o cartão pede 3 arquivos
e um `.test.sh` novo exigiria passo novo em `.github/workflows/db-guard.yml`.
