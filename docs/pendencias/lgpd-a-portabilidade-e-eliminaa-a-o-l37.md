# L-37 — LGPD — portabilidade e eliminação

- **Estado**: PARCIAL — corrigido na PR #3871 (aguarda merge; DDL/exclusão de dado = dono)
- **Estado**: IMPLEMENTADO (reverificado em 15/12/2026 — item-gêmeo do LGPD-2 resolvido junto; resta só aplicar o DDL em produção, regra 8)
<!-- Uniao sem perda: linhas que existiam na PR #3963 e nao estavam no topo. -->
<!-- origem 3963 --> - **Estado**: PARCIAL
<!-- origem 3963 --> - **Em andamento**: PR #3902 (trata deste item; conferir o estado antes de refazer)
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

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3970 --> - **Em andamento**: PR #3902 (trata deste item; conferir o estado antes de refazer)
## Conferência de 15/12/2026

Item-gêmeo de `exportaa-a-o-portabilidade-e-exclusa-o-a-pedido--lgpd2.md`; o mecanismo é o mesmo e foi
provado em produção (transação com `ROLLBACK`). O que a auditoria listava como falta agora existe:

- **fila de atendimento** → `contact_data_subject_requests` (`kind` export|erasure, `status` pending|completed|rejected, `due_at` = 15 dias), lida pela seção "Direitos do titular (LGPD)" no painel do contato;
- **execução da eliminação** → `process_contact_data_subject_request(...)` decide e, em `completed`, anonimiza contato e mensagens preservando FKs, contadores e histórico (física seria impossível: 37 FKs `CASCADE` e 1 `RESTRICT`);
- **exportação** → `export_contact_data(uuid)` devolve JSON de portabilidade (art. 18, II);
- **trilha** → `audit_logs` com `lgpd.erasure_requested`, `lgpd.export`, `lgpd.erasure_completed`.

Escopo de dados pessoais excluídos ficou decidido: dados de contato (nome, telefone, e-mail) + conteúdo das
mensagens + notas; conversas, mídia e gravações permanecem como registro do atendimento sem vínculo
identificável, porque as FKs impedem a exclusão física sem quebrar o histórico dos demais sistemas
(37 CASCADE / 1 RESTRICT em `crm_contact_links`).

**Pendente de aprovação do dono (regra 8):** aplicar `20261215233000_lgpd2_direitos_titular.sql` em produção.
<!-- Uniao sem perda: linhas que existiam na PR #3963 e nao estavam no topo. -->
<!-- origem 3963 --> - **Estado**: PARCIAL
