Especialista: iris
Especialista: Íris (area-front-componentes)

## FAIXA DO PAI
FAIXA DO PAI: commits e78ad7d6be, 2f9fc17f24, 543dae9094 e e1900196d9 do cartão t_26347bcc
(branch v2/n-130-talk-x-acoes-por-destinatario-26101016290c0d) — cherry-pickados para este cartão de retomada.
Não são deste cartão: este cartão pede exatamente trazê-los para a base do dia.

## O que mudou e por quê
- Trazida para a base dia/2026-10-13 a entrega N-130 (ações por linha de destinatário no Talk X: reenviar,
  bloquear, abrir conversa), que não existia na base — o arquivo do componente estava ausente ali.
- src/components/talkx/tracking/TalkXRecipientRowActions.tsx (NOVO): componente das três ações, com modal de
  confirmação de reenvio, recusas do RPC mostradas em toast.warning e p_reason_code 'manual' na supressão.
- src/components/talkx/__tests__/TalkXRecipientRowActions.test.tsx (NOVO): testes que renderizam o componente
  REAL e disparam os cliques (reenviar/confirmar, bloquear, abrir conversa) e as recusas.
- src/components/talkx/TalkXCampaignRunning.tsx: resolvi o conflito preservando o que já tinha entrado na base
  (coluna Segmento/segment_id, filtro de status e busca via ListFilters, prop segmentName) e somando o que o
  N-130 pedia (id/campaign_id/contact_id/personalized_message/created_at/manual_retry_count no select e no tipo
  RecipRow, a 7ª coluna de ações e o qc.invalidateQueries após a ação). O colSpan da linha vazia foi de 6 para 7
  para casar com a coluna nova.
- src/components/talkx/TalkXLiveMonitor.tsx: o TalkXRecipientRowActions da linha passou a receber onActionDone
  (invalida ['talkx-recipients-monitor', campaignId, statusFilter]); imports e Props da base (TalkXHealthCard,
  talkxHealth, onOpenHelp) preservados.
- src/hooks/integrations/useTalkX.ts: TalkXRecipient ganhou manual_retry_count: number | null, campo que a linha usa.

## Prova
- vermelho antes (base 453e6b69f9): `git cat-file -e 453e6b69f9:src/components/talkx/tracking/TalkXRecipientRowActions.tsx`
  -> `fatal: path 'src/components/talkx/tracking/TalkXRecipientRowActions.tsx' exists on disk, but not in '453e6b69f9...'`
  (AUSENTE na base) e `git grep TalkXRecipientRowActions 453e6b69f9 -- src` -> vazio: a feature não existia.
- verde depois: `npx vitest run src/components/talkx/__tests__/TalkXRecipientRowActions.test.tsx`
  -> `Test Files 1 passed (1); Tests 14 passed (14)`
- verde depois (telas que consomem o componente): `npx vitest run` dos 7 arquivos TalkXCampaignRunning.*,
  TalkXLiveMonitor.* e useCampaignRowActions -> `Test Files 7 passed (7); Tests 44 passed (44)`
- `npx eslint` nos 5 arquivos do diff -> sem saída, exit 0.

## O que NÃO fiz e por quê
- Não criei teste novo para as duas telas: a prova de que elas seguem inteiras são os 44 testes existentes que
  montam a tela real (TalkXCampaignRunning.*, TalkXLiveMonitor.*).
- O typecheck (tsc -p tsconfig.app.json) foi morto por falta de memória nesta máquina (Killed); a checagem de tipos
  fica com o zapp-verify no fechar.
- Não mexi em nada além dos 5 arquivos do N-130.
- .tmp/relato.md: este arquivo já era RASTREADO no repositório (vem da base, de uma entrega anterior), então o fechar
  recusou com "há mudanças não commitadas" enquanto ele estava só modificado. Commitei a atualização dele num commit
  separado (`chore(talkx)`) para o fechar poder rodar; não é mudança de produto.
