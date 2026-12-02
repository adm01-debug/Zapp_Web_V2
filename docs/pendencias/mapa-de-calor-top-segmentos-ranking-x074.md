# X074 — Mapa de calor, top segmentos, ranking

- **Estado**: PARCIAL (01/12/2026) — PR #3512
  - O mapa de calor de **Envios** do relatório (tela 14) passa a vir da RPC `talkx_campaign_heatmap` (campanha inteira, sem a amostra de 20 mil): hook `src/hooks/integrations/useTalkXCampaignHeatmap.ts`, usado em `TalkXCampaignReport.tsx`. Sem permissão (42501), com erro ou com fuso da campanha diferente do fuso da RPC (fixo America/Sao_Paulo), volta para a amostra do cliente.
  - Falta (por isso PARCIAL): o mapa de **Respostas** continua na amostra, porque a RPC conta respostas pela hora do ENVIO e a tela mostra pela hora da RESPOSTA; trocar exige outra RPC (DDL) ou decisão do dono. Cliques também seguem na amostra. Ranking e top segmentos já estavam ligados no Analytics.
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)

## Descrição e origem

Mapa de calor, top segmentos, ranking.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: 3 RPCs
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: RPCs
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Analytics sem "melhor horário"

## Dependências

X057

## Critério de aceite

- 3 RPCs
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).