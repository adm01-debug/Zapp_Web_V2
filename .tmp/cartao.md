Task t_a0bdb05c: [refazer 1] TL-122 Talk X: corrigir regressões das ações de template
  status:    running
  assignee:  complexo
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_a0bdb05c
  max-retries: 2 (default)
  created:   2026-10-09 07:35 by coordenador
  started:   2026-10-09 07:36
  parents:   t_1ecd0266
  children:  t_3f0ed6ce

Body:
· área components ·

PROBLEMA
A entrega anterior de TL-122 foi recusada por regressões objetivas na unificação das ações de template do Talk X. O revisor apontou cinco pontos: depois de Aprovar/Devolver/Enviar para revisão no editor, o `expectedUpdatedAt` fica velho e o próximo salvar entra em conflito; o teste de template perdeu `customVariables`; o clique no controle de status vaza para seleção do card/linha; Duplicar no cabeçalho do editor fecha o editor em vez de abrir a cópia; e a regra/texto de "Enviar para revisão" não bate com autor versus qualquer usuário sem papel. Nota de roteamento do revisor/Claude no cartão pai: os cinco pontos são correções de front-end local, mas exigem cuidado com concorrência da RPC e permissão de status; por isso este refazer vai para `complexo`.

MOTIVO DA RECUSA, LITERAL
"A estrutura está no escopo que o cartão pede: hook, menu, janela de teste, controle de status e uso no cartão, na lista, na biblioteca e no editor. O tamanho do diff e o padrão isAdmin se justificam pelo próprio cartão, e não há afrouxamento de segurança nem teste enfraquecido. Mas o diff mostra regressões no editor e no cartão que nenhum teste cobre: concorrência quebrada depois de aprovar, variáveis personalizadas perdidas no teste e clique que vaza para o cartão."

TRABALHO ANTERIOR
Branch anterior: `v2/tl-122-talkx-acoes-template-2610090242853a`.
Commit anterior citado: `84873e2dc`.
No workspace novo, traga esse commit com `git cherry-pick` e corrija só os pontos abaixo. Não recomece do zero.

O QUE CORRIGIR
1. Editor: `TalkXTemplateStatusControl` chama `setStatus` com `template.updated_at`, e a RPC `update_talkx_template_with_snapshot` avança o `updated_at`. O `onChanged` atualiza apenas `eStatus`; o `expectedUpdatedAt` do editor continua velho. Faça `setStatus` devolver a linha nova ou o `updated_at` novo e atualize `expectedUpdatedAt` no editor.
2. `TalkXTemplateTestDialog`: `handleTest` chama `testTemplate` sem `customVariables`. Passe as variáveis vindas do editor ou de `template.custom_variables`.
3. `TemplateCard`/`TemplateListRow`: o `TalkXTemplateStatusControl` fica dentro do container clicável sem `stopPropagation`. Clicar em Aprovar/Devolver/Enviar para revisão não pode alternar seleção do card/linha.
4. Cabeçalho do editor: `Duplicar` não pode apenas chamar `onClose()`. Ao duplicar, deve abrir a cópia criada, usando callback do fluxo de `TalkXTemplates`/`openEdit` ou equivalente já existente no escopo.
5. `TalkXTemplateStatusControl`: alinhe regra e relato. Preferência: restringir "Enviar para revisão" ao autor (`template.created_by === profile.id`) quando o comentário/relato disser "autor". Se a regra correta for qualquer usuário sem papel, corrija comentário e relato explicitamente.

ARQUIVOS QUE PODE TOCAR
- src/components/talkx/TalkXMessageEditor.tsx
- src/components/talkx/TalkXTemplateEditor.tsx
- arquivos já criados no trabalho anterior para esta feature, se o cherry-pick os trouxer: hook/menu/janela/controle de status de template do Talk X.
- testes diretamente ligados aos arquivos acima.
Fora desta lista: não tocar. Achado em outro arquivo vira comentário neste cartão.

CRITÉRIO DE PRONTO
1. O teste prova que aprovar no editor e depois salvar o template não gera conflito por `expectedUpdatedAt` velho; o teste fica vermelho sem a correção e verde com ela.
2. O teste prova que `TalkXTemplateTestDialog` repassa `customVariables` ao testar template; vermelho sem a correção e verde com ela.
3. O teste prova que clique no controle de status dentro do card/linha não dispara seleção do container.
4. O teste prova que Duplicar no cabeçalho do editor abre a cópia criada, não só fecha o editor.
5. A regra de "Enviar para revisão" fica coerente com autor/comentário/relato, com teste ou asserção cobrindo o caminho escolhido.
6. Liste no relato todos os caminhos do mesmo defeito encontrados com busca limitada ao workspace/repo do cartão, e explique por que cada arquivo tocado era necessário.
7. `git diff --stat` deve caber no título: só ação de template Talk X, sem mudança fora do escopo.
8. `zapp-verify . --rapido` verde.

O QUE NÃO MUDAR
Não afrouxar testes existentes, não remover cobertura, não alterar DDL, Edge Function, migration, dependência, guarda, política de modelo ou regra fora de Talk X templates. Não adicionar exportação/download/importação/edição em massa. Não usar cores novas nem efeitos fora de `motion-safe` quando houver visual.

RELATO
Comece o relato com: `Especialista: complexo — refazer TL-122`.
Diga como resolveu cada um dos cinco pontos da recusa e cole os comandos reais de verificação executados.

Comments (1):
  [2026-10-09 07:53] complexo: Achados desta rodada (fora do escopo do título — não corrigidos):

1. `src/components/talkx/TalkXTemplates.tsx:90-99` — `save` (e os estados `eName/eDesc/eCat/eContent/eMediaUrl/eMediaType/eHasMedia/eStatus/eTags/eSaving`) do editor INLINE antigo são código morto: `save` não é referenciado em nenhum ponto do arquivo, porque o modo edição devolve `<TalkXTemplateEditor/>`. Dentro dele há `updateTemplate.mutateAsync({ expectedUpdatedAt: editing.updated_at })` — o MESMO defeito do ponto 1 do refazer. Não removi nem corrigi (não é do título deste cartão); se for ressuscitado, precisa do mesmo tratamento.

2. `src/hooks/integrations/__tests__/useTalkXTemplates.test.ts` chegou VERMELHO com o commit recusado (`84873e2dc`): a mudança de `duplicateTemplate` para `.select().single()` (necessária para o "Duplicar" abrir a cópia) deixou o mock em `{ data: null }`, e o caso "duplica como rascunho com o sufixo (copia)" estourava `Cópia não confirmada pelo banco`. Ajustei o mock ao contrato novo e o teste passou a asserir também que a mutação devolve a linha criada. Nenhuma asserção anterior foi removida.

3. Concorrência/permissão do status: a RPC `update_talkx_template_with_snapshot` autoriza dono da linha OU admin/supervisor (senão `talkx_template_not_authorized`), e não restringe a transição por status. Foi o que embasou restringir "Enviar para revisão" ao autor no front (ponto 5). Sem mudança de banco.

Events (24):
  [2026-10-09 07:36] [run 4030] spawned {'pid': 27356, 'started_at': '|179154216093'}
  [2026-10-09 07:36] [run 4030] heartbeat
  [2026-10-09 07:37] [run 4030] heartbeat
  [2026-10-09 07:38] [run 4030] heartbeat
  [2026-10-09 07:39] [run 4030] heartbeat
  [2026-10-09 07:40] [run 4030] heartbeat
  [2026-10-09 07:41] [run 4030] heartbeat
  [2026-10-09 07:42] [run 4030] heartbeat
  [2026-10-09 07:43] [run 4030] heartbeat
  [2026-10-09 07:44] [run 4030] heartbeat
  [2026-10-09 07:45] [run 4030] heartbeat
  [2026-10-09 07:46] [run 4030] heartbeat
  [2026-10-09 07:47] [run 4030] heartbeat
  [2026-10-09 07:48] [run 4030] heartbeat
  [2026-10-09 07:49] [run 4030] heartbeat
  [2026-10-09 07:50] [run 4030] heartbeat
  [2026-10-09 07:51] [run 4030] heartbeat
  [2026-10-09 07:52] [run 4030] heartbeat
  [2026-10-09 07:53] commented {'author': 'complexo', 'len': 1414}
  [2026-10-09 07:53] [run 4030] heartbeat {'note': 'Correções aplicadas e commit 130f159a1; rodando hermes-tarefa-fechar (verificação da entrega).'}

Runs (1):
  #4030 running      @complexo  active  2026-10-09 07:36
