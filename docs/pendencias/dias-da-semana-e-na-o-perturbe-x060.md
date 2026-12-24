# X060 — Dias da semana e "não perturbe"

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3510
  - Modal "Editar Limites" (Em Andamento) ganhou os 7 dias da semana e "Respeitar horário de não perturbe"; grava `send_weekdays`/`respect_dnd` pela RPC viva `update_talkx_campaign_limits` (todos os dias = `[]`; nenhum dia é bloqueado na tela).
  - Leitura corrigida: card de ações e aba Configurações liam `send_days` (coluna inexistente) e agora leem `send_weekdays`; "Dias úteis" só para seg–sex exato.
  - Fora: editar o horário `dnd_hours` em si (continua no editor genérico de Configurações do Talk X) e a tela Agendada (`TalkXCampaignScheduled`).
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)

## Descrição e origem

Dias da semana e "não perturbe".

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: send_weekdays, respect_dnd, dnd_hours
- **Existe hoje** (evidência da auditoria): _shared/talkx-window.ts só janela + horário comercial global
- **Falta**: Colunas + edge
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Não dá para evitar domingo/feriado por campanha

## Dependências

X018

## Critério de aceite

- send_weekdays, respect_dnd, dnd_hours
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3510) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3510
