# CT-004 — Fixtures Singu canônicas

- **Estado**: ENTREGUE
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)

## Descrição e origem

Fixtures Singu canônicas.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Fixtures completo/incompleto/longo
- **Existe hoje** (evidência da auditoria): amostra em src/services/crm/singu-adapter.mock.ts:8-40 ("fixtures canônicas chegam no CT-004")
- **Falta**: Fixtures definitivas
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Conferencia de 13/12/2026

- **Fixtures definitivas j? existem**: `src/services/crm/singu-adapter.mock.ts` traz os tr?s casos do plano ? `fixture-singu-completo` (15 campos do contrato), `fixture-singu-incompleto` (s? `empresa`) e `fixture-singu-longo` (valores no pior caso de corte visual).
- **Cobertura adicionada**: `src/services/crm/__tests__/singu-adapter.test.ts` passa a asserir os tr?s casos; antes o teste s? comparava o mock com ele mesmo.
- **Verificado**: 12/12 passed em `singu-adapter.test.ts` (21/21 junto com `tags.test.ts`).

## Camadas afetadas

integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

CT-002

## Critério de aceite

- Fixtures completo/incompleto/longo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).