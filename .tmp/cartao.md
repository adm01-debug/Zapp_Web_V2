Task t_ebcad0ef: fix(talkx): chama supabase.rpc pelo client (bind) — 16 pontos, 6 arquivos; Talk X não conta o público nem salva o rascunho
  status:    running
  assignee:  hugo
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_ebcad0ef
  max-retries: 2 (default)
  created:   2026-10-13 14:44 by workertestes
  started:   2026-10-14 12:27
  children:  t_bd50db06

Body:
PROBLEMA (medido, com prova): em 16 pontos de 6 arquivos o `supabase.rpc` é capturado como função solta e chamado depois — `const rpc = supabase.rpc as unknown as X; await rpc(...)` — o que quebra antes de qualquer HTTP, porque `rpc` é método de protótipo do supabase-js 2.117.2 (`return this.rest.rpc(...)`). Efeito no produto: TODA RPC do Talk X falha em runtime. No wizard de campanha isso zera o público (`countAudience` → `talkx_resolve_audience`) e impede salvar o rascunho (`save_talkx_campaign_draft`); a tela mostra no rodapé "Não salvo — tentar novamente" e `Cannot read properties of undefined (reading 'rest')`.

PROVA 1 (repro fora do browser, node 24 + supabase-js 2.117.2):
node -e "const {createClient}=require('@supabase/supabase-js'); const c=createClient('https://example.supabase.co','k'); (async()=>{try{await c.rpc.call(undefined,'x',{})}catch(e){console.log(e.constructor.name,'-',e.message)}})()"
→ `TypeError - Cannot read properties of undefined (reading 'rest')`

PROVA 2 (trace do Playwright no cartão t_bd50db06, spec do cartão pai t_1cd59d34 @ 2bce0b2a3, fixture 08 sem alteração): a rodada tem 0 requisições `rpc/talkx_resolve_audience` e 0 `rpc/save_talkx_campaign_draft`, e o erro `'rest'` aparece no trace.

PROVA 3 (mutação, revertida): com `supabase.rpc.bind(supabase)` só em `useTalkXSegments.ts` e `useTalkX.ts`, as mesmas 8 chamadas a `talkx_resolve_audience` passam a existir e o erro `'rest'` some do trace. Ou seja, o defeito é exatamente a chamada destacada, não a mock nem a fixture.

PONTOS A CORRIGIR (16, fora de __tests__):
- src/hooks/integrations/useTalkX.ts:293,318,336,354,379,405,434 (7)
- src/hooks/integrations/useTalkXSegments.ts:273,294,395 (3)
- src/hooks/analytics/useAIUsageDashboard.ts:192,215 (2, no formato `await (supabase.rpc as unknown as (...))`)
- src/hooks/integrations/useTalkXTemplateStats.ts:102,128 (2)
- src/hooks/integrations/useTalkXSuppression.ts:268 (1)
- src/hooks/dashboard/useTodayHourlyVolume.ts:73 (1)
Comando para listar: grep -rn "supabase\.rpc as unknown" src/ --include="*.ts" --include="*.tsx" | grep -v "__tests__"

CORREÇÃO MÍNIMA: chamar pelo client (`await supabase.rpc('nome', args)`) ou, mantendo a assinatura tipada, `const rpc = supabase.rpc.bind(supabase) as unknown as X`. Os 2 arquivos do Talk X (`useTalkXSegments.ts`, `useTalkX.ts`) bastam para destravar o fluxo 08→09 do wizard; os 6 fecham o alcance. Nenhuma regra de produto muda (mesmos argumentos, mesma RPC); é bug de chamada, não de negócio. Não mexa em e2e/**.

POR QUE OS TESTES UNITÁRIOS NÃO PEGAM: eles mockam `supabase` com `vi.fn`, onde a chamada destacada funciona. Melhor guarda (opcional, não obrigatória): um teste que use o client real (ou um duble com `rpc` no protótipo, sem `this`) chamando `countAudience` e provando que a RPC é chamada.

CRITÉRIO DE PRONTO:
1. Nenhum ponto destacado restante em src/ (o grep acima devolve 0 fora de __tests__).
2. Prova por mutação: reverter SÓ uma das chamadas para o padrão destacado faz o teste novo (ou o fluxo) falhar; com a correção, verde.
3. zapp-verify . --rapido verde.
4. Prova de produto (opcional, fora da minha área): com o spec de teclado do cartão t_1cd59d34 (branch v2/regua-axe-teclado-talkx-2610120800ebbf @ 2bce0b2a3, que já mocka `rpc/talkx_resolve_audience` devolvendo {eligible:184}), os testes de tela 09 e "Esc fecha" do fluxo 08→09 devem passar depois desta correção — é o cartão t_bd50db06, que está bloqueado em dependência deste.

Origem: cartão t_bd50db06 (Talk X fixture 08 com recipients), cuja causa real foi medida como sendo este defeito de produto, não a fixture.

Latest summary:
SSH do WSL caiu (backend de terminal degraded): 4 tentativas nesta rodada devolvem `SSH connection to joaquim_ataides@localhost timed out` em localhost:2222, inclusive o `hermes-tarefa-iniciar` do passo 2. Sem terminal não há workspace/workdir para editar, testar ou commitar. Nada foi tocado. Rodadas anteriores deste cartão também voltaram rate_limited (exit 75). Requeirar quando o SSH/serviço voltar.

Comments (3):
  [2026-10-14 12:31] hugo: Bloqueio de ambiente — não consigo abrir workspace (nenhuma linha de código foi tocada).

Passo 2 do FLUXO (`hermes-tarefa-iniciar Zapp_Web_V2 ...`), workdir=/home/joaquim_ataides/projetos/Zapp_Web_V2, rodado 2x:

```
$ hermes-tarefa-iniciar Zapp_Web_V2 talkx-rpc-bind-261014
CONGELADO: o modo V1 (push/PR/merge/migration/deploy por tarefa) está suspenso pela Arquitetura V2.
Não tente contornar. Estacione: deixe o trabalho no workspace, registre o estado com hermes-pedir-decisao e pare.
rc=75
```

Causa medida (guard `hermes-tarefa-iniciar` linhas 5–6 exige `MODO_V2` quando `CONGELADO` existe e `HERMES_AGENT=1`):

```
$ stat /home/joaquim_ataides/.local/libexec/hermes-guard/MODO_V2
stat: cannot statx '.../MODO_V2': No such file or directory
$ stat -c '%n mtime=%y' .../hermes-guard/
.../hermes-guard/ mtime=2026-10-14 10:45:15 -0300
```

Ou seja: `CONGELADO` presente, `MODO_V2` AUSENTE (diretório mudou hoje 10:45) → a guarda considera a fábrica congelada e recusa abrir o workspace. Sem workspace não há workdir válido para editar/testar/commitar, e a guarda também recusa trabalhar em workspace de outro chat (`HERMES-GUARD: o workspace ... pertence a OUTRO chat`). Não tentei criar `MODO_V2` nem contornar a guarda — não é meu papel.

Observação: cartões meus fechados às 11:21 de hoje (t_a47987fc) reportam "modo V2", então o `MODO_V2` existia até pouco antes; a ausência agora parece falha de ambiente, não decisão de produto.

Ação: registrei decisão com `hermes-pedir-decisao` e chamo `kanban_block(needs_input)`. Nada do cartão foi iniciado; o critério de pronto (16 pontos / 6 arquivos) segue intacto para quando o modo V2 for restaurado.
  [2026-10-15 14:15] default: UNBLOCK: guarda restaurada (MODO_V2 voltou): retomar a abertura/fechamento do cartao
  [2026-10-16 03:06] hugo: Bloqueio de ambiente (transiente) — SSH do WSL caiu; nenhuma linha de código tocada.

O backend de terminal desta sessão é SSH para `joaquim_ataides@localhost:2222`. 4 tentativas nesta rodada (incluindo o passo 2 do FLUXO, `hermes-tarefa-iniciar`):

```
$ uname -a && whoami && pwd      -> SSH connection to joaquim_ataides@localhost timed out
$ echo ok / echo alive           -> SSH connection to joaquim_ataides@localhost timed out
$ hermes-tarefa-iniciar Zapp_Web_V2 talkx-rpc-bind-261014 -> SSH ... timed out
```

Mensagem do backend: `Terminal backend degraded: SSH connection to joaquim_ataides@localhost timed out` / `Check that localhost is up and reachable on port 2222 and that sshd is running`.

Sem terminal não há workspace, workdir válido, edição, teste nem commit. Não contornei nada. As tentativas anteriores deste cartão (runs 18861/19233/19281) já tinham voltado `rate_limited (quota wall, exit 75)`, então a fábrica está instável agora. Retomo assim que o SSH voltar; o critério de pronto (16 pontos / 6 arquivos, zero fora de __tests__) segue intacto.

Events (73):
  [2026-10-16 07:40] reprioritized {'priority': 5}
  [2026-10-16 08:27] reprioritized {'priority': 9}
  [2026-10-16 08:37] [run 19592] claimed {'lock': 'Joaquim:38172', 'expires': 1792151542, 'run_id': 19592}
  [2026-10-16 08:37] [run 19592] spawned {'pid': 44464, 'started_at': '|179215064273'}
  [2026-10-16 08:37] [run 19592] heartbeat
  [2026-10-16 08:38] [run 19592] heartbeat
  [2026-10-16 08:39] [run 19592] heartbeat
  [2026-10-16 08:40] [run 19592] heartbeat
  [2026-10-16 08:42] [run 19592] heartbeat
  [2026-10-16 08:43] [run 19592] heartbeat
  [2026-10-16 08:44] [run 19592] heartbeat
  [2026-10-16 08:45] [run 19592] heartbeat
  [2026-10-16 08:46] [run 19592] heartbeat
  [2026-10-16 08:47] [run 19592] heartbeat
  [2026-10-16 08:48] [run 19592] heartbeat
  [2026-10-16 08:49] [run 19592] heartbeat
  [2026-10-16 08:50] [run 19592] heartbeat
  [2026-10-16 08:51] [run 19592] heartbeat
  [2026-10-16 08:52] [run 19592] heartbeat
  [2026-10-16 08:53] [run 19592] heartbeat

Runs (6):
  #16889 blocked      @hugo  243s  2026-10-14 12:27
        → Ambiente V2 congelado: `MODO_V2` ausente em ~/.local/libexec/hermes-guard (existe só `CONGELADO`, dir mudou hoje 10:45) → `hermes-tarefa-iniciar` devolve exit 7
  #18861 rate_limited @hugo  43s  2026-10-15 22:43
        ! pid 41092 exited rate-limited (quota wall) — requeued without counting a failure
  #19233 rate_limited @hugo  74s  2026-10-16 02:16
        ! pid 17632 exited rate-limited (quota wall) — requeued without counting a failure
  #19281 rate_limited @hugo  43s  2026-10-16 02:49
        ! pid 15600 exited rate-limited (quota wall) — requeued without counting a failure
  #19352 blocked      @hugo  115s  2026-10-16 03:04
        → SSH do WSL caiu (backend de terminal degraded): 4 tentativas nesta rodada devolvem `SSH connection to joaquim_ataides@localhost timed out` em localhost:2222, in
  #19592 running      @hugo  active  2026-10-16 08:37
