Task t_35f2f97d: Corrigir teste: montagem leve e/ou timeout explícito
  status:    running
  assignee:  hugo
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_929fd1a5
  max-retries: 2 (default)
  created:   2026-10-13 01:23 by auto-decomposer
  started:   2026-10-13 09:35
  parents:   t_cfbe9aca
  children:  t_6ba6d373, t_929fd1a5

Body:
Objetivo: eliminar a instabilidade do teste `src/components/talkx/__tests__/RuleValueInput.test.tsx` > "em breve" sem afrouxar a asserção.

Contexto: use o diagnóstico da tarefa pai (causa raiz = render pesado da árvore TalkX + timeout padrão de 5 s).

Abordagem (preferir nesta ordem):
1. Tornar a montagem leve/mocada — mockar dependências pesadas da árvore TalkX para que o componente sob teste renderize rápido.
2. Se ainda necessário, aumentar o timeout de forma explícita: `await screen.findByRole('button', { name: 'Novo segmento' }, { timeout: 15000 })` e `it('em breve', async () => {...}, 20000)`.

Restrições OBRIGATÓRIAS:
- NÃO usar `skip`/`only`.
- NÃO afrouxar nem remover a asserção: o teste DEVE continuar provando que Lead score e Risco de churn ficam desabilitados no catálogo.
- Mudanças mínimas e focadas; se a auditoria de testes irmãos apontar correções de 1 linha, aplique-as.

Entregável: diff do teste (e mocks, se houver) + explicação de por que a asserção de negócio permanece intacta.

Critério de aceite: teste passa de forma consistente sob carga, com a asserção original preservada.

Comments (1):
  [2026-10-13 03:47] workertestes: Achado do diagnóstico (t_cfbe9aca) — a premissa deste cartão está errada e as duas abordagens não resolvem.

Causa raiz medida: NÃO é render pesado nem timeout de 5 s. É poluição de estado entre testes. O teste 194 de `src/components/talkx/__tests__/RuleValueInput.test.tsx` clica "Novo segmento" e nunca fecha o construtor; `TalkXSegments.tsx:109` grava `?view=talkx&tab=segments&mode=new` em `window.location` e `TalkXSegments.tsx:43-45` lê a rota da URL NO MOUNT. O teste 205 monta com essa URL e cai no ramo do construtor (`TalkXSegments.tsx:158`), onde o botão "Novo segmento" não existe → `findByRole` espera o teto inteiro (~5,1 s) e falha com `Unable to find role="button" and name "Novo segmento"`.

Evidência: 7/7 vermelho quando o 194 roda antes (mesmo no arquivo inteiro e sob carga extra); 4/4 verde com o mesmo teste sozinho, na MESMA carga (load 46-57, 24 CPUs), resolvendo o botão em ~0,85 s. O DOM da falha contém o placeholder `Nome do segmento…` (construtor), não a lista.

O que resolver: conserto de ISOLAMENTO, não de tempo nem de mock.
- Subir `findByRole(..., { timeout: 15000 })` NÃO resolve: o botão não existe naquele ramo; só adia o vermelho (o `testTimeout` de 15 s estoura).
- Mockar a árvore TalkX NÃO resolve: o ramo escolhido depende da URL do jsdom.
- Mínimo que resolve: limpar a rota entre testes (ex.: `beforeEach(() => window.history.replaceState(null, '', '/'))` no arquivo, ou fechar o construtor no fim do teste 194). Prova: rodar o arquivo inteiro e o 205 parar de falhar.
- A asserção de negócio (Lead score e Risco de churn desabilitados) é válida e passa 4/4 sozinha: preservar.

Relatório completo: .tmp/relato.md do workspace do t_cfbe9aca.

Events (19):
  [2026-10-13 01:23] created {'by': 'auto-decomposer', 'from_decompose_of': 't_929fd1a5'}
  [2026-10-13 01:23] linked {'parent': 't_cfbe9aca', 'child': 't_35f2f97d'}
  [2026-10-13 03:47] commented {'author': 'workertestes', 'len': 1687}
  [2026-10-13 03:54] promoted
  [2026-10-13 03:55] reprioritized {'priority': 5}
  [2026-10-13 09:15] reprioritized {'priority': 9}
  [2026-10-13 09:35] [run 12361] claimed {'lock': 'Joaquim:28972', 'expires': 1791895858, 'run_id': 12361}
  [2026-10-13 09:35] [run 12361] spawned {'pid': 29940, 'started_at': '|179189495813'}
  [2026-10-13 09:36] [run 12361] heartbeat
  [2026-10-13 09:37] [run 12361] heartbeat
  [2026-10-13 09:38] [run 12361] heartbeat
  [2026-10-13 09:39] [run 12361] heartbeat
  [2026-10-13 09:40] [run 12361] heartbeat
  [2026-10-13 09:41] [run 12361] heartbeat
  [2026-10-13 09:42] [run 12361] heartbeat
  [2026-10-13 09:43] [run 12361] heartbeat
  [2026-10-13 09:44] [run 12361] heartbeat
  [2026-10-13 09:45] [run 12361] heartbeat
  [2026-10-13 09:46] [run 12361] heartbeat

Runs (1):
  #12361 running      @hugo  active  2026-10-13 09:35
