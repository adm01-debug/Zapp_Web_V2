- Verificação rápida (zapp-verify --rapido) no fechar: OK dependencias 0s;OK db_guard 0s;OK tipos 51s;OK lint 1s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (17/10 14:52, gerados por máquina: valem mais que números escritos à mão)
```
 .../_shared/__tests__/cors-origins.test.ts         | 74 ++++++++++++++++++++++
 supabase/functions/_shared/cors-origins.ts         | 36 +++++++++++
 2 files changed, 110 insertions(+)
```
- Nenhum arquivo de teste alterado neste cartão (há código alterado SEM teste novo: o revisor exige teste que prove)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: supabase/functions/_shared/__tests__/cors-origins.test.ts, supabase/functions/_shared/cors-origins.ts; padrão sensível: caminho:supabase/functions/_share, padrão:Access-Control-Allow

Especialista: complexo
## O que mudou e por quê
- supabase/functions/_shared/cors-origins.ts (novo, 36 linhas): politica de origem CORS em fonte unica (isAllowedOrigin, FALLBACK_ORIGIN, allowedOriginFor). E dependencia obrigatoria do validation.ts fundido no SL2 (t_10b9b03e), que importa `./cors-origins.ts`, mas o arquivo nao existe na base dia e nao veio em nenhum dos 4 sub-lotes. Conteudo identico ao da arvore do SL2 (via git checkout 0fa50e9139 -- <arq>).
- supabase/functions/_shared/__tests__/cors-origins.test.ts (novo, 5 testes): trava a allow-list (canonica, zappweb.app.br, previews do projeto, localhost/127.0.0.1; alias padrao, externa e vazio recusados) e o fallback. Molde: __tests__/ai-feature-flags.test.ts.
- FAIXA DO PAI: a verificacao da uniao foi feita em arvore com o conteudo via cherry-pick --no-commit dos commits 42015e03f1 (t_cc9ece04), 0fa50e9139 (t_10b9b03e), c2b48202d6 (t_46887e39) e df42dbfebc (t_ed87a0ff) — nao sao deste cartao e nao estao neste diff (o diff completo da uniao tem 127969 caracteres e o fechar recusa acima de 90000; por isso a entrega commita so o arquivo liquido novo + seu teste, e as 4 fatias chegam pela integracao dos cartoes pais).
- Executor: chamei o Claude Code para o teste e ele respondeu limite semanal estourado (reseta 22/10 01h); escrevi eu o teste seguindo o molde, conforme a regra do perfil.
- Delta de comportamento observado (veio do lote B02, nao revertido aqui): cors-origins.ts aceita tambem 'https://zappweb.app.br' nas origens exatas, alem da canonica do dia. Nenhum teste do dia afirma rejeicao a essa origem (grep por zappweb/juca1.vercel nos testes fundidos retorna vazio), entao nenhum caminho verde testado foi revertido.

## Prova
- vermelho antes (uniao sem cors-origins.ts; vale para o teste novo, que importa ../cors-origins.ts): `deno check --config scripts/ci/deno.json --frozen` nas 5 index.ts → `TS2307 [ERROR]: Cannot find module '.../supabase/functions/_shared/cors-origins.ts'` em todas (via validation.ts:29).
- verde depois (uniao completa): mesmo `deno check` nas 5 index.ts (auth-login, approve-password-reset, ai-transcribe-audio, connection-health-check, detect-new-device) → saida limpa, 0 erros.
- verde depois (uniao completa): `deno test` nos 7 arquivos de teste tocados → `ok | 132 passed | 0 failed`.
- verde do teste novo: `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/_shared/__tests__/cors-origins.test.ts` → `ok | 5 passed | 0 failed`.
- verde na arvore commitada (dia + estes 2 arquivos): `deno check` em auth-login, connection-health-check e detect-new-device → saida limpa.
- Sem merge, push ou deploy: tudo local, 2 commits na branch da tarefa.

## O que NAO fiz e por quê
- Nao reexecutei os caminhos verdes individuais de cada sub-lote (ja provados nos relatos dos pais t_10b9b03e, t_46887e39, t_cc9ece04, t_ed87a0ff); este cartao verifica a uniao.
- Nao rodei a suite Deno inteira nem zapp-verify completo (fora do criterio; --rapido nao cobre Deno).
- Mapa de bloqueio: nenhum item vermelho restante; nada a documentar como bloqueio.
