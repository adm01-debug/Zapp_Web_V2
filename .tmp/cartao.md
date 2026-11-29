Task t_38ab6fff: feat(db): monitor de 'inbox muda' — mensagens recebidas por conexão em 5 min, 1 h e 24 h
  status:    running
  assignee:  workersql
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_38ab6fff
  max-retries: 2 (default)
  created:   2026-10-12 11:21 by claude
  started:   2026-10-13 06:03
  children:  t_aad84794

Body:
ESPECIALISTA DA ÁREA: workersql (banco, migrations e RLS). Abra a skill de área do seu perfil antes de editar. A PRIMEIRA LINHA do `.tmp/relato.md` deve ser EXATAMENTE `Especialista: workersql`; o relato diz o que mudou, o comando de verificação rodado e a linha de resultado (ex.: `Test Files 3 passed, Tests 27 passed`), sem 'parcial'.
CONTEXTO: auditoria de paridade V3 -> V2 dos docs docs/estado 10 a 12 e 17 a 40 (inbox components, team-chat, security/queues, layout/talkx, email/voice, shared, hooks, integrations, services, lib, backend, infra, testes) (plano em `docs/plans/PLANO_PARIDADE_V3_DOCS_10_A_40_2026-10-12.md`; enquanto não integrado: `~/hermes-workspaces/.assets/paridade-resto/`). A V3 é só REFERÊNCIA (repositório em `~/projetos/Zapp_Web_V3`, leia com `git -C ~/projetos/Zapp_Web_V3 show origin/main:<caminho>`); a V2 costuma estar melhor: NÃO devolva o que a V2 já faz melhor. FORA DE ESCOPO (decisões do dono): tags/etiquetas de contato ou conversa (função excluída do sistema), exportar/importar/edição em massa, ciclo de vida de negócios (criar/editar/ganhar/perder deal), SLA de Resolução, webhook externo de alerta, persistir QR no navegador. Os achados abaixo foram CONFERIDOS no código da branch viva e no banco real em 12/10/2026; antes de editar, confirme no código ATUAL (a branch do dia muda) e, se algo já estiver feito, prove no relato.
REGRAS: o cartão compila e passa sozinho (`zapp-verify . --rapido` verde); atualize ou crie testes dos arquivos que tocar e liste-os no relato; sem dependência nova; migrations só ADITIVAS, com `-- Rollback:` completo no topo, `SET search_path` e grants explícitos, e PROVA no banco LOCAL com o papel real (agent/anon/service_role) mostrando o que passa e o que é negado; NADA vai para produção (quem aplica é o Joaquim). Texto de interface em pt-BR; nada novo que exporte, baixe, copie ou imprima dados; sem log de telefone, token ou texto de mensagem.

PROBLEMA (evidência conferida)
A V3 (`hooks/useAdminInboxSync.ts`, `pages/admin/inboxSyncUtils.ts`) conta mensagens em 5 min, 1 h e 24 h, mostra último inbound e outbound, tem limiar configurável (padrão 10 min, 1 a 1.440) com aviso uma vez por episódio e lista as 10 conversas mais ativas e as falhas. Na V2 não existe equivalente (grep de 'silêncio', 'lastInbound', 'inbox sync': nada). Importa porque PD-61 documenta que o webhook responde 200 quando `ingest_inbound_message` falha: sem esse monitor ninguém percebe a falha silenciosa.

O QUE FAZER
1. Crie `admin_inbox_silence()` (SECURITY DEFINER, só admin/supervisor, `search_path` fixo) devolvendo por conexão: mensagens recebidas nos últimos 5 min, 1 h e 24 h, último inbound e último outbound, e as 10 conversas mais ativas; índice em `messages` por (direção, `created_at`) se faltar (meça); limiar em `global_settings` (`inbox_silence_minutes`, padrão 10, CHECK 1..1440, escrita só admin).
2. Prova no banco local; `-- Rollback:`.

ARQUIVOS QUE PODE TOCAR
- supabase/migrations/<ts>_admin_inbox_silence.sql (novo)
- supabase/tests/
- src/integrations/supabase/types.ts

CRITÉRIO DE PRONTO
1. Dados de silêncio por conexão com limiar configurável.
2. `zapp-verify . --rapido` verde.


Events (36):
  [2026-10-13 06:13] [run 12157] heartbeat
  [2026-10-13 06:14] [run 12157] heartbeat
  [2026-10-13 06:15] [run 12157] heartbeat
  [2026-10-13 06:16] [run 12157] heartbeat
  [2026-10-13 06:17] [run 12157] heartbeat
  [2026-10-13 06:18] [run 12157] heartbeat
  [2026-10-13 06:19] [run 12157] heartbeat
  [2026-10-13 06:20] [run 12157] heartbeat
  [2026-10-13 06:21] [run 12157] heartbeat
  [2026-10-13 06:22] [run 12157] heartbeat
  [2026-10-13 06:23] [run 12157] heartbeat
  [2026-10-13 06:24] [run 12157] heartbeat
  [2026-10-13 06:25] [run 12157] heartbeat
  [2026-10-13 06:26] [run 12157] heartbeat
  [2026-10-13 06:27] [run 12157] heartbeat
  [2026-10-13 06:28] [run 12157] heartbeat
  [2026-10-13 06:29] [run 12157] heartbeat
  [2026-10-13 06:31] [run 12157] heartbeat
  [2026-10-13 06:32] [run 12157] heartbeat
  [2026-10-13 06:33] [run 12157] heartbeat

Runs (1):
  #12157 running      @workersql  active  2026-10-13 06:03
