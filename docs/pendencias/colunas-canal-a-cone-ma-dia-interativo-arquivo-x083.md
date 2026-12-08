# X083 — Colunas canal/ícone/mídia/interativo/arquivo

- **Estado**: ENTREGUE (migration aditiva em 20261011000020, UI em TalkXTemplateEditor/TalkXMediaDropzone)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)

## Descrição e origem

Colunas canal/ícone/mídia/interativo/arquivo.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Conferência de 06/12/2026 (byte-a-byte)**: entregue por outro trabalho, sem depender deste:
  - banco: `supabase/migrations/20261011000020_talkx_templates_channel_media_archive.sql` — `channel` (com `CHECK channel = 'whatsapp'`), `icon` (≤16 chars), `interactive`, `media_file_name`, `media_size_bytes`, `media_width`, `media_height` e `archived_at`, todas em `talkx_templates` e idempotentes;
  - UI: `src/components/talkx/TalkXMediaDropzone.tsx` (arquivo/mídia), `TalkXTemplateEditor.tsx` (canal/ícone/interativo) e `src/components/talkx/templateActionsMenu.ts` (arquivar);
  - testes: `TalkXTemplateEditor.uploadMidia.test.tsx`, `TalkXMediaDropzone.test.tsx`, `TalkXTemplates.acoesTemplate.test.tsx`.
- **Planejado**: Migration aditiva
- **Existe hoje** (evidência da auditoria): Mídia por URL legada
- **Falta**: Migration
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Bloqueia upload/botões

## Dependências

X061, X063

## Critério de aceite

- Migration aditiva
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).