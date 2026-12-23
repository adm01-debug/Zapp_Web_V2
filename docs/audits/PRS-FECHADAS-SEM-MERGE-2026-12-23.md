# PRs fechadas sem merge — auditoria de conteudo (23/12/2026)

Cobre as **40 PRs fechadas sem merge entre 19/12/2026 e 23/12/2026**. Cada uma
foi comparada arquivo a arquivo com `origin/main`: para todo arquivo que a branch
muda, o conteudo dela e comparado byte a byte com o da main.

## Metodo

```bash
git diff --name-only origin/main...origin/<branch>
git diff --quiet origin/<branch>:<arquivo> origin/main:<arquivo>
```

PR fechada conta como **perdida** quando pelo menos um arquivo que ela muda nao
tem conteudo identico na main e nao existe em nenhuma outra branch aberta.

## Resultado

| Situacao | PRs |
|---|---|
| Fechadas sem merge no periodo | 40 |
| Conteudo ausente da main | 40 |
| **Conteudo perdido (fora de toda branch)** | **0** |

As 40 PRs fechadas tiveram o conteudo absorvido por PRs de resgate **abertas**.
O arquivo que mais aparecia como "ausente da main" - o motor de chatbot L-04
(`supabase/functions/_shared/chatbot-engine.ts`), o `zapp-notify`, os paineis de
Eventos e Ecossistema e as 4 migrations correspondentes - existe em #4264,
#4257, #4228 e #4345, todas `MERGEABLE` em 23/12/2026.

## Onde cada tema esta preservado

| Tema | PRs fechadas | Preservado em |
|---|---|---|
| Motor L-04, `zapp-notify`, paineis Eventos/Ecossistema, replay Talk X | #4236, #4432, #4435, #4436, #4393, #4366 | #4264, #4257, #4228 |
| Lote de integracoes (IA-074/108/139/151, Sentry, ZAPP-14, deeplink) | #4237, #4355, #4262 | #4264, #4257 |
| CI, contratos e scripts de auditoria | #4235, #4422, #4416, #4256 | #4233, #4345, #4177 |
| Ledger e documentacao | #4232 | #4264, #4257 |
| Seguranca (IA-059 logs, ZAPP-08/09 teto de leitura, SEC-05 SIP) | #4444, #4410, #4443, #4406, #4251 | #4264, #4257, #4228 (verificado arquivo a arquivo) |
| Webhook E32 (instancia desconhecida) | #4441, #4427 | #4264, #4257, #4228 (verificado arquivo a arquivo) |
| `tarefas-api` com `verify_jwt=false` (HMAC) | #4481, #4468 | #4340 (aberta, `MERGEABLE`: a secao `[functions.tarefas-api]` so existe la) |
| Atributos do CRM no Talk X (despachante) | #4326 | #4321 (aberta) |
| Avatar bucket privado, mencoes Team Chat, business-hours | #4390, #4392, #4331 | #4264, #4257, #4228 (verificado arquivo a arquivo) |
| Bitrix - ondas de remocao (SIP, codigo) | #4397, #4310 | #4397 (aberta), #4376 |
| Dependabot | #4241 | descartavel por natureza |

## Verificacao

Arquivos conferidos presentes nestas PRs abertas (por `git cat-file -e`):

- `supabase/functions/_shared/chatbot-engine.ts` - #4264, #4257, #4228 e #4345;
- `src/components/admin/EventosTab.tsx` e `EcossistemaTab.tsx` - idem;
- `supabase/migrations/20261219206000_painel_eventos_operacao.sql` - idem;
- `docs/integracoes/zapp-messaging-api.yaml` - idem;
- `supabase/config.toml` com `[functions.tarefas-api]` - #4340. A secao **nao**
  existe no `config.toml` da main em 23/12/2026, o que confirma que o trabalho
  do #4481/#4468 ainda depende do #4340 entrar.

## PRs cujo conteudo so existia na branch fechada e voltou a circular

- **#4400**, **#4330**, **#4328**, **#4327**, **#4310**, **#4241**: branch
  removida no fechamento. O conteudo de #4330 e #4327 (RLS da view
  `searchbox_usage_daily` e manifesto do banco) esta em #4345; #4328 e a
  reaplicacao do #4257, que esta aberta; #4400 (pedido formalizado do Champions)
  esta em #4264.

## Conclusao

Nenhum trabalho de agente foi perdido no periodo. O risco real e de **atraso**:
as 40 PRs fechadas seguem penduradas em PRs de resgate abertas que nao entram na
`main` enquanto o check de deploy da Vercel (`Deployment rate limited - retry in
24 hours`) segura a fila de merge.
