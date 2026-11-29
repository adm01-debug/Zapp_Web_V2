Especialista: senior (area-auth-seguranca)
## O que mudou e por quê

- `src/pages/SSOCallback.tsx`: o retorno do login social (Google/`signInWithOAuth` e link por e-mail/OTP) criava sessão e entrava no app sem passar pelo porteiro pós-login (ADR-007). Agora, assim que a sessão chega (`getSession` ou `SIGNED_IN`), a tela consulta a Edge `post-login-gate` (`supabase.functions.invoke('post-login-gate', { method: 'POST' })`) e só então decide:
  - `{ allowed: true }` → anuncia o sucesso e navega para o destino (comportamento de antes, preservado);
  - qualquer outra coisa (403 do porteiro, 503 indecidível, erro de rede, promessa rejeitada ou corpo sem `allowed: true`) → **falha fechada**: mensagem genérica `ACESSO_NEGADO` (já existente, em pt-BR, sem citar rede/país/conta inativa), `toast.error('Erro no login SSO')`, `supabase.auth.signOut()` para encerrar a sessão local e `navigate('/auth', { replace: true })`.
  - Nada é anunciado nem navegado antes da liberação do porteiro; a consulta roda uma única vez por montagem (`porteiroConsultadoRef`, mesmo quando `getSession` e `SIGNED_IN` chegam juntos) e o `SIGNED_OUT` que a própria negação dispara não reclassifica a tela (`porteiroNegouRef`).
  - O ref `loginConcluidoRef`, que fazia o mesmo papel de guarda de execução única, saiu: com o porteiro a guarda passou a ser a consulta única, e deixá-lo seria guarda morta (escrito e nunca lido).
- `src/pages/__tests__/SSOCallback.porteiro-pos-login.test.tsx` (novo): prova do fluxo do porteiro na tela real — liberado entra; 403 recusa; indisponível (promessa rejeitada) recusa; uma única consulta; nenhuma mensagem vaza o motivo; volta para `/auth`.
- `src/pages/__tests__/SSOCallback.erro-sanitizado.test.tsx`: o componente passou a depender de `supabase.functions` e de `auth.signOut`; o mock do teste existente foi completado (`functions.invoke`, `auth.signOut`) com o porteiro liberando por padrão, e a espera da cadeia `getSession → porteiro → setStatus` virou o helper `assentarFluxo()`. Nenhuma asserção foi afrouxada ou removida.
- `ESTADO.md` (correção do refazer, único arquivo do meu delta): a pilha deste cartão traz a Edge `post-login-gate` (faixa do pai, t_5f904bf8) e o documento não tinha linha para ela, o que quebrava o nó ESPELHO DO CI. Linha nova em grupo A com a âncora no chamador real (`src/pages/SSOCallback.tsx:57`); totais A e geral atualizados junto. Sem essa linha na mesma entrega, o guarda `docs-estado-registry-convention` recusa; a linha pertence a esta entrega porque o chamador (`invoke` no SSOCallback) nasceu nela.

FAIXA DO PAI: commits a1ffcde343 e d8c6ae5fd3, trazidos por cherry-pick do que já estava feito — não são deste cartão. Arquivos que eles trazem (por isso aparecem no diff da branch): `docs/adr/ADR-007-porteiro-pos-login.md`, `supabase/functions/post-login-gate/index.ts` e `supabase/functions/post-login-gate/index.test.ts` (cartão t_5f904bf8, ADR-007 + Edge do porteiro + testes dela) e o ajuste de pt-BR/acessibilidade de `src/pages/SSOCallback.tsx` (cartão t_f7e0f50f).

## Prova

- vermelho antes: réplica das 6 asserções do guarda sobre a árvore sem a correção → `ESTADO.md nao tem linha para a edge post-login-gate` + `cabecalho 81 edges != reais 82` (o mesmo motivo do limpador).
- verde depois: `node --test scripts/ci/docs-estado-registry-convention.unit.mjs` → `pass 11`, `fail 0`, com `ESTADO.md lista exatamente as edges que existem no repositório` ✔ (o item que o limpador apontou) e os outros 5 itens do ESTADO.md ✔.
- tela intacta: `bun run vitest run src/pages/__tests__/SSOCallback.porteiro-pos-login.test.tsx src/pages/__tests__/SSOCallback.erro-sanitizado.test.tsx` → `Test Files 2 passed (2); Tests 17 passed (17)`.
- verificação do cartão: `zapp-verify full .` → `VERIFY: VERDE SEM BANCO (1208s)` com `EXIT=0` (este cartão não toca banco; o aviso `banco_local NÃO VERIFICADO` é o esperado sem nome de conjunto).
- comando e resultado completos no bloco FATOS MEDIDOS do fechar.

## Pontos do revisor (refazer 1)

- Ponto 1 (espelho do CI: `ESTADO.md` sem linha para `post-login-gate`, correção indicada em t_81d411b1): adicionei a linha `| post-login-gate | A | src/pages/SSOCallback.tsx:57 |` no `ESTADO.md` e atualizei cabeçalho e totais; prova no item "verde depois" acima (o teste oficial que falhava agora passa 11/11). Não recomecei a entrega: parti do commit recusado e o meu delta tem um arquivo só (lista abaixo). Não afrouxei nenhuma asserção do guarda — a correção foi somar a linha que faltava, como o próprio `ESTADO.md` manda ("Mudou o código? O vermelho obriga a atualizar o documento na mesma entrega").
- Arquivos do meu delta (entrega anterior `1a19ab1f3a` → minha `a8e0190c79`, `git diff --name-only`, colado): `ESTADO.md`.

## O que NÃO fiz e por quê

- Não toquei na Edge `post-login-gate` nem no ADR-007: vieram prontos do cartão pai (t_5f904bf8) e a decisão (política de rede, conta ativa, 403/503) é do servidor.
- Não registrei a edge em `docs/architecture/edge-functions.md`: o *o quê* da edge é faixa do pai (ADR-007); o guarda do espelho só exige o `ESTADO.md` (quem chama), que corrigi.
- O retorno do link por e-mail que cai em `/` (fora do `SSOCallback`) e o caminho de senha (`auth-login`) não estão neste cartão; o de senha já passa pelo porteiro no servidor. Registro aqui como achado fora do escopo: nenhuma tela chamava `post-login-gate` antes deste diff.
- Nota de atribuição: executor deste refazer é o piloto semisenior (cartão t_eee16c4f, retomada de t_81d411b1); a primeira linha segue o formato exigido pelo cartão.
