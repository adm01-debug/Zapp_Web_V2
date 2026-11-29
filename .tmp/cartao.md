Task t_53ba2007: Verificar diff, zapp-verify e fechar a tarefa com relato
  status:    running
  assignee:  complexo
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_bcbf1afb
  max-retries: 2 (default)
  created:   2026-10-15 07:21 by auto-decomposer
  started:   2026-10-16 14:06
  parents:   t_239021b8, t_e81f6763
  children:  t_bcbf1afb

Body:
GOAL: gate final da etapa 169 antes do fechamento — verificar que cada ponto da recusa anterior foi resolvido.

CHECAGENS (com evidência literal no relato):
1. Escopo de arquivos: `git show HEAD --stat` (ou diff contra a base) deve listar SOMENTE src/components/tasks/shared/NewTaskDialog.tsx, src/components/tasks/shared/new-task/TaskPreview.tsx, src/components/tasks/shared/new-task/NewTaskFooter.tsx e o teste em src/components/tasks/__tests__/NewTaskDialog. Qualquer arquivo fora disso (em especial src/components/ui/*) é bloqueio.
2. Tamanho do diff próprio: `git show HEAD | wc -c` — mirar ~25 mil caracteres; cite o número medido e compare com os 99214 da entrega recusada.
3. Teste do defeito: confirme que o teste responsivo fica vermelho sem a correção e verde com ela; registre a largura usada (360/768/1280) e a mensagem de falha.
4. `zapp-verify . --rapido` verde.
5. Responsividade: prévia em acordeão < 900 px e lateral >= 900 px; rodapé fixo em 360 px; sem overflow horizontal em 360/768/1280 px.
6. Sem dependências novas, migrations ou Edge Functions; nenhuma informação sai do sistema; cor da prioridade (cartão B) e "Mais opções" do QuickAdd (cartão C) intactos.

FECHAMENTO: escreva .tmp/relato.md explicando como cada ponto da recusa foi resolvido (diff menor com o número medido, arquivos restritos, teste vermelho->verde, zapp-verify verde) e execute `hermes-tarefa-fechar "feat(tarefas): modal Nova tarefa responsivo — prévia em acordeão e rodapé fixo (etapa 169)" .tmp/relato.md`.

ACEITE: todas as checagens com evidência citada; zapp-verify verde; tarefa fechada com o relato.

Comments (1):
  [2026-10-15 07:22] default: [jev-entrada] COMANDO FIXO (antes: grave o corpo deste cartão em .tmp/cartao.md dentro do WORKSPACE do hermes-tarefa-iniciar):
claude -p "Execute a tarefa do cartao t_53ba2007 descrita em .tmp/cartao.md, trabalhando so neste workspace. Antes de editar, abra a skill de area do cartao (area-* nas suas skills). Corrija TODOS os caminhos do defeito (concorrencia, lista vazia, proxima pagina, erro da segunda escrita). Escreva teste que FALHA sem a correcao e chama o codigo real (SQL roda no banco local, nunca mock). Mexa so nos arquivos do cartao e confira git diff --stat contra o titulo. Antes de terminar, abra autorrevisao-antes-de-fechar. Rode zapp-verify . --rapido. Nao faca push, merge, deploy nem acesse producao." --strict-mcp-config --permission-mode acceptEdits --allowedTools "Read,Edit,Write,Glob,Grep,Bash(bun install:*),Bash(bun run:*),Bash(npx vitest:*),Bash(npx tsc:*),Bash(npx eslint:*),Bash(deno test:*),Bash(git status:*),Bash(git diff:*),Bash(git log:*),Bash(git add:*),Bash(git commit:*),Bash(zapp-verify:*),Bash(hermes-db-migrar:*)"

Events (15):
  [2026-10-15 07:21] created {'by': 'auto-decomposer', 'from_decompose_of': 't_bcbf1afb'}
  [2026-10-15 07:21] linked {'parent': 't_239021b8', 'child': 't_53ba2007'}
  [2026-10-15 07:21] linked {'parent': 't_e81f6763', 'child': 't_53ba2007'}
  [2026-10-15 07:22] commented {'author': 'default', 'len': 1057}
  [2026-10-16 14:06] promoted
  [2026-10-16 14:06] [run 19759] claimed {'lock': 'Joaquim:25096', 'expires': 1792171295, 'run_id': 19759}
  [2026-10-16 14:06] [run 19759] spawned {'pid': 49104, 'started_at': '|179217039547'}
  [2026-10-16 14:06] [run 19759] heartbeat
  [2026-10-16 14:07] [run 19759] heartbeat
  [2026-10-16 14:08] [run 19759] heartbeat
  [2026-10-16 14:09] [run 19759] heartbeat {'note': 'Gate etapa 169: commit combinado 2b674f24 (5 arquivos), vermelho 6 failed + verde 18/18 confirmados. Rodando zapp-verify --rapido.'}
  [2026-10-16 14:09] [run 19759] heartbeat
  [2026-10-16 14:10] [run 19759] heartbeat
  [2026-10-16 14:12] [run 19759] heartbeat
  [2026-10-16 14:13] [run 19759] heartbeat

Runs (1):
  #19759 running      @complexo  active  2026-10-16 14:06
