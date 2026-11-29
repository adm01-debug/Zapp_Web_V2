- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 38s;OK lint 8s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (10/10 15:30, gerados por máquina: valem mais que números escritos à mão)
```
 src/components/talkx/TalkXCampaignRunning.tsx      |  68 +------
 .../__tests__/TalkXCampaignRunning.states.test.tsx |  20 +-
 .../talkx/__tests__/TalkXRecipientsTable.test.tsx  | 162 +++++++++++++++++
 .../talkx/tracking/TalkXRecipientsTable.tsx        | 201 +++++++++++++++++++++
 ...261010062941_talkx_campaign_recipients_page.sql | 133 ++++++++++++++
 5 files changed, 518 insertions(+), 66 deletions(-)
```
- Testes alterados neste cartão (2 arquivo[s]) rodados AGORA no seu commit: Test Files 2 passed (2);Tests 15 passed (15)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: supabase/migrations/20261010062941_talkx_campaign_recipients_page.sql; padrão sensível: caminho:supabase/migrations/, padrão:SECURITY DEFINER, padrão:\bDROP\b, padrão:\bGRANT\b, padrão:\bREVOKE\b, padrão:auth\.(uid|role)\(\)

Especialista: Íris (area-front-componentes)

## O que mudou e por quê
- supabase/migrations/20261010062941_talkx_campaign_recipients_page.sql: a RPC `talkx_campaign_recipients_page(p_campaign_id uuid, p_page_size integer, p_cursor text, p_status text, p_search text)` passa a devolver UM objeto jsonb `{rows, next_cursor, total, kpis}`, junta `public.contacts` (nome/telefone), busca por nome OU telefone e calcula os KPIs no servidor (contagens reais da campanha). Tirei `p_segment_id`, que o front não usa. Cabeçalho `-- Rollback:` com REVOKE + DROP da assinatura exata.
- src/components/talkx/tracking/TalkXRecipientsTable.tsx: nova aba Destinatários. Paginação por cursor com `useQueries` (uma consulta por cursor; a queryKey inclui o cursor e as páginas ACUMULAM — cada página fica no cache e as linhas são o `flatMap` delas), filtro por status e busca por nome/telefone que voltam para a 1ª página, KPIs vindos prontos do servidor. Sem selo de origem/canal e sem ações destrutivas.
- src/components/talkx/TalkXCampaignRunning.tsx: a aba Destinatários passa a renderizar `TalkXRecipientsTable` (a `TabRecipients` antiga foi removida); `STATUS_TONE/STATUS_LABEL` mantidos porque a aba Mensagens ainda os usa; `TabMessages` restaurada ao original.
- src/components/talkx/__tests__/TalkXRecipientsTable.test.tsx: teste novo — KPIs do servidor, acúmulo de páginas (clica "Carregar mais" e exige a página 2 JUNTO com a 1ª), cursor e nomes de parâmetro no pedido, filtro por status, busca, status completos do domínio, sem selo de origem/canal, vazio e erro.
- src/components/talkx/__tests__/TalkXCampaignRunning.states.test.tsx (X047): o mock da RPC passa a espelhar `state.rows[200]` (antes dirigia um `.from().limit()`); as asserções de erro/retry continuam as mesmas.
- Removido src/components/talkx/tracking/TalkXRecipientRowActions.tsx (fora do escopo); `src/hooks/integrations/useTalkXMonitor.ts` e `src/components/talkx/TalkXLiveMonitor.tsx` restaurados ao original.

## Prova
- vermelho antes (componente anterior, mesmo teste novo): `npx vitest run src/components/talkx/__tests__/TalkXRecipientsTable.test.tsx` → `Test Files 1 failed (1); Tests 3 failed | 5 passed (8)` — falhavam KPIs do servidor, acúmulo de páginas e status completos.
- verde depois: `npx vitest run src/components/talkx/__tests__/TalkXRecipientsTable.test.tsx` → `Test Files 1 passed (1); Tests 8 passed (8)`.
- regressão do módulo: `npx vitest run` (CampaignRunning.checklist/janela-historico/limits/remote-completion/states + RecipientsTable + kit/barrel + kit/talkxStates.matrix) → `Test Files 8 passed (8); Tests 73 passed (73)`.
- banco (LOCAL, produção não foi tocada): `hermes-db-migrar supabase/migrations/20261010062941_talkx_campaign_recipients_page.sql` → `BEGIN / CREATE FUNCTION / REVOKE / GRANT / COMMENT / COMMIT`, "APLICADA no banco LOCAL 'v2-2610101505c844'".
- eslint nos arquivos alterados: `npx eslint ...` → 0 problemas; ratchet do pre-commit: `baseline=0, atual=0, novas=0`.

## Pontos do revisor
- Ponto 1 (assinatura da RPC × front): o front chama `p_campaign_id/p_page_size/p_cursor/p_status/p_search` — os MESMOS nomes da migration — e a migration devolve jsonb `{rows,next_cursor,total,kpis}` (objeto, não TABLE). O teste prova o contrato com `expect.objectContaining({p_cursor:'cursor-2', p_page_size:50})` e lendo `rows/next_cursor/total/kpis`.
- Ponto 2 (paginação quebrada): o cursor entrou na queryKey (`['talkx-recipients-page', campaignId, status, term, cursor]`) e não há mais `useEffect` substituindo `pageRows`: cada página é uma consulta com cursor próprio e as linhas acumulam. Teste: clica em "Carregar mais" e exige "Contato 3" junto com "Contato 1"/"Contato 2", e que o botão suma quando `next_cursor` é nulo.
- Ponto 3 (busca e dados): a RPC junta `public.contacts` e busca por `c.name ILIKE` OU `c.phone ILIKE` (não mais `contact_id::text`); as linhas trazem `contacts{name,phone}` (a coluna Telefone deixa de ser '—'). Os KPIs são montados no servidor com `count(*) FILTER (WHERE status=...)` sobre a campanha inteira, não sobre as linhas carregadas.
- Ponto 4 (fora do escopo/segurança): removidos `TalkXRecipientRowActions.tsx` (bloquear/reenviar/abrir conversa) e a coluna de ações; `useTalkXMonitor.ts`/`TalkXLiveMonitor.tsx` restaurados; sem `as any` e sem `eslint-disable` (cliente mínimo tipado por um `type` local); `TabMessages` restaurada ao original (filtro/busca copiados saíram).
- Ponto 5 (só o relato): este relato descreve apenas o que o diff faz; não há ação "editar/excluir/copiar", não há policy de RLS nova e nenhuma afirmação de produção; a migration foi aplicada só no banco LOCAL da tarefa; o vermelho→verde e as contagens vêm das execuções acima / do bloco FATOS MEDIDOS.

## O que NÃO fiz e por quê
- Não levei a RPC para a aba Mensagens: o revisor disse que Mensagens não é deste cartão.
- Não exibo KPI de "lidas/respondidas": esses status não existem no domínio do Talk X (o status real é pending/sending/sent/delivered/failed/skipped/outcome_unknown). O KPI usa os status reais.
- Não reimplementei `personalized_message`/`manual_retry_count` na tela: quem os usava era a coluna de ações, que saiu por ser de N-130.
