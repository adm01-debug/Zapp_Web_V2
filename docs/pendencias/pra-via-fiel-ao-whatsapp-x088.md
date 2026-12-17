# X088 — Prévia fiel ao WhatsApp

- **Estado**: ✅ IMPLEMENTADO (14/12/2026)
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)

## Descrição e origem

Prévia fiel ao WhatsApp.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Mídia, interativo, tela cheia
- **Existe hoje** (evidência da auditoria): kit/preview.tsx
- **Falta**: Componente completo
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X083

## Critério de aceite

- Mídia, interativo, tela cheia
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Verifica??o ? 14/12/2026

Crit?rio de aceite cumprido e conferido no c?digo de `origin/main`:

- `src/components/talkx/TalkXMessagePreview.tsx` (475 linhas) ? o renderizador ?nico: cabe?alho "Online" (`:314-321`), bolha pr?pria para m?dia com `data-testid="talkx-preview-media-bubble"` (`:332`), texto em bolha `bg-whatsapp/10` com hora.
- Dois usos no MESMO renderizador: "bolha" (cart?o de galeria/wizard/tela Agendada) e "moldura" (editor) ? `:356` e uso no `TalkXTemplateEditor.tsx:519`.
- URL de m?dia resolvida por `useTalkXMediaUrl` (`:32`), n?o por URL fixa.
- Vari?veis/al?neas compartilhadas com o envio real por `src/components/talkx/talkxInteractive.ts:10` (X096/X088/X064 usam a mesma fun??o).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
