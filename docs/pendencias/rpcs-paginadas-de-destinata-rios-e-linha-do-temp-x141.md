# X141 — RPCs paginadas de destinatários e linha do tempo

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR 3487
  - Aba "Mensagens" da campanha em andamento deixou de parar nas 100 últimas: agora pagina por cursor no servidor (`updated_at|id`, 50 por página, botão "Carregar mais"/"Fim da lista") em `src/hooks/integrations/useTalkXCampaignMessagesPage.ts`, mantendo a mesma ordem, o realtime e os estados carregando/erro/vazio.
  - Destinatários (RPC `talkx_campaign_recipients_page`, X144) e linha do tempo (keyset em `useTalkXCampaignTimeline.ts`) já paginavam no servidor antes desta PR.
  - Fora: aplicar em produção a RPC `talkx_campaign_timeline_page` (migration 20261011003004, 0 statements no ledger) é DDL e fica com o dono; o hook da timeline já pagina sem ela.
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)

## Descrição e origem

RPCs paginadas de destinatários e linha do tempo.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Cursor no servidor
- **Existe hoje** (evidência da auditoria): Leituras diretas com teto: TalkXCampaignRunning.tsx:198,276,381,626, TalkXLiveMonitor.tsx:70 (limit 200/100/50/2000)
- **Falta**: RPCs
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Campanha grande mostra lista truncada

## Dependências

Nenhuma registrada.

## Critério de aceite

- Cursor no servidor
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR 3487
