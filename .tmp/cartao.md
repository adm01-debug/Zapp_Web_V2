Task t_6db17229: [retomar] fix(talkx): janela de teste respeita editor vazio (contentOverride presente) (TL-122)
  status:    running
  assignee:  iris
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_6db17229
  max-retries: 2 (default)
  created:   2026-10-13 01:08 by claude
  started:   2026-10-13 16:33

Body:
RETOMAR (entrega parada na fila do integrador, resgatada em 13/10). Esta entrega NÃO entrou e o trabalho não pode se perder.

SITUAÇÃO: estado 'conflito', conflita hoje com dia/2026-10-13.
MOTIVO REGISTRADO: marcado pelo Claude em 12/10: aprovado, mas CONFLITA com a ponta de dia/2026-10-12; segue para retomada por rebase

O QUE FAZER: CONFLITA com a ponta atual de dia/2026-10-13: traga a ponta atual para o workspace (merge/rebase), resolva os conflitos PRESERVANDO o que já entrou nela. Antes de mexer, confira no código ATUAL se o defeito do pedido ainda existe; se já foi corrigido, escreva isso em .tmp/relato.md com a prova e feche sem commit de código.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/tl-122-talkx-editor-vazio-2610101050afc4` (commit 30d9ef2e2) no repositório; no workspace novo traga os commits com `git cherry-pick` e ajuste só o necessário.

PEDIDO ORIGINAL:
· área components ·

REFAZER (rodada 1 de 2), reroteado do cartão t_2a33bf04 (TL-122). A entrega anterior foi RECUSADA; nada entrou na branch do dia. O `senior` não chegou a ver o código: o provedor de modelo dele devolveu HTTP 401 (quebra de infraestrutura, 2 execuções). O defeito abaixo foi reconferido no código hoje.

PROBLEMA
Em `src/components/talkx/TalkXTemplateTestDialog.tsx`:
    const hasOverride = typeof contentOverride === 'string' && contentOverride.length > 0;
O editor é o único chamador que passa `contentOverride` e passa SEMPRE — `TalkXTemplateEditor.tsx` renderiza `<TalkXTemplateTestDialog ... contentOverride={eContent} ...>`, inclusive quando o texto em edição está vazio. Como `hasOverride` exige comprimento > 0, com o editor vazio:
  - `content` cai em `template.content` (o conteúdo SALVO), então apertar Enviar manda o template salvo ao WhatsApp em vez de acusar `Template vazio` — a guarda `if (!content.trim())` de `handleTest` nunca dispara nesse caminho;
  - `showVariants` vira verdadeiro e a janela passa a oferecer variações, contra o contrato escrito no próprio arquivo ("no editor a escolha de variação não aparece").
O defeito é decidir o override pelo CONTEÚDO em vez da PRESENÇA da prop. O editor precisa ser tratado como override mesmo com texto vazio ou só com espaços.

O QUE CORRIGIR
1) Trocar a regra para "a prop foi fornecida": `const hasOverride = typeof contentOverride === 'string';` (o que decide é a prop existir, não o texto ter caracteres). Não mude o resto: `mediaUrl`/`mediaType` e `showVariants` continuam pendurados em `hasOverride`.
2) Teste que FALHA sem a correção, cobrindo os três caminhos: (a) `contentOverride=""` (e/ou `"   "`) → clicar em Enviar mostra `Template vazio` e o envio (RPC/`talkx-send`) NÃO é chamado, e a janela não oferece variações nem chama `fetchVariants`; (b) `contentOverride="texto na tela"` → o texto enviado é o da tela; (c) SEM a prop (o caminho do cartão/lista) → aí sim vale `template.content`.

TRABALHO ANTERIOR (aproveite, não recomece)
Branch `v2/tl-122-talkx-acoes-template-261009024285-2610090736a362`, commit `0bf6baa11`. No seu workspace: `git log --oneline <branch>`, `git cherry-pick 0bf6baa11`. Os pontos 1 a 6 da recusa anterior já estão resolvidos nesse commit — não os refaça; corrija só o defeito acima.

MOTIVO DA RECUSA (literal, do revisor)
"[2ª opinião GPT discordou] Os pontos anteriores parecem resolvidos pelo diff, mas há uma regressão nova no teste de template pelo editor: conteúdo em edição vazio deixa de ser testado como vazio e cai no conteúdo salvo do template."
"Defeito novo: 1. Em TalkXTemplateTestDialog, `hasOverride` só vale quando `contentOverride.length > 0`; como o editor sempre passa `contentOverride={eContent}`, limpar o conteúdo deveria testar vazio e mostrar `Template vazio`, mas hoje usa `template.content` salvo. Corrigir para tratar a prop fornecida como override mesmo quando vazia/whitespace e adicionar teste cobrindo esse caso."

ARQUIVOS QUE PODE TOCAR
- src/components/talkx/TalkXTemplateTestDialog.tsx
- src/components/talkx/__tests__/TalkXTemplateActions.test.tsx  (é o arquivo que já exercita este diálogo; o caso novo cabe nele)
Nenhum outro arquivo. Nada de migration, Edge Function ou e2e.

CRITÉRIO DE PRONTO (verificável, com saída real no relato)
1) `npx vitest run src/components/talkx/__tests__/TalkXTemplateActions.test.tsx` passa; cole a saída no relato.
2) Com a linha antiga (`contentOverride.length > 0`) o teste novo tem de FALHAR — prove que ele falha sem a correção (rode uma vez com a linha antiga e mostre).
3) `npm run typecheck` e as guardas de lint/ratchet do repositório passam.

O QUE NÃO MUDAR
- Não toque em `TalkXTemplateEditor.tsx` nem em `TalkXTemplates.tsx`: os pontos 1–6 já estão fechados. O editor já manda a prop; quem erra é o diálogo.
- Não afrouxe, remova ou pule asserção de teste existente, nem altere fixture para passar.
- Não mexa na régua/e2e nem em arquivo de banco.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu o defeito e mostrando o comando com o resultado.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo como resolveu o motivo acima. REGRAS: nenhuma informação sai do sistema; só cores/tokens existentes; sem DDL/Edge/dependência nova salvo se o pedido original exigia.

Events (423):
  [2026-10-13 22:51] [run 16302] heartbeat
  [2026-10-13 22:52] [run 16302] heartbeat
  [2026-10-13 22:53] [run 16302] heartbeat
  [2026-10-13 22:54] [run 16302] heartbeat
  [2026-10-13 22:55] [run 16302] heartbeat
  [2026-10-13 22:56] [run 16302] heartbeat
  [2026-10-13 22:57] [run 16302] heartbeat
  [2026-10-13 22:58] [run 16302] heartbeat
  [2026-10-13 22:59] [run 16302] heartbeat
  [2026-10-13 23:01] [run 16302] heartbeat
  [2026-10-13 23:02] [run 16302] heartbeat
  [2026-10-13 23:03] [run 16302] heartbeat
  [2026-10-13 23:04] [run 16302] heartbeat
  [2026-10-13 23:05] [run 16302] heartbeat
  [2026-10-13 23:06] [run 16302] heartbeat
  [2026-10-13 23:07] [run 16302] heartbeat
  [2026-10-13 23:08] [run 16302] heartbeat
  [2026-10-13 23:09] [run 16302] heartbeat
  [2026-10-13 23:10] [run 16302] heartbeat
  [2026-10-13 23:11] [run 16302] heartbeat

Runs (21):
  #12691 rate_limited @iris  33s  2026-10-13 16:33
        ! pid 31140 exited rate-limited (quota wall) — requeued without counting a failure
  #12832 rate_limited @iris  34s  2026-10-13 16:39
        ! pid 41060 exited rate-limited (quota wall) — requeued without counting a failure
  #12989 rate_limited @iris  34s  2026-10-13 16:45
        ! pid 42876 exited rate-limited (quota wall) — requeued without counting a failure
  #13153 rate_limited @iris  34s  2026-10-13 16:50
        ! pid 41644 exited rate-limited (quota wall) — requeued without counting a failure
  #13334 rate_limited @iris  36s  2026-10-13 16:56
        ! pid 44260 exited rate-limited (quota wall) — requeued without counting a failure
  #13501 rate_limited @iris  35s  2026-10-13 17:02
        ! pid 33804 exited rate-limited (quota wall) — requeued without counting a failure
  #13657 rate_limited @iris  34s  2026-10-13 17:07
        ! pid 44924 exited rate-limited (quota wall) — requeued without counting a failure
  #13829 rate_limited @iris  35s  2026-10-13 17:13
        ! pid 43860 exited rate-limited (quota wall) — requeued without counting a failure
  #14008 rate_limited @iris  23s  2026-10-13 17:19
        ! pid 36952 exited rate-limited (quota wall) — requeued without counting a failure
  #14165 rate_limited @iris  23s  2026-10-13 17:24
        ! pid 21684 exited rate-limited (quota wall) — requeued without counting a failure
  #14346 rate_limited @iris  80s  2026-10-13 17:30
        ! pid 15868 exited rate-limited (quota wall) — requeued without counting a failure
  #14542 rate_limited @iris  38s  2026-10-13 17:37
        ! pid 41120 exited rate-limited (quota wall) — requeued without counting a failure
  #14727 rate_limited @iris  23s  2026-10-13 17:44
        ! pid 34640 exited rate-limited (quota wall) — requeued without counting a failure
  #14892 rate_limited @iris  23s  2026-10-13 17:49
        ! pid 34728 exited rate-limited (quota wall) — requeued without counting a failure
  #15060 rate_limited @iris  38s  2026-10-13 17:54
        ! pid 20564 exited rate-limited (quota wall) — requeued without counting a failure
  #15249 rate_limited @iris  33s  2026-10-13 18:01
        ! pid 14528 exited rate-limited (quota wall) — requeued without counting a failure
  #15414 rate_limited @iris  34s  2026-10-13 18:07
        ! pid 40404 exited rate-limited (quota wall) — requeued without counting a failure
  #15586 rate_limited @iris  25s  2026-10-13 18:13
        ! pid 9824 exited rate-limited (quota wall) — requeued without counting a failure
  #15769 rate_limited @iris  24s  2026-10-13 18:18
        ! pid 8320 exited rate-limited (quota wall) — requeued without counting a failure
  #15945 rate_limited @iris  34s  2026-10-13 18:24
        ! pid 31144 exited rate-limited (quota wall) — requeued without counting a failure
  #16302 running      @iris  active  2026-10-13 22:38
