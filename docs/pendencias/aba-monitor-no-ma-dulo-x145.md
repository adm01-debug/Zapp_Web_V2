# X145 — Aba "Monitor" no módulo

- **Estado**: J? PRONTO
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)

## Descrição e origem

Aba "Monitor" no módulo.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Monitor como aba ? **entregue** em 28/11/2026
- **Existe hoje** (evidência da auditoria): Monitor só como sobreposição (TalkXView.tsx:291-302)
- **Falta**: ?
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X143

## Critério de aceite

- Monitor como aba
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Estado**: Já PRONTO  <!-- r4062 -->
- **Planejado**: Monitor como aba é **entregue** em 28/11/2026  <!-- r4062 -->
- **Falta**: é  <!-- r4062 -->
