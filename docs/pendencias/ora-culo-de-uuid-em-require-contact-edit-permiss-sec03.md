# SEC-03 — Oráculo de UUID em require_contact_edit_permission e can_delete_contacts

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR <a abrir>
  - Banco: já estava feito e aplicado ao vivo (`supabase/migrations/20261009055051_sec_rls_02_03_oraculo_uuid_contato.sql` — predicado de alcance no WHERE de `can_delete_contacts`, sem linha para contato fora do alcance).
  - Front (este PR): `src/hooks/crm/useContactsSearch.ts` passa a tratar id ausente numa resposta bem-sucedida como `can_delete=false`, então "Excluir" e "Alterar tipo" em massa deixam de aparecer/habilitar para contato visível sem permissão de edição. Erro da RPC continua deixando `undefined` (item visível, banco recusa no clique).
  - `require_contact_edit_permission` (erro único) foi corrigido na mesma migration (linha 155); nenhuma mudança de SQL neste PR.
- **Prioridade**: P1
- **Anexo**: 04 · **Seção**: 3.11 Auditorias Y14 (a11y), Y24 (RLS) e W4 (performance) — sem correção versionada

## Descrição e origem

Oráculo de UUID em require_contact_edit_permission e can_delete_contacts.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.11 Auditorias Y14 (a11y), Y24 (RLS) e W4 (performance) — sem correção versionada).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Erro único / sem linha
- **Existe hoje** (evidência da auditoria): últimas definições 20260930090000 e 20260930370000 (antes da auditoria)
- **Falta**: Migration
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

RLS/permissões, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Enumeração de contatos de terceiros

## Dependências

idem

## Critério de aceite

- Erro único / sem linha
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR <a abrir>
