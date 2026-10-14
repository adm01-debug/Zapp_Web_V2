Especialista: worker (testes) (area-testes-do-produto)

## O que verifiquei
Cartão retomar do item (#358, R2-INF-011): o defeito é "prova de IA coloca senha/token em argv e deixa sessão Auth no arquivo de saída", no roteiro scripts/qa/prova-orcamento-rate-limit.sh.

Confira primeiro, como o cartão manda, se o defeito ainda existe no código ATUAL do workspace (base dia/2026-10-13): NÃO existe. A correção já está na ponta do dia — os commits 8612ad8021 ("fix(ci): prova de orcamento nao altera tmpdir (#358)") e 3d314c6007 ("fix(ci): retoma prova de orcamento sem credenciais em argv") são ancestrais do HEAD (`git merge-base --is-ancestor <sha> HEAD` verdadeiro para os dois). Não houve conflito a resolver: o workspace já nasceu de dia/2026-10-13 com o fix aplicado, e a prova de regressão correspondente (scripts/ci/prova-orcamento-argv-secrets.unit.mjs) já está no repositório. Não recomecei nem re-cherry-piquei: o commit 9bd026013 do cartão antigo seria idêntico ao que já está na ponta.

Estado do código atual (scripts/qa/prova-orcamento-rate-limit.sh):
- corpo do login montado com `jq -nc '{...$ENV...}'` e entregue ao curl por `--data-binary @-` (stdin), nunca por argv;
- cabeçalhos com credencial (apikey, Authorization) vivem num `--config` privado do curl dentro de `mktemp -d` removido por trap em EXIT/INT/TERM;
- a resposta completa do Auth fica em `$PRIV/login.json`; no diretório de saída só vai `login-resumo.json` com os campos redigidos (token_type, expires_in, error, error_code, error_description, msg).

## Prova
- verde: `node scripts/ci/prova-orcamento-argv-secrets.unit.mjs` →
  `✔ sucesso: nenhum segredo em argv, corpo do login por stdin, saida redigida e exit 0` /
  `✔ falha de login: exit != 0, saida sem segredos e diretorio privado varrido` → `pass 2 fail 0` (exit 0).
- verde (sem regressão da correlação por RUN_ID): `node scripts/ci/prova-orcamento-rate-limit.unit.mjs` → `pass 13 fail 0` (exit 0).
- vermelho antes (mutação 1 — credencial em argv): reintroduzi `-H "apikey: $SUPABASE_ANON_KEY"` no login no lugar do `--config` → teste vermelho, `AssertionError: argv de processo contem anonKey mesmo no caminho de falha` → `fail 1`.
- vermelho antes (mutação 2 — sessão Auth na saída): troquei o resumo redigido por `cp "$PRIV/login.json" "$OUT/login.json"` → teste vermelho, `AssertionError: o diretorio de saida tem que ser publicavel: sem senha, anon key, tokens nem sessao Auth` → `fail 1`.
- revertidas as duas mutações → `git status --short` vazio e o teste de volta a `pass 2 fail 0`.

## O que NÃO fiz e por quê
- Não commitei código: o cartão manda fechar sem commit quando o defeito já está corrigido na ponta atual. O diff desta entrega é vazio.
- Não mexi em produção, migration, Edge nem dependência nova: fora do pedido original.
