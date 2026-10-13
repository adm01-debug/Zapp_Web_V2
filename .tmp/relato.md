Especialista: worker (ci) (area-verificacao-ci)

FAIXA DO PAI: commits 0611bf5ea4, 9165c37704 e 8194eeaa8f vieram por cherry-pick da branch
v2/refazer-e2e-skins-espelho-ci-2610131513219a (cartões t_2fc9a065 / t_998ec4e3) — não são deste cartão;
aqui eles apenas retomam a entrega que ficou parada na fila do integrador.

## O que mudou e por quê
- playwright.config.ts: o projeto `chromium-skins` (projeto DESLOGADO — roda contra backend mockado)
  deixa de declarar `retries: 1`. A declaração era exatamente o defeito do PEDIDO ORIGINAL: ela
  quebrava o teste `E81: projeto deslogado nao declara retries nenhum`.
- e2e/skins-e2e.spec.ts: a spec da entrega (fidelidade das 19 skins + 14 checks da tela de temas),
  trazida como estava. Nenhuma asserção foi afrouxada; a guarda E81 continua igual.

## Prova (vermelho antes, verde depois)
- vermelho antes: `git show 9165c37704:playwright.config.ts > playwright.config.ts` (estado PRÉ-fix,
  com `retries: 1` no chromium-skins) e `node --test scripts/ci/playwright-config-e81.unit.mjs`:
      ✖ E81: projeto deslogado nao declara retries nenhum
      ✖ failing tests:
      ✖ E81: projeto deslogado nao declara retries nenhum
- verde depois: `node --test scripts/ci/playwright-config-e81.unit.mjs` (config do HEAD):
      ✔ E81: projeto deslogado nao declara retries nenhum
      ℹ tests 6   ℹ pass 6   ℹ fail 0
- o item do espelho que nomeou o cartão (E81) NÃO aparece mais na saída de
  `ci_espelho.sh` (o comando que a bissecção usou).

## Sobre o MOTIVO REGISTRADO (guarda: scripts/ci/implicit-any-ratchet.mjs)
Não é dívida de implicit-any deste cartão — é o supervisor de memória matando o tsc.
1. O ratchet roda `tsc -p tsconfig.app.json --noEmit --noImplicitAny`, e o `include` desse tsconfig é
   só `["src"]`. O diff deste cartão não toca em `src`:
       `git diff --stat 453e6b69f9 HEAD -- src`  →  vazio
   Logo o tsc vê entrada byte-idêntica à da base: o veredito do ratchet é o mesmo antes e depois do
   cartão. O diff total são só 2 arquivos (e2e/skins-e2e.spec.ts, playwright.config.ts), nenhum deles
   avaliado pelo ratchet.
2. A falha de hoje é operacional: `node scripts/ci/implicit-any-ratchet.mjs` →
   `ERRO ... tsc saiu com exit null (falha de CLI, nao lista de diagnosticos): (vazia)` — exit null =
   processo morto por sinal, e `node node_modules/typescript/bin/tsc -p tsconfig.app.json ...` morre com
   `Killed` (exit 137/SIGKILL). A máquina está sem memória:
       Mem: 47Gi total, 43Gi usados, 8.0Gi de swap em 8.0Gi (esgotado)
   Mesmo quadro derrubou o `zapp-verify . --rapido` deste cartão: o passo `tipos` ficou ~900s
   "esperando vaga no pool 'pesado' (3 em uso)" até ser morto — a máquina está saturada por outros
   agentes, não pelo diff.
3. As demais linhas de falha do espelho (verify-crm `FLAG_CHANGES.md`, Talk X timezone, suíte `--staged`)
   não leem nenhum arquivo deste cartão; rodadas isoladamente falham igual na ponta do dia.

## O que NÃO fiz e por quê
- Não toquei em `scripts/**`, `.github/**` nem no teste da guarda E81: o defeito era o config do
  projeto deslogado, não a asserção.
- Não criei exceção, faixa nem timeout novo em guarda nenhuma.
- Não alterei `src/`, migrations, Edge Functions nem dependências.
