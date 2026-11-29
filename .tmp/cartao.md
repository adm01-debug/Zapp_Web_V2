Task t_6938c8d5: test(email): reconexão do Gmail e busca no corpo/anexo
  status:    running
  assignee:  workertestes
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_6938c8d5
  max-retries: 2 (default)
  created:   2026-10-12 11:07 by claude
  started:   2026-10-13 05:16
  parents:   t_2b97523f, t_bb4f0887

Body:
ESPECIALISTA DA ÁREA: workertestes (testes, e2e e regressão visual). Abra a skill de área do seu perfil antes de editar. A PRIMEIRA LINHA do `.tmp/relato.md` deve ser EXATAMENTE `Especialista: workertestes`; o relato diz o que mudou, o comando de verificação rodado e a linha de resultado (ex.: `Test Files 3 passed, Tests 27 passed`), sem 'parcial'.
CONTEXTO: auditoria de paridade V3 -> V2 dos docs docs/estado 10 a 12 e 17 a 40 (inbox components, team-chat, security/queues, layout/talkx, email/voice, shared, hooks, integrations, services, lib, backend, infra, testes) (plano em `docs/plans/PLANO_PARIDADE_V3_DOCS_10_A_40_2026-10-12.md`; enquanto não integrado: `~/hermes-workspaces/.assets/paridade-resto/`). A V3 é só REFERÊNCIA (repositório em `~/projetos/Zapp_Web_V3`, leia com `git -C ~/projetos/Zapp_Web_V3 show origin/main:<caminho>`); a V2 costuma estar melhor: NÃO devolva o que a V2 já faz melhor. FORA DE ESCOPO (decisões do dono): tags/etiquetas de contato ou conversa (função excluída do sistema), exportar/importar/edição em massa, ciclo de vida de negócios (criar/editar/ganhar/perder deal), SLA de Resolução, webhook externo de alerta, persistir QR no navegador. Os achados abaixo foram CONFERIDOS no código da branch viva e no banco real em 12/10/2026; antes de editar, confirme no código ATUAL (a branch do dia muda) e, se algo já estiver feito, prove no relato.
REGRAS: o cartão compila e passa sozinho (`zapp-verify . --rapido` verde); atualize ou crie testes dos arquivos que tocar e liste-os no relato; sem dependência nova; migrations só ADITIVAS, com `-- Rollback:` completo no topo, `SET search_path` e grants explícitos, e PROVA no banco LOCAL com o papel real (agent/anon/service_role) mostrando o que passa e o que é negado; NADA vai para produção (quem aplica é o Joaquim). Texto de interface em pt-BR; nada novo que exporte, baixe, copie ou imprima dados; sem log de telefone, token ou texto de mensagem.

DEPENDÊNCIA: este cartão parte do trabalho dos cartões pai, que podem estar done mas NÃO integrados. Se o que eles fazem não estiver no seu workspace, ache o commit em `~/hermes-workspaces/.v2-fila/*.json` (campo `cartao` = id do pai) e traga a FAIXA inteira: `git cherry-pick --empty=drop $(git rev-list --reverse --no-merges <base_dia do JSON do pai>..<sha do pai>)`; se `git merge-base --is-ancestor <sha> HEAD` já for verdade, não traga. Só bloqueie se houver conflito que você não resolva, dizendo o arquivo.

PROBLEMA (evidência conferida)
Faltam testes que provem o aviso de reconexão e a busca ampliada.

O QUE FAZER
1. Testes de comportamento: conta em `reauth_required` mostra a faixa e reconectar atualiza a mesma conta; busca acha corpo e anexo e respeita o escopo; erro de busca aparece. NÃO altere código de produção.

ARQUIVOS QUE PODE TOCAR
- src/components/email/__tests__/ (novos)
- supabase/tests/

CRITÉRIO DE PRONTO
1. Testes novos verdes e estáveis (rode 3x).
2. `zapp-verify . --rapido` verde.


Events (49):
  [2026-10-13 05:41] [run 12133] heartbeat
  [2026-10-13 05:42] [run 12133] heartbeat
  [2026-10-13 05:43] [run 12133] heartbeat
  [2026-10-13 05:44] [run 12133] heartbeat
  [2026-10-13 05:45] [run 12133] heartbeat
  [2026-10-13 05:46] [run 12133] heartbeat
  [2026-10-13 05:47] [run 12133] heartbeat
  [2026-10-13 05:48] [run 12133] heartbeat
  [2026-10-13 05:50] [run 12133] heartbeat
  [2026-10-13 05:51] [run 12133] heartbeat
  [2026-10-13 05:52] [run 12133] heartbeat
  [2026-10-13 05:53] [run 12133] heartbeat
  [2026-10-13 05:54] [run 12133] heartbeat
  [2026-10-13 05:55] [run 12133] heartbeat
  [2026-10-13 05:56] [run 12133] heartbeat
  [2026-10-13 05:57] [run 12133] heartbeat
  [2026-10-13 05:58] [run 12133] heartbeat
  [2026-10-13 05:59] [run 12133] heartbeat
  [2026-10-13 06:00] [run 12133] heartbeat
  [2026-10-13 06:00] [run 12133] heartbeat {'note': 'teste de costura escrito e provado; rodando hermes-tarefa-fechar'}

Runs (1):
  #12133 running      @workertestes  active  2026-10-13 05:16
