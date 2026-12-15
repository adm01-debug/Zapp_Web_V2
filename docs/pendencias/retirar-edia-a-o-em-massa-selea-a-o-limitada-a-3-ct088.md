# CT-088 — Retirar edição em massa; seleção limitada a 3

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 04 · **Seção**: 3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)

## Descrição e origem

Retirar edição em massa; seleção limitada a 3.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Decisão do dono
- **Existe hoje** (evidência da auditoria): Edição em massa (tags/atribuir/tipo) ainda existe em BulkActionsBar.tsx
- **Falta**: Remover (reverificado 10/12/2026 — confirmado NÃO IMPLEMENTADO: BulkActionsBar.tsx continua com tag/atribuir/tipo/excluir em massa, sem limite de 3, testado por 3 suites dedicadas. O próprio item diz "Contraria decisão 'nada de edição em massa'" — decisão do dono sobre qual comportamento prevalece (remover tudo? manter algumas ações? limitar a 3?) antes de qualquer diff. Duplicata de CT-089.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Contraria decisão "nada de edição em massa"

## Dependências

Nenhuma registrada.

## Critério de aceite

- Decisão do dono
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Falta**: Remover (reverificado 10/12/2026 — confirmado NÃO IMPLEMENTADO: BulkActionsBar.tsx continua com tag/atribuir/tipo/excluir em massa, sem limite de 3, testado por 3 suites dedicadas. O próprio item diz "Contraria decisão 'nada de edição em massa'" — decisão do dono sobre qual comportamento prevalece (remover tudoé manter algumas açõesó limitar a 3é) antes de qualquer diff. Duplicata de CT-089.)  <!-- r4062 -->
