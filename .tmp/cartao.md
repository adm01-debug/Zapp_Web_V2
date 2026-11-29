Task t_a86bc967: fix(seguranca): login social chama o porteiro antes de entrar no app
  status:    running
  assignee:  iris
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_a86bc967
  max-retries: 2 (default)
  created:   2026-10-13 07:51 by claude
  started:   2026-10-14 07:35
  parents:   t_5f904bf8, t_f7e0f50f

Body:
ESPECIALISTA DA ÁREA: iris (telas e componentes). Abra a skill de área do seu perfil antes de editar. A PRIMEIRA LINHA do `.tmp/relato.md` deve ser EXATAMENTE `Especialista: iris`; o relato diz o que mudou, o comando de verificação rodado e a linha de resultado (ex.: `Test Files 3 passed, Tests 27 passed`), sem 'parcial'.
CONTEXTO: auditoria de paridade V3 -> V2 dos docs docs/estado 10 a 12 e 17 a 40 (inbox components, team-chat, security/queues, layout/talkx, email/voice, shared, hooks, integrations, services, lib, backend, infra, testes) (plano em `docs/plans/PLANO_PARIDADE_V3_DOCS_10_A_40_2026-10-12.md`; enquanto não integrado: `~/hermes-workspaces/.assets/paridade-resto/`). A V3 é só REFERÊNCIA (repositório em `~/projetos/Zapp_Web_V3`, leia com `git -C ~/projetos/Zapp_Web_V3 show origin/main:<caminho>`); a V2 costuma estar melhor: NÃO devolva o que a V2 já faz melhor. FORA DE ESCOPO (decisões do dono): tags/etiquetas de contato ou conversa (função excluída do sistema), exportar/importar/edição em massa, ciclo de vida de negócios (criar/editar/ganhar/perder deal), SLA de Resolução, webhook externo de alerta, persistir QR no navegador. Os achados abaixo foram CONFERIDOS no código da branch viva e no banco real em 12/10/2026; antes de editar, confirme no código ATUAL (a branch do dia muda) e, se algo já estiver feito, prove no relato.
REGRAS: o cartão compila e passa sozinho (`zapp-verify . --rapido` verde); atualize ou crie testes dos arquivos que tocar e liste-os no relato; sem dependência nova; migrations só ADITIVAS, com `-- Rollback:` completo no topo, `SET search_path` e grants explícitos, e PROVA no banco LOCAL com o papel real (agent/anon/service_role) mostrando o que passa e o que é negado; NADA vai para produção (quem aplica é o Joaquim). Texto de interface em pt-BR; nada novo que exporte, baixe, copie ou imprima dados; sem log de telefone, token ou texto de mensagem.

DEPENDÊNCIA: este cartão parte do trabalho dos cartões pai, que podem estar done mas NÃO integrados. Se o que eles fazem não estiver no seu workspace, ache o commit em `~/hermes-workspaces/.v2-fila/*.json` (campo `cartao` = id do pai) e traga a FAIXA inteira: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges <base_dia do JSON do pai>..<sha do pai>)`; se `git merge-base --is-ancestor <sha> HEAD` já for verdade, não traga. Só bloqueie se houver conflito que você não resolva, dizendo o arquivo.

PROBLEMA (evidência conferida)
Ver PI-08. `pages/SSOCallback.tsx` (e o retorno do link por e-mail) precisam chamar o porteiro antes de navegar. PH-06 (`t_f7e0f50f`) mexe no mesmo arquivo: este cartão fica atrás dele.

O QUE FAZER
1. Depois de obter a sessão no retorno do login social/link, chame `post-login-gate`; se negado, mostre a mensagem genérica em pt-BR, encerre a sessão e volte a `/auth`; teste.

ARQUIVOS QUE PODE TOCAR
- src/pages/SSOCallback.tsx
- testes

CRITÉRIO DE PRONTO
1. Sessão social negada não entra.
2. Sem vazar o motivo.
3. `zapp-verify . --rapido` verde.


Events (25):
  [2026-10-14 07:35] [run 16394] claimed {'lock': 'Joaquim:15156', 'expires': 1791975022, 'run_id': 16394}
  [2026-10-14 07:35] [run 16394] spawned {'pid': 29060, 'started_at': '|179197412283'}
  [2026-10-14 07:35] [run 16394] heartbeat
  [2026-10-14 07:35] reprioritized {'priority': 5}
  [2026-10-14 07:36] [run 16394] heartbeat
  [2026-10-14 07:37] [run 16394] heartbeat
  [2026-10-14 07:38] [run 16394] heartbeat
  [2026-10-14 07:39] [run 16394] heartbeat
  [2026-10-14 07:40] [run 16394] heartbeat
  [2026-10-14 07:41] [run 16394] heartbeat
  [2026-10-14 07:42] [run 16394] heartbeat
  [2026-10-14 07:43] [run 16394] heartbeat
  [2026-10-14 07:44] [run 16394] heartbeat
  [2026-10-14 07:45] [run 16394] heartbeat
  [2026-10-14 07:46] [run 16394] heartbeat
  [2026-10-14 07:47] [run 16394] heartbeat
  [2026-10-14 07:48] [run 16394] heartbeat
  [2026-10-14 07:49] [run 16394] heartbeat
  [2026-10-14 07:50] [run 16394] heartbeat
  [2026-10-14 07:51] [run 16394] heartbeat

Runs (1):
  #16394 running      @iris  active  2026-10-14 07:35
