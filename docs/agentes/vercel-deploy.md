# Vercel e deploy — referência para agentes

Ler quando for confirmar um deploy, mexer em env vars do Vercel, domínio ou deploy de edge functions.

| O que | Valor |
|---|---|
| Projeto | `zapp-web-v2` — ID `prj_0YVZzeIOHS1uqWanwzDZ7lpzE1fb` (confirmado via `mcp__Vercel__get_project` em 13/12) |
| Team | `promo-brindes-2027` (`team_MhzzrRgj5WOTw9VgJ1lmV9HD`) — a transferência do projeto saiu de `tipromos-projects` em 13/12; o projeto antigo `prj_J4wb8egzz8iL1CJnSOXJDtqnbvRp` não é mais o alvo |
| Endereço da V2 | `https://app.zappweb.app.br` (é o alvo do `front-release-targets.yml`). O projeto novo também responde em `https://zapp-web-v2-rosy.vercel.app`. `https://zapp-web-v2.vercel.app` ficou no projeto antigo, pausado, e segue como `FALLBACK_ORIGIN`/origem permitida em `supabase/functions/_shared/cors-origins.ts` |
| Domínio principal | `https://zappweb.app.br` serve a **V3**, não este projeto — endereço retirado do DNS em 16/12/2026, de propósito; o monitor diz RETIRADO até ele voltar (`/version.json` lá expõe contrato V3 com `gitSha`/`releaseId`; o alias acima expõe o contrato V2 com `buildId` igual ao SHA da `main`). O workflow `front-release-targets.yml` monitora as duas trilhas separadamente. |
| Preview URL pattern | `https://zapp-web-v2-{hash}-promo-brindes-2027.vercel.app` (o antigo `https://zappwebv2-{hash}-juca1.vercel.app` continua permitido no CORS) |
| Região | `iad1` |
| Framework / build / output | Vite + React · `bun run build` · `dist/` · Node 24.x |
| Ignorar build | `sh scripts/vercel/ignore-build.sh` |
| Deploy de ramo | desligado em `vercel.json` (`git.deploymentEnabled`): só a `main` cria deploy |
| MCP Vercel | ferramentas `mcp__Vercel__*` — escrita = ação de produção |
| CLI Vercel | `vercel` (v59) autenticada como `tipromo`; use `--scope promo-brindes-2027`. `vercel whoami` confirma sem abrir login |
| Projeto legado | `zapp-web` (outro `prj_…`, listado no mesmo team) ainda existe; **não é o projeto atual** |

## Deploy, env vars e pendências

### Deploy e edge functions

- **Front (Vercel):** deploy automático na `main` — merge em `main` = deploy em produção.
- **Edge functions:** deploy automático quando o push na `main` altera código implantável em
  `supabase/functions/` ou `supabase/config.toml` (exceto `*.test.ts`, `.md` e `fixtures/`), pelo
  `deploy-functions.yml`. O environment `producao-edge-functions` restringe a branch e não exige revisor.
  `workflow_dispatch` é para rollback (`source_ref`), função única, dry-run e rotação de secrets.
  Confirme o run após o merge; não execute `supabase functions deploy` direto em produção.

Retificação de 2026-10-07 — Edge Functions: o registro histórico de deploy manual de edges foi
superado pela regra acima (deploy automático no push da `main`).

### Regras de env vars no Vercel

- **Nunca** colocar chaves de servidor (OPENAI, ANTHROPIC, GROQ, EVOLUTION) — não há serverless neste projeto.
- **Nunca** colocar `POSTGRES_*`, `SUPABASE_SERVICE_ROLE_KEY` ou `SUPABASE_JWT_SECRET` — são do back-end.
- `VITE_ZAPP_LOCAL_SUPABASE_*` são **apenas para dev local**, não devem existir no Vercel.
- Vars `VITE_*` vão para o bundle e são públicas — nunca segredo com prefixo `VITE_`.
- Baseline de vars esperadas: `scripts/ci/vercel-env-baseline.json`; snapshot "antes":
  `docs/audits/vercel-snapshot-2026-10-18-antes.json`.

### Conta bloqueada por fatura (estado de 2026-12-08)

`vercel deploy --prod` falha com `Your team has an overdue balance. Please add a valid payment method to reactivate your account.`
e o check `Vercel` das PRs reporta `Account is blocked.` Não é restrição de segurança nem problema de código: a team `tipromos-projects`
está com fatura em atraso. Enquanto isso durar, merge em `main` **não** gera deploy e o front fica preso no último build
(em 2026-12-08 estava em `0fa5432b86`, de 07/12). O `front-release-targets.yml` acusa exatamente essa defasagem — o
vermelho dele é sintoma, não regressão. Destrava em https://vercel.com/teams/tipromos-projects/settings/billing; depois do pagamento,
`vercel deploy --prod` a partir do clone no commit da `main` recoloca o front no ar.

### Pendências de Vercel (dependem de ação no dashboard)

1. Redirect: apex canônico, `www` → apex.
2. Remover 17 vars de integração morta + 5 chaves de servidor + `VITE_*` não lidas.
3. Pausar e apagar o projeto legado `zapp-web`.
4. Trocar `FALLBACK_ORIGIN` para o domínio próprio 7 dias depois do DNS estabilizar.

### Diagnóstico de `DEPLOYMENT_PAUSED` (14/12/2026)

Sintoma: `https://zapp-web-v2.vercel.app/` e `/version.json` respondem **HTTP 503**, e o workflow
`front-release-targets.yml` reprova em toda `main` com `version.json HTTP 503`.

Causa medida, não deduzida — o cabeçalho da resposta diz qual é o motivo:

```
$ curl -sD - -o /dev/null https://zapp-web-v2.vercel.app/version.json
HTTP/2 503
server: Vercel
x-vercel-error: DEPLOYMENT_PAUSED
```

Corpo: `The deployment is currently unavailable` / `DEPLOYMENT_PAUSED`.

`DEPLOYMENT_PAUSED` é pausa do **time** na Vercel (`tipromos-projects`, plano Hobby), não erro de
código e não erro do build. Por isso:

- nenhuma PR consegue deixar o check `Vercel` verde — não existe correção de código para isso;
- a `main` serve código velho por mais que mergeie;
- `front-release-targets` fica vermelho em todo push, o que dispara o `notifica-falha-main`.

**O que destrava:** ação na conta Vercel (retomar o deploy pausado / ajustar o limite do plano), feita
pelo dono. Não há token Vercel nas credenciais do projeto, então não dá para resolver por API daqui.
Enquanto isso, todo PR sai com `Vercel` vermelho herdado: ele não é requisito de merge e não deve ser
tratado como regressão da PR.

### Estado de 2026-12-20 — dois projetos, e o motivo do vermelho mudou

Medido nos checks da `main` e das PRs, não deduzido. O diagnóstico de 08/12 ("fatura em atraso") e o
de 14/12 (`DEPLOYMENT_PAUSED`) continuam valendo como histórico, mas **hoje a mensagem é outra** e a
ação que destrava é outra. Há dois projetos Vercel ligados a este repo, cada um com seu check:

| Check na PR | Projeto · team | Estado em 20/12 | Mensagem |
|---|---|---|---|
| `Vercel – zapp_web_v2` (underscore) | `zapp_web_v2` · `tipromos-projects` (Hobby) | FAILURE | `Deployment rate limited — retry in 24 hours`, com link `vercel.com/tipromos-projects?upgradeToPro=build-rate-limit` |
| `Vercel – zapp-web-v2` (hífen) | `zapp-web-v2` · `promo-brindes-2027` | SUCCESS | `Deployment has completed` |

Ou seja: **o build do projeto no team `promo-brindes-2027` conclui**, o que sugere que a transferência
pendente citada na linha do Team avançou. Mas o alias de produção **continua fora do ar**: o job
`V2 · alias Vercel` (`scripts/vercel/verify-release-targets.mjs --target=v2`, 30 tentativas a cada
10 s, ~5 min) reprovou com

```
- URL: https://zapp-web-v2.vercel.app
- Resultado: FALHOU — version.json HTTP 503
```

no merge `c38c1449` (run 50648091503). Logo, merge em `main` **não** está colocando front no ar, e
nenhuma tela mergeada desde então está visível para o usuário final.

O que isso muda para um agente:

- O vermelho de `Vercel – zapp_web_v2` segue **herdado e não bloqueante** — não é requisito de merge,
  não é regressão da PR e não existe correção de código para ele.
- O que destrava mudou de lugar: não é mais só pagar a fatura. É o **limite de builds diários do plano
  Hobby** no team `tipromos-projects` — esperar 24 h ou subir o plano — somado a retomar o deploy do
  alias. Ação do dono no dashboard; não há token Vercel nas credenciais do projeto.
- **Não prometa "deploy confirmado" enquanto `version.json` responder 503.** A verificação honesta é o
  job `V2 · alias Vercel` do `front-release-targets.yml`, que mede o alias de fora; em sessão de nuvem
  a rede costuma recusar `zapp-web-v2.vercel.app`, então leia o job em vez de tentar `curl`.
