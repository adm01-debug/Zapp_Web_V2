Task t_6d81aebb: fix(auth): Edge 'request-password-reset' — pedido de nova senha funciona para quem está deslogado
  status:    running
  assignee:  edgar
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_6d81aebb
  max-retries: 2 (default)
  created:   2026-10-11 14:39 by claude
  started:   2026-10-11 14:42

Body:
ESPECIALISTA DA ÁREA: edgar (Edge Functions e APIs). Abra a skill de área do seu perfil antes de editar. Comece o relato com a linha `Especialista: edgar`.
Origem: auditoria de paridade V3 -> V2 do documento docs/estado/01-frontend.md da V3 (relatório em docs/audits/AUDITORIA_PARIDADE_V3_FRONTEND_PARTE6_2026-10-11.md) e pedido do Joaquim em 11/10/2026 ("crie todos os cartões já"). Antes de mexer, confira no código ATUAL (branch dia/2026-10-11) o que já existe; reaproveite o que houver e relate. Se a lacuna já estiver resolvida, escreva isso em .tmp/relato.md com a prova e feche sem commit de código. Regras do dono que valem aqui: nenhuma informação sai do sistema (sem exportar, baixar, copiar payload ou imprimir); toda tela nova só para os papéis indicados (NavigationService/ProtectedRoute) e com RLS no banco.

PROBLEMA
FATOS: src/pages/ForgotPassword.tsx ~l.41-63 faz, SEM login, select em profiles pelo e-mail e insert em password_reset_requests. O visitante não lê profiles (sem política para anon) e o INSERT exige usuário autenticado: a busca volta vazia e a tela diz 'Se o email existir, sua solicitação será analisada' sem criar NADA. Hoje ninguém consegue pedir redefinição. A V3 usa a Edge request-password-reset (/home/joaquim_ataides/projetos/Zapp_Web_V3/src/hooks/useForgotPassword.ts ~l.45).

O QUE FAZER
1. Criar supabase/functions/request-password-reset: recebe { email, reason? }, normaliza o e-mail, procura o usuário com service role DENTRO da função, e se existir grava password_reset_requests (user_id, email, reason truncada em 500, user_agent, ip do cabeçalho) — resposta SEMPRE igual exista ou não (sem enumeração).
2. Limite: no máximo 3 pedidos por e-mail por hora e 10 por IP por hora (mecanismo de rate limit que a V2 já usa ou consulta ao próprio password_reset_requests); acima disso, mesma resposta genérica.
3. Sem conteúdo pessoal em log; CORS como as outras funções públicas da V2; verify_jwt desligado só para esta função (registrar no config).
4. Testes Deno: e-mail existente grava; inexistente não grava e responde igual; limite; motivo truncado.

ARQUIVOS QUE PODE TOCAR
- supabase/functions/request-password-reset/ (novo)
- supabase/config.toml (somente a entrada da função)
- supabase/functions/request-password-reset/*_test.ts

CRITÉRIO DE PRONTO
1. Pedido de redefinição chega ao admin; nada revela se o e-mail existe.
2. zapp-verify . --rapido verde.


Events (15):
  [2026-10-11 14:39] created {'assignee': 'edgar', 'status': 'ready', 'parents': [], 'creator_task_id': None, 'tenant': None, 'workspace_kind': 'scratch', 'workspace_path': None, 'branch_name': None, 'project_id': None, 'skills': None, 'goal_mode': None, 'model_override': None, 'provider_override': None}
  [2026-10-11 14:40] reprioritized {'priority': 9}
  [2026-10-11 14:42] [run 10374] claimed {'lock': 'Joaquim:13456', 'expires': 1791741439, 'run_id': 10374}
  [2026-10-11 14:42] [run 10374] spawned {'pid': 25084, 'started_at': '|179174054001'}
  [2026-10-11 14:42] [run 10374] heartbeat
  [2026-10-11 14:43] [run 10374] heartbeat
  [2026-10-11 14:44] [run 10374] heartbeat
  [2026-10-11 14:45] [run 10374] heartbeat
  [2026-10-11 14:46] [run 10374] heartbeat
  [2026-10-11 14:47] [run 10374] heartbeat
  [2026-10-11 14:48] [run 10374] heartbeat
  [2026-10-11 14:50] [run 10374] heartbeat
  [2026-10-11 14:51] [run 10374] heartbeat
  [2026-10-11 14:52] [run 10374] heartbeat
  [2026-10-11 14:53] [run 10374] heartbeat

Runs (1):
  #10374 running      @edgar  active  2026-10-11 14:42
