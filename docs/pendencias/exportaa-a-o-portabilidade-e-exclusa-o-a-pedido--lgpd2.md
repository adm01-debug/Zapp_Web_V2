# LGPD-2 — Exportação/portabilidade e exclusão a pedido do titular

- **Estado**: NÃO IMPLEMENTADO (reverificado 12/12/2026 — confirmado)
- **Prioridade**: P1
- **Anexo**: 07 · **Seção**: 3.8 LGPD, backup, observabilidade e segurança operacional

## Descrição e origem

Exportação/portabilidade e exclusão a pedido do titular.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.8 LGPD, backup, observabilidade e segurança operacional).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Função de exportação + SLA 15 dias
- **Existe hoje** (evidência da auditoria): nada no src/edges (grep vazio)
- **Falta**: Implementar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Não há como atender pedido do titular no prazo

## Dependências

Nenhuma registrada.

## Critério de aceite

- Função de exportação + SLA 15 dias
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reverificação 12/12/2026

Confirmado por evidência negativa explícita, não por ausência de busca:

- `supabase/functions` não tem nenhuma função de LGPD/exportação (`ls | grep -i "lgpd|export|titular"`: zero).
- `grep` por `portabilidade`, `direito_do_titular` e `exportar_dados` em `supabase/functions` e `supabase/migrations`: zero resultados.
- O que existe é retenção automática por prazo (LGPD-1, `supabase/migrations/20261204200000_lgpd1_gatilho_aceita_expurgo.sql`, anonimização com tombstone), que **não** atende pedido de titular.

**Falta**: função que exporte os dados de um contato (JSON), caminho de exclusão a pedido e trilha de auditoria com SLA de 15 dias.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: NÃO IMPLEMENTADO
<!-- origem 3871 --> - **Estado**: PARCIAL (12/12/2026 — implementado no código; aguarda a migration em produção)
<!-- origem 3871 --> - Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
<!-- origem 3871 --> ## Reverificação 12/12/2026
<!-- origem 3871 --> Implementado nesta rodada, ponta a ponta:
<!-- origem 3871 --> - Migration `supabase/migrations/20261212180000_lgpd2_portabilidade_e_exclusao_a_pedido.sql`
<!-- origem 3871 -->   - tabela `contact_data_subject_requests` (pedido, prazo `due_at` de 15 dias, autor, decisão, trilha) com RLS de leitura só para gestão;
<!-- origem 3871 -->   - `export_contact_data(p_contact_id)` — portabilidade em JSON (dados pessoais, notas e até 2.000 mensagens);
<!-- origem 3871 -->   - `request_contact_erasure(p_contact_id, p_reason)` — registra o pedido **sem apagar nada**;
<!-- origem 3871 -->   - `process_contact_data_subject_request(p_request_id, p_decision, p_decision_notes)` — gestor decide; `completed` anonimiza contato e mensagens no mesmo formato do expurgo por prazo da LGPD-1 (preserva FKs, histórico e contadores);
<!-- origem 3871 -->   - tudo auditado em `audit_logs` (`lgpd.export`, `lgpd.erasure_requested`, `lgpd.erasure_completed`, `lgpd.erasure_rejected`).
<!-- origem 3871 --> - Serviço `src/lib/lgpd/dataSubjectRequests.ts` (cast confinado porque `types.ts` só conhece a tabela depois da migration aplicada).
<!-- origem 3871 --> - Hook `src/hooks/crm/useDataSubjectRequests.ts`.
<!-- origem 3871 --> - Tela `src/components/inbox/contact-details/DataSubjectRequestsSection.tsx`, montada em `ContactDetails.tsx:178` com o valor `lgpd` em `sidebarSections.ts` (recolhida por padrão e fora de `DEFAULT_OPEN_SECTIONS`).
<!-- origem 3871 --> - Testes `src/lib/lgpd/__tests__/dataSubjectRequests.test.ts` (5 casos: chamada do RPC, erro propagado, motivo da exclusão, decisão e filtro por contato).
<!-- origem 3871 --> **Falta**: aplicar a migration em produção (DDL — regra 8: PR aberta aguardando o dono).
