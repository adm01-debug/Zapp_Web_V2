# Automação Vercel

`ignore-build.sh` decide o que a Vercel monta: só a produção (main); preview de branch é pulado, e na produção mudança só de documentação ou do `graphify-out/` também é pulada.
`verify-release-targets.mjs` acompanha os três destinos possíveis do domínio principal:

- `v2`: `https://app.zappweb.app.br`, o endereço em uso do projeto `zapp-web-v2` (team
  `promo-brindes-2027`; o alias `zapp-web-v2.vercel.app` ficou no projeto antigo, pausado),
  cujo `buildId` deve ser o SHA atual da `main`;
- `v3`: `https://zappweb.app.br`, cujo `gitSha` deve coincidir com o `releaseId` da V3;
- `dominio`: `https://zappweb.app.br` servindo o build do **V2** (virada de produção), com o
  mesmo contrato de `buildId` do alvo `v2`.

O workflow `front-release-targets.yml` roda as trilhas em jobs separados após cada push na
`main`, de hora em hora e por dispatch. O job V2 espera até cinco minutos pela propagação da Vercel.
Projeto pausado na Vercel (503 com `x-vercel-error: DEPLOYMENT_PAUSED`) sai como `PAUSADO`, com
aviso e sem reprovar; qualquer outra falha continua reprovando.
O job V3 valida a identidade publicada sem compará-la com o SHA deste repositório V2.

A virada do domínio é ligada pela variable `ZAPP_PROD_TARGET=v2` (Settings → Variables):
nesse modo o job `v2-dominio` valida `dominio` contra o SHA da `main` e o job `v3-domain` fica
desligado, de modo que as duas trilhas nunca rodam juntas. Sem a variable, nada muda.

O endereço da V3 foi retirado do DNS em 16/12/2026, de propósito. Enquanto o nome não existir, o job
diz **RETIRADO** e passa. Na primeira vez que ele responder com uma release V3 íntegra, o job guarda
uma marca e volta a valer por inteiro: se depois disso sumir, é queda e reprova.

```sh
node scripts/vercel/verify-release-targets.mjs --target=v2 --expected-sha="$(git rev-parse HEAD)" --attempts=30 --interval-ms=10000
node scripts/vercel/verify-release-targets.mjs --target=v3 --attempts=3 --interval-ms=5000
node scripts/vercel/verify-release-targets.mjs --target=dominio --expected-sha="$(git rev-parse HEAD)" --attempts=30 --interval-ms=10000
```

Os testes ficam em `scripts/ci/verify-release-targets-*.unit.mjs` (`node --test`).

Nenhum secret é usado. As leituras são públicas e os resultados vão para o log e o Job Summary.
