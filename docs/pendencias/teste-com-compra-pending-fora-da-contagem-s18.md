# S18 — Teste com compra pending fora da contagem

- **Estado**: ✅ IMPLEMENTADO (13/12/2026)
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.4 SalesView + Journey 50 (02/10)

## Descrição e origem

Teste com compra pending fora da contagem.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.4 SalesView + Journey 50 (02/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Contrato completo
- **Existe hoje** (evidência da auditoria): idem
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Conferência de 13/12/2026 (fechado)

A contagem já filtrava `status === 'open'` em `src/hooks/crm/useContactCrm360.ts:73`
(`openDeals`), e `resumo.emAberto` deriva de `openDeals.length` — o buraco era só a
ausência de um caso que exercitasse o filtro com `pending`.

Caso adicionado em `src/hooks/crm/__tests__/useContactCrm360.test.ts` ("S18: deal com
status pending não infla propostas nem emAberto"): 1 deal `pending` de R$ 5.000 →
`resumo {propostas: 0, emAberto: 0}`, `pipeline.propostas {total: 0, count: 0}`,
`currentDeal` e `currentStage` nulos.

**Prova de que morde**: trocando o filtro para `status !== 'lost'` o caso reprova
(`expected { propostas: 1, emAberto: 1 } to deeply equal { propostas: 0, emAberto: 0 }`);
restaurado `=== 'open'`, verde 5/5. Suíte relacionada verde: `useContactCrm360` (5) +
`SalesViewTab` (5) + `JourneyExportacao` (7) = 17/17.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Contrato completo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
