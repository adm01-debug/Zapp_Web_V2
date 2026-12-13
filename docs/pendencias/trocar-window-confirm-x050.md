# X050 — Trocar window.confirm

- **Estado**: PARCIAL
- **Em andamento**: PR #3863 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)

## Descrição e origem

Trocar window.confirm.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Nenhum diálogo nativo
- **Existe hoje** (evidência da auditoria): TalkXTemplateEditor.tsx:124,200,271,356 ainda usam window.confirm/confirm
- **Falta**: Trocar pelo kit
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Diálogo do navegador, sem padrão

## Dependências

X049

## Critério de aceite

- Nenhum diálogo nativo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).