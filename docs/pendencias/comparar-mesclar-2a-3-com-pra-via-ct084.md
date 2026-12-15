# CT-084 — Comparar/mesclar 2–3 com prévia

- **Estado**: ENTREGUE
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)

## Descrição e origem

Comparar/mesclar 2–3 com prévia.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Limite 3
- **Existe hoje** (evidência da auditoria): Comparar e mesclar campo a campo existem (ContactMergeDialog.tsx:74-85), sem limite
- **Falta**: nada — limite de 3 aplicado em comparar e mesclar, com guarda no botão.
- **Verificação byte-a-byte**: feita em 12/12/2026 — teto de 3 aplicado nos dois fluxos: ContactCompareDialog.tsx:57 corta em MAX_CONTATOS_COMPARACAO e ContactMergeDialog.tsx:73 recusa fora de 2..MAX_CONTATOS_MESCLAGEM (constantes em contactSelectionLimits.ts:2-3), com o botão Mesclar desabilitado acima de 3 em ContactToolbar.tsx:202. A prévia campo a campo já existia. Testes: ContactToolbar.test.tsx (8 verdes) + 484 verdes em src/components/contacts; tsc limpo; lint novas=0.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Mesclar é irreversível (DELETE físico)

## Dependências

Nenhuma registrada.

## Critério de aceite

- Limite 3
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

- 12/12/2026 — feita em 12/12/2026 — teto de 3 aplicado nos dois fluxos: ContactCompareDialog.tsx:57 corta em MAX_CONTATOS_COMPARACAO e ContactMergeDialog.tsx:73 recusa fora de 2..MAX_CONTATOS_MESCLAGEM (constantes em contactSelectionLimits.ts:2-3), com o botão Mesclar desabilitado acima de 3 em ContactToolbar.tsx:202. A prévia campo a campo já existia. Testes: ContactToolbar.test.tsx (8 verdes) + 484 verdes em src/components/contacts; tsc limpo; lint novas=0.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3844 --> - **Falta**: Limite 3
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
