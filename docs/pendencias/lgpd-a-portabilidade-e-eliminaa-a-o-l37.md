# L-37 — LGPD — portabilidade e eliminação

- **Estado**: PARCIAL — corrigido na PR #3871 (aguarda merge; DDL/exclusão de dado = dono)
- **Prioridade**: P2
- **Anexo**: 08 · **Seção**: 3.8 Segurança, LGPD e IA

## Descrição e origem

LGPD — portabilidade e eliminação.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.8 Segurança, LGPD e IA).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: FORGOTTEN #7, CSF 41
- **Existe hoje** (evidência da auditoria): Exportação bloqueada (src/components/compliance/LGPDComplianceView.tsx:22); pedido de exclusão vira só log_audit_event (:35-49) "um administrador irá processar" — não há fila/tela que processe gdpr_deletion_request
- **Falta**: fila de atendimento + execução da eliminação (reverificado 10/12/2026 — confirmado NÃO IMPLEMENTADO: handleExportData só mostra toast de erro, handleDeleteRequest só grava log de auditoria (nenhuma eliminação real). 0 pedidos pendentes em produção hoje, mas o mecanismo de atendimento não existe. Exige decidir escopo de dados pessoais a exportar/apagar sem vazar dado de terceiros, exclusão física vs anonimização, exceções de retenção legal — o próprio doc já lista "Dependências: jurídico". Item-gêmeo LGPD-2 (mesma lacuna, P1).)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Risco de descumprir prazo legal de 15/30 dias

## Dependências

jurídico

## Critério de aceite

- FORGOTTEN #7, CSF 41
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Encaminhamento (13/12/2026)

A lacuna tem implementação pronta na PR **#3871** (`feat(lgpd): portabilidade e exclusão a pedido do
titular`), que é o item-gêmeo LGPD-2: `supabase/migrations/20261212180000_lgpd2_portabilidade_e_exclusao_a_pedido.sql`,
`src/lib/lgpd/dataSubjectRequests.ts`, `src/hooks/crm/useDataSubjectRequests.ts`,
`DataSubjectRequestsSection.tsx` ligado no `ContactDetails` e teste em
`src/lib/lgpd/__tests__/dataSubjectRequests.test.ts`. Não implementar de novo: acompanhar #3871.

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: PARCIAL — corrigido na PR #3871 (aguarda merge; DDL/exclusão de dado = dono)
## Encaminhamento (13/12/2026)
A lacuna tem implementação pronta na PR **#3871** (`feat(lgpd): portabilidade e exclusão a pedido do
titular`), que é o item-gêmeo LGPD-2: `supabase/migrations/20261212180000_lgpd2_portabilidade_e_exclusao_a_pedido.sql`,
`src/lib/lgpd/dataSubjectRequests.ts`, `src/hooks/crm/useDataSubjectRequests.ts`,
`DataSubjectRequestsSection.tsx` ligado no `ContactDetails` e teste em
`src/lib/lgpd/__tests__/dataSubjectRequests.test.ts`. Não implementar de novo: acompanhar #3871.
