# E-07 — Cobertura além de src/lib e src/services

- **Estado**: PARCIAL — pendente de decisao de gate (pisos de cobertura)
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 3.10 Engenharia (100 etapas Cline, REFACTORING_REPORT, ADRs, audit_report)

## Descrição e origem

Cobertura além de src/lib e src/services.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.10 Engenharia (100 etapas Cline, REFACTORING_REPORT, ADRs, audit_report)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: etapa 025; issue #376
- **Existe hoje** (evidência da auditoria): Pisos globais 36/35/43/31 + módulo do mapa (vitest.config.ts:30-44)
- **Falta**: incluir hooks/componentes/Edges
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Telas críticas sem rede de segurança

## Dependências

Nenhuma registrada.

## Critério de aceite

- etapa 025; issue #376
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 14/12/2026

Conferido em 14/12/2026: o `include` de cobertura (`vitest.config.ts:25-34`) cobre `src/lib`,
`src/services`, `src/components/inbox/location-picker`, `src/components/contacts/ContactForm.tsx` e
`src/components/catalog/**` — ainda NAO cobre `src/hooks/**`, `src/components/**` em geral nem as
Edge Functions. O "Falta" do card continua verdadeiro.

Nao ampliado nesta rodada de proposito: os pisos globais (`vitest.config.ts:37-41`: lines 36,
statements 35, functions 43, branches 31) sao medidos sobre o `include`; acrescentar hooks e
componentes sem medir antes derrubaria a porcentagem global e reprovaria o CI de todas as PRs —
o mesmo tipo de trava do piso tipografico. Ampliar exige medir, fixar pisos novos e alterar gate
compartilhado: decisao do dono.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
