# LGPD-2 — Exportação/portabilidade e exclusão a pedido do titular

<<<<<<< HEAD
- **Estado**: NÃO IMPLEMENTADO (reverificado 12/12/2026 — confirmado)
=======
- **Estado**: IMPLEMENTADO (reverificado em 15/12/2026 — migration provada em produção com ROLLBACK; falta só aplicar o DDL, regra 8)
>>>>>>> f83c1fb3286 (feat(lgpd): direitos do titular (LGPD-2) — fila, portabilidade e eliminação a pedido)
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

<<<<<<< HEAD
## Reverificação 12/12/2026

Confirmado por evidência negativa explícita, não por ausência de busca:

- `supabase/functions` não tem nenhuma função de LGPD/exportação (`ls | grep -i "lgpd|export|titular"`: zero).
- `grep` por `portabilidade`, `direito_do_titular` e `exportar_dados` em `supabase/functions` e `supabase/migrations`: zero resultados.
- O que existe é retenção automática por prazo (LGPD-1, `supabase/migrations/20261204200000_lgpd1_gatilho_aceita_expurgo.sql`, anonimização com tombstone), que **não** atende pedido de titular.

**Falta**: função que exporte os dados de um contato (JSON), caminho de exclusão a pedido e trilha de auditoria com SLA de 15 dias.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: NÃO IMPLEMENTADO
=======
## Conferência de 15/12/2026 (banco de produção)

Trabalho do agente da PR #3871 adotado, auditado linha a linha e corrigido. A migration
`20261215233000_lgpd2_direitos_titular.sql` foi **executada inteira dentro de uma transação com
`ROLLBACK`** no projeto de produção (`tnnnlkbymytvtqngbbqh`) e o fluxo completo passou:

| # | Passo | Resultado |
|---|---|---|
| 1 | pedido criado (`request_contact_erasure`) | linha em `contact_data_subject_requests`, `status=pending` |
| 2 | prazo legal | `due_at - requested_at = 15 days` |
| 3 | exportação (`export_contact_data`) | JSON com `LGPD art. 18, II (portabilidade)` — dados pessoais, notas e mensagens |
| 4 | decisão `completed` (`process_contact_data_subject_request`) | `{"status":"completed","notes_deleted":0,"messages_anonymized":1}` |
| 5 | contato anonimizado | nome `Contato anonimizado`, telefone `anon-<uuid>`, e-mail nulo, `anonymized_at` preenchido |
| 6 | mensagens anonimizadas | texto original substituído pelo tombstone, `anonymized_at` preenchido, linha preservada (FK/contadores intactos) |
| 7 | pedido fechado | `status=completed`, `decided_at`/`decided_by` preenchidos |
| 8 | trilha de auditoria | `lgpd.erasure_requested`, `lgpd.export`, `lgpd.erasure_completed` em `audit_logs` |
| 9 | gatilho de imutabilidade | `edicao_arbitraria = bloqueada`; `tombstone_lgpd2 = permitido` → sem regressão de segurança |

**3 defeitos do código original, provados em produção e corrigidos:**

1. `42804` — `audit_logs.entity_id` é `uuid`, e o código original passava `p_contact_id::text`; **toda** chamada das RPCs estourava. Corrigido para `uuid` puro.
2. `42501 message_content_edit_requires_rpc` — o gatilho `guard_message_immutable_columns` só isentava o tombstone da LGPD-1; o tombstone novo era recusado e a anonimização das mensagens falhava. A migration agora faz `CREATE OR REPLACE` do gatilho isentando os **dois** tombstones (sempre exigindo `OLD.anonymized_at IS NULL AND NEW.anonymized_at IS NOT NULL`).
3. `428C9` — `contacts.phone_search_digits` é **coluna gerada**; o `SET phone_search_digits = NULL` derrubava o UPDATE do contato. Removido (a coluna se recalcula).

**Permissão na UI:** a seção do painel do contato liberava só `isAdmin`, mas o banco autoriza
`is_admin_or_supervisor` — supervisor via "sem permissão" para o que pode fazer. Corrigido para `isAdmin || isSupervisor`.

**Fora deste item (registrado, não escondido):** `src/components/compliance/LGPDComplianceView.tsx`
é a tela de autoatendimento do **colaborador logado** (não do contato/titular): o botão de exportar segue
bloqueado e o de exclusão grava só `log_audit_event('gdpr_deletion_request')`. Precisa de fila própria
para titular-pessoa-física interna — escopo diferente desta tabela (`contact_id`).
>>>>>>> f83c1fb3286 (feat(lgpd): direitos do titular (LGPD-2) — fila, portabilidade e eliminação a pedido)
