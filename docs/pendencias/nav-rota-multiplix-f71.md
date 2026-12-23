# F71 — Nav + rota /multiplix

- **Estado**: ENTREGUE em 13/12/2026
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

Nav + rota /multiplix.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Rota além de ?view=
- **Existe hoje** (evidência da auditoria): Nav por permissão (navigation.service.ts:60); sem rota /multiplix
- **Falta**: Rota
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Implementação — 13/12/2026

- **Gap da auditoria (12/10)**: "Nav por permissão (navigation.service.ts:60); sem rota /multiplix" — o link direto para o Multiplix não abria.
- **Hoje**: `src/routes/AppRoutes.tsx:185` tem a rota `/multiplix`, que normaliza o endereço curto para o canônico `/?view=multiplix` com `replace` (não empilha histórico, o "voltar" não fica preso no redirect).
- **Teste que prova**: `src/routes/__tests__/AppRoutes.multiplixCurta.test.tsx:40-56` — abre `/multiplix` e confere `?view=multiplix` no endereço, e que a URL canônica não é reescrita.

## Camadas afetadas

banco, RLS/permissões

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Link direto não funciona

## Dependências

Nenhuma registrada.

## Critério de aceite

- Rota além de ?view=
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3963 --> - **Estado**: PARCIAL
<!-- origem 4062 --> - **Planejado**: Rota além de éview=
<!-- origem 4062 --> - Rota além de éview=
