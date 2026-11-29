EXATAMENTE  Especialista: senior
Task t_40530828: [refazer 2] Talk X TL-122: testar pelo editor deve respeitar conteúdo vazio (TalkXTemplateTestDialog)
  status:    running
  assignee:  senior
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_40530828
  max-retries: 2 (default)
  created:   2026-10-12 09:11 by user
  started:   2026-10-13 20:20

Body:
REFAZER (rodada 2 de 2). A entrega anterior deste trabalho foi RECUSADA e nada entrou.

MOTIVO DA RECUSA: marcado pelo Claude em 12/10: aprovado, mas CONFLITA com a ponta de dia/2026-10-12; segue para retomada por rebase

O QUE CORRIGIR: Traga dia/2026-10-10 atual para o workspace (merge/rebase), resolva o conflito preservando o que já entrou nela, rode o teste do cartão e `zapp-verify full .` e feche de novo.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/tl-122-talkx-editor-vazio-2610101050afc4` (commit 30d9ef2e2) no repositório; no workspace novo, traga os commits com `git cherry-pick` e corrija só o que foi apontado.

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

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu cada ponto da recusa.

Comments (2):
  [2026-10-12 09:14] default: [jev-entrada] pré-filtro de ação externa: \bmerge\b → RETIDO (pede ação fora do repositório local)
  [2026-10-12 09:20] default: [revisor-entrada] [jev-entrada] claude liberou → senior: Correção de uma linha em TalkXTemplateTestDialog.tsx mais teste no repositório local, com rebase da branch do dia; não toca ferramental da fábrica, segredos reais nem nada fora da máquina.

Events (18):
  [2026-10-12 09:11] created {'assignee': None, 'status': 'ready', 'parents': [], 'creator_task_id': None, 'tenant': None, 'workspace_kind': 'scratch', 'workspace_path': None, 'branch_name': None, 'project_id': None, 'skills': None, 'goal_mode': None, 'model_override': None, 'provider_override': None}
  [2026-10-12 09:14] commented {'author': 'default', 'len': 98}
  [2026-10-12 09:20] commented {'author': 'default', 'len': 245}
  [2026-10-12 09:20] assigned {'assignee': 'senior', 'from': None}
  [2026-10-12 09:22] reprioritized {'priority': 1}
  [2026-10-13 19:39] reprioritized {'priority': 9}
  [2026-10-13 19:40] reprioritized {'priority': 1}
  [2026-10-13 20:20] reprioritized {'priority': 9}
  [2026-10-13 20:20] [run 16171] claimed {'lock': 'Joaquim:41912', 'expires': 1791934519, 'run_id': 16171}
  [2026-10-13 20:20] [run 16171] spawned {'pid': 34760, 'started_at': '|179193361922'}
  [2026-10-13 20:20] [run 16171] heartbeat
  [2026-10-13 20:21] [run 16171] heartbeat
  [2026-10-13 20:22] [run 16171] heartbeat
  [2026-10-13 20:23] [run 16171] heartbeat
  [2026-10-13 20:24] [run 16171] heartbeat
  [2026-10-13 20:25] [run 16171] heartbeat
  [2026-10-13 20:26] [run 16171] heartbeat
  [2026-10-13 20:27] [run 16171] heartbeat

Runs (1):
  #16171 running      @senior  active  2026-10-13 20:20
