# X063 — Modelo de mensagem interativa

- **Estado**: ENTREGUE (por X096 · X119/X130 — a coluna e a validação no banco existem desde 20261011000020 e 20261206090000)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)

## Descrição e origem

Modelo de mensagem interativa.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Conferência de 06/12/2026 (byte-a-byte)**: o item foi entregue por outro trabalho, sem depender deste:
  - coluna: `supabase/migrations/20261011000020_talkx_templates_channel_media_archive.sql` — `talkx_templates.interactive jsonb`;
  - validação no banco: `supabase/migrations/20261206090000_x096_interactive_no_template.sql:77` — `public.talkx_template_interactive_valid(jsonb)`, chamada pelas RPCs canônicas de salvamento (`update_talkx_template_with_snapshot`, `save_talkx_template`);
  - campanha: `supabase/migrations/20261129190000_x119_x130_campanha_interativa.sql:217` (`talkx_campaigns.interactive` + `CHECK (talkx_validate_interactive)`);
  - UI/front: `src/components/talkx/talkxInteractive.ts`, `TalkXInteractiveEditor` e `TalkXTemplateEditor` (X096), com testes próprios.
- **Planejado**: Coluna interactive + validação no banco
- **Existe hoje** (evidência da auditoria): Só o validador de front talkxInteractive.ts
- **Falta**: Migration
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sem botões/enquete

## Dependências

N03

## Critério de aceite

- Coluna interactive + validação no banco
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).