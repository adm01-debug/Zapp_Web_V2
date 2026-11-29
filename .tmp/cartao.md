Task t_e3c75d53: feat(db): resumo de sentimento da IA agregado no servidor, com período anterior
  status:    running
  assignee:  workersql
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_e3c75d53
  max-retries: 2 (default)
  created:   2026-10-13 08:15 by claude
  started:   2026-10-13 16:33

Body:
ESPECIALISTA DA ÁREA: workersql (banco, migrations e RLS). Abra a skill de área do seu perfil antes de editar. A PRIMEIRA LINHA do `.tmp/relato.md` deve ser EXATAMENTE `Especialista: workersql`; o relato diz o que mudou, o comando de verificação rodado e a linha de resultado (ex.: `Test Files 3 passed, Tests 27 passed`), sem 'parcial'.
CONTEXTO: 3ª passada da auditoria de paridade V3 -> V2 do doc `docs/estado/05-features-admin.md` (módulo admin da V3). As passadas PD (12/10) e PF/PG (13/10) já geraram cartões; estes são os ACHADOS QUE ELAS DEIXARAM PASSAR (relatórios de 3 leitores, com os mais graves reconferidos no código da branch viva em 13/10/2026). A V3 é só REFERÊNCIA (repositório em `~/projetos/Zapp_Web_V3`, leia sempre `git -C ~/projetos/Zapp_Web_V3 show origin/main:<caminho>`: a árvore de trabalho está 99 commits atrás); a V2 costuma estar melhor: NÃO devolva o que a V2 já faz melhor (atomicidade do XP, presença no servidor, sem reprocesso automático, lease de envio). FORA DE ESCOPO (decisões do dono): tags/etiquetas, exportar/importar/baixar/copiar/imprimir/CSV, edição em massa, ciclo de vida de negócios, SLA de Resolução, webhook externo de alerta, persistir QR no navegador, Evolution fallback, Retry config por tela, API pública, Sicoob, STS, route_permissions dinâmico. Antes de editar, confirme no código ATUAL (a branch do dia muda) e, se algo já estiver feito, prove no relato.
REGRAS: o cartão compila e passa sozinho (`zapp-verify . --rapido` verde); atualize ou crie testes dos arquivos que tocar e liste-os no relato; sem dependência nova; migrations só ADITIVAS, com `-- Rollback:` completo no topo, `SET search_path` e grants explícitos, e PROVA no banco LOCAL com o papel real (agent/anon/service_role) mostrando o que passa e o que é negado; NADA vai para produção (quem aplica é o Joaquim). Texto de interface em pt-BR; nada novo que exporte, baixe, copie ou imprima dados; sem log de telefone, token ou texto de mensagem.

PROBLEMA (evidência conferida)
`hooks/analytics/useAIStats.ts` faz `select` de `conversation_analyses` sem `range` (`:71,78`): `totalAnalyses = rows.length` para no corte de 1000 do PostgREST e 30 dias passam disso rápido; médias e tendências saem do corte. O PF-10 trata só a contagem `exact` de transcrições.

O QUE FAZER
1. RPC `ai_sentiment_summary(p_days int)` (SECURITY DEFINER, `search_path` fixo, staff) com totais, baldes de sentimento, média (excluindo amostras ausentes, como a V2 já faz), série diária e os MESMOS agregados do período anterior.
2. Mantenha o vocabulário canônico de sentimento da V2.

ARQUIVOS QUE PODE TOCAR
- supabase/migrations/<ts>_ai_sentiment_summary.sql (novo)
- supabase/tests/
- src/integrations/supabase/types.ts

CRITÉRIO DE PRONTO
1. Prova: período com > 1000 análises devolve o total real.
2. Agente comum é negado.
3. Período anterior vazio devolve nulo, não zero.
4. `zapp-verify . --rapido` verde.


Events (406):
  [2026-10-13 18:48] [run 16102] heartbeat
  [2026-10-13 18:49] [run 16102] heartbeat
  [2026-10-13 18:50] [run 16102] heartbeat
  [2026-10-13 18:51] [run 16102] heartbeat
  [2026-10-13 18:52] [run 16102] heartbeat
  [2026-10-13 18:53] [run 16102] heartbeat
  [2026-10-13 18:54] [run 16102] heartbeat
  [2026-10-13 18:55] [run 16102] heartbeat
  [2026-10-13 18:56] [run 16102] heartbeat
  [2026-10-13 18:57] [run 16102] heartbeat
  [2026-10-13 18:58] [run 16102] heartbeat
  [2026-10-13 18:59] [run 16102] heartbeat
  [2026-10-13 19:00] [run 16102] heartbeat
  [2026-10-13 19:01] [run 16102] heartbeat
  [2026-10-13 19:02] [run 16102] heartbeat
  [2026-10-13 19:03] [run 16102] heartbeat
  [2026-10-13 19:04] [run 16102] heartbeat
  [2026-10-13 19:05] [run 16102] heartbeat
  [2026-10-13 19:06] [run 16102] heartbeat
  [2026-10-13 19:07] [run 16102] heartbeat

Runs (21):
  #12694 rate_limited @workersql  33s  2026-10-13 16:33
        ! pid 44128 exited rate-limited (quota wall) — requeued without counting a failure
  #12836 rate_limited @workersql  33s  2026-10-13 16:39
        ! pid 24596 exited rate-limited (quota wall) — requeued without counting a failure
  #12994 rate_limited @workersql  33s  2026-10-13 16:45
        ! pid 44028 exited rate-limited (quota wall) — requeued without counting a failure
  #13157 rate_limited @workersql  34s  2026-10-13 16:50
        ! pid 25144 exited rate-limited (quota wall) — requeued without counting a failure
  #13344 rate_limited @workersql  35s  2026-10-13 16:56
        ! pid 33124 exited rate-limited (quota wall) — requeued without counting a failure
  #13509 rate_limited @workersql  46s  2026-10-13 17:02
        ! pid 28396 exited rate-limited (quota wall) — requeued without counting a failure
  #13670 rate_limited @workersql  24s  2026-10-13 17:08
        ! pid 30084 exited rate-limited (quota wall) — requeued without counting a failure
  #13841 rate_limited @workersql  34s  2026-10-13 17:13
        ! pid 37356 exited rate-limited (quota wall) — requeued without counting a failure
  #14023 rate_limited @workersql  54s  2026-10-13 17:19
        ! pid 30348 exited rate-limited (quota wall) — requeued without counting a failure
  #14203 rate_limited @workersql  36s  2026-10-13 17:26
        ! pid 43596 exited rate-limited (quota wall) — requeued without counting a failure
  #14375 rate_limited @workersql  38s  2026-10-13 17:32
        ! pid 18880 exited rate-limited (quota wall) — requeued without counting a failure
  #14553 rate_limited @workersql  37s  2026-10-13 17:37
        ! pid 43108 exited rate-limited (quota wall) — requeued without counting a failure
  #14713 rate_limited @workersql  39s  2026-10-13 17:43
        ! pid 26696 exited rate-limited (quota wall) — requeued without counting a failure
  #14901 rate_limited @workersql  33s  2026-10-13 17:49
        ! pid 36992 exited rate-limited (quota wall) — requeued without counting a failure
  #15094 rate_limited @workersql  22s  2026-10-13 17:55
        ! pid 42472 exited rate-limited (quota wall) — requeued without counting a failure
  #15259 rate_limited @workersql  44s  2026-10-13 18:01
        ! pid 38216 exited rate-limited (quota wall) — requeued without counting a failure
  #15424 rate_limited @workersql  33s  2026-10-13 18:07
        ! pid 22184 exited rate-limited (quota wall) — requeued without counting a failure
  #15583 rate_limited @workersql  22s  2026-10-13 18:12
        ! pid 35688 exited rate-limited (quota wall) — requeued without counting a failure
  #15749 rate_limited @workersql  35s  2026-10-13 18:18
        ! pid 41016 exited rate-limited (quota wall) — requeued without counting a failure
  #15927 rate_limited @workersql  34s  2026-10-13 18:23
        ! pid 42456 exited rate-limited (quota wall) — requeued without counting a failure
  #16102 running      @workersql  active  2026-10-13 18:29
