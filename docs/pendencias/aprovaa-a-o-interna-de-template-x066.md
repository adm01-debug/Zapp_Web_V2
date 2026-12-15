# X066 — Aprovação interna de template

- **Estado**: ENTREGUE (aguarda migration em produção)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)

## Descrição e origem

Aprovação interna de template.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Submeter/revisar por outra pessoa
- **Existe hoje** (evidência da auditoria): TalkXTemplateEditor.tsx:39 status padrão approved, editável pelo próprio autor; submit/review_talkx_template = 0
- **Falta**: RPCs + regra
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Qualquer autor "aprova" a própria mensagem

## Dependências

X063

## Critério de aceite

- Submeter/revisar por outra pessoa
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferência byte-a-byte — 06/12/2026

Entregue pelo trabalho anterior, conferido linha a linha agora:

- **Regra no banco** — `supabase/migrations/20261206220000_x090_aprovacao_template.sql`
  define `talkx_set_template_status(p_template_id, p_status, p_reason)`: valida o papel
  (`admin`/`supervisor`) no banco, grava `approved_by`/`approved_at` e exige motivo ao
  devolver template de outra pessoa. `GRANT EXECUTE` só para `authenticated`.
- **UI** — `src/components/talkx/TalkXTemplateApprovalControl.tsx`: autor vê
  "Enviar para revisão"; admin/supervisor vê "Aprovar"/"Devolver" com motivo; mostra
  quem aprovou e quando. Ações privilegiadas ficam ocultas para agente (não só
  desabilitadas).
- **Chamada** — `src/hooks/integrations/useTalkXTemplates.ts:249` usa a RPC (não um
  update direto de `status`, que era a autoaprovação do editor).
- **Tipos** — `src/integrations/supabase/types.ts:16215` já declara a função.

**Pendência de produção:** a RPC responde `PGRST202` (função inexistente) no projeto
`tnnnlkbymytvtqngbbqh` — a migration está no repositório e na PR #3713, e só vai ao
banco na promoção das migrations (regra 8: exige autorização do dono). Em código o
item está completo; no banco, não.
