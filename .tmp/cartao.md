Task t_e7e36fdc: [retomar] fix(db): evita efeitos em duplicate do outbox inbound
  status:    running
  assignee:  workersql
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_e7e36fdc
  max-retries: 2 (default)
  created:   2026-10-11 23:25 by claude
  started:   2026-10-11 23:42

Body:
RETOMAR (entrega parada na fila do integrador, resgatada em 11/10). Esta entrega NÃO entrou e o trabalho não pode se perder.

SITUAÇÃO: estado 'falhou', junta limpo hoje com dia/2026-10-11.
MOTIVO REGISTRADO: verificação FALHOU depois de integrar (a base está verde, então a falha é deste cartão); desfeito. O que falhou: FALHOU banco_local 2s diferença não explicada por migration pendente: triggers|messages.trg_guard_message_provenance_fields; constraints|relation:inbound_message_effects.inbound_message_effects_effect_check (log completo: /home/joaquim_ataides/arquitetura-v2/integrador/verificacoes/26100706045588-182202.log)

O QUE FAZER: a entrega anterior falhou na verificação: reproduza com `zapp-verify full .`, corrija e feche de novo. Antes de mexer, confira no código ATUAL se o defeito do pedido ainda existe; se já foi corrigido, escreva isso em .tmp/relato.md com a prova e feche sem commit de código.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/t-34d2277d-26100706045588` (commit f77dafb35) no repositório; no workspace novo traga os commits com `git cherry-pick` e ajuste só o necessário.

PEDIDO ORIGINAL:
· área migrations ·

PROBLEMA
Depois que a base original do outbox inbound #69 estiver aplicada pelo cartão pai, falta corrigir só o defeito que fez t_a4bd1b27 ser recusado: o bloco `-- Rollback:` da migration 20261005224959_inbound_message_effects_outbox.sql era uma fachada, apontava para outra migration e não recriava a assinatura anterior de 8 argumentos de ingest_inbound_message com REVOKE/GRANT/COMMENT. A decisão do deployment-manifest também precisa ser medida, não presumida.

DEPENDE DE t_1accb485
Só comece quando a base original do outbox #69 estiver aplicada por t_1accb485. O objetivo aqui é manter o diff pequeno, reaproveitando a correção já feita no workspace anterior em vez de trazer novamente todo o conteúdo base.

DECISÃO FECHADA
A proteção permanece: talkx_reply e multiplix_reply só nascem quando fromMe=false; fromMe=true não cria esses efeitos. Para o manifesto: regenere e meça. Se o diff total ficar dentro de 90000 caracteres, versionar supabase/deployment-manifest.json. Se a medida mostrar que o derivado torna o fechamento impossível pelo limite, deixe-o fora do commit, registre os números no relato e declare que o integrador regenera esse derivado depois da integração, conforme `~/arquitetura-v2/integrador/derivados.sh`.

TRABALHO ANTERIOR A APROVEITAR
- Branch pronta: v2/fromme-outbox-efeitos-inbound-69-26100614508ea5
- Caminho informado pelo supervisor: /home/joaquim_ataides/hermes-workspaces/Zapp_Web_V2/fromme-outbox-efeitos-inbound-69-26100614508ea5
- Commits úteis medidos no cartão anterior: d4009c410 (rollback executável) e faddbd58a (bloco D que extrai e executa o rollback do arquivo real)
Use esses commits como fonte. Não reescreva a solução do outbox e não crie segunda migration para o mesmo cartão.

ARQUIVOS QUE PODE TOCAR
- scripts/db-audit/inbound-effects-replay.test.sh
- supabase/deployment-manifest.json
- exatamente 1 migration nova em `supabase/migrations/*_inbound_message_effects_outbox.sql`, corrigindo a migration ainda não integrada do #69
Fora desta lista: não tocar. Achado em outro arquivo vira comentário no cartão.

CRITÉRIO DE PRONTO
1. O `-- Rollback:` no topo da migration contém SQL executável que restaura integralmente a assinatura anterior de 8 argumentos de `ingest_inbound_message`, com corpo anterior correto e seus `REVOKE`/`GRANT`/`COMMENT`; não basta apontar para outra migration.
2. A tabela, funções e assinaturas novas removidas pelo rollback ficam cobertas: executar o bloco de rollback em banco local descartável deixa o banco coerente com a versão anterior exigida pelo revisor.
3. `scripts/db-audit/inbound-effects-replay.test.sh` fica verde e inclui prova real de rollback: o teste extrai o bloco `-- Rollback:` do arquivo da migration e executa com `ON_ERROR_STOP=1`.
4. A prova vermelho→verde do defeito do rollback fica registrada no relato: com a versão anterior de rollback-fachada o teste falha; com a corrigida, os checks passam.
5. A decisão sobre `supabase/deployment-manifest.json` é comprovada por medida: ou o arquivo é regenerado, versionado e conferido; ou o relato mostra diff antes/depois, ultrapassagem do limite de 90000 caracteres e a regra de derivado que deixa a regeneração para o integrador.
6. `zapp-verify . --rapido` fica verde, ou se falhar apenas pela impossibilidade medida do manifesto derivado, o relato explica essa exceção com números e comandos.
7. O relato responde ponto a ponto à recusa literal de t_a4bd1b27 e explica que TRUNCATE/DELETE de teste e troca de assinatura ocorreram somente em banco local descartável.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu cada ponto da recusa.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo como resolveu o motivo acima. REGRAS: nenhuma informação sai do sistema; só cores/tokens existentes; sem DDL/Edge/dependência nova salvo se o pedido original exigia.

Events (36):
  [2026-10-11 23:54] [run 10694] heartbeat
  [2026-10-11 23:55] [run 10694] heartbeat
  [2026-10-11 23:56] [run 10694] heartbeat
  [2026-10-11 23:58] [run 10694] heartbeat
  [2026-10-11 23:59] [run 10694] heartbeat
  [2026-10-12 00:00] [run 10694] heartbeat
  [2026-10-12 00:01] [run 10694] heartbeat
  [2026-10-12 00:02] [run 10694] heartbeat
  [2026-10-12 00:03] [run 10694] heartbeat
  [2026-10-12 00:04] [run 10694] heartbeat
  [2026-10-12 00:05] [run 10694] heartbeat
  [2026-10-12 00:06] [run 10694] heartbeat
  [2026-10-12 00:07] [run 10694] heartbeat
  [2026-10-12 00:08] [run 10694] heartbeat
  [2026-10-12 00:09] [run 10694] heartbeat
  [2026-10-12 00:10] [run 10694] heartbeat
  [2026-10-12 00:11] [run 10694] heartbeat
  [2026-10-12 00:12] [run 10694] heartbeat
  [2026-10-12 00:13] [run 10694] heartbeat
  [2026-10-12 00:14] [run 10694] heartbeat

Runs (1):
  #10694 running      @workersql  active  2026-10-11 23:42
