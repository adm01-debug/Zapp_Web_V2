# SEC-02 — Oráculo de UUID em require_contact_edit_permission e can_delete_contacts

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 04 · **Seção**: 3.11 Auditorias Y14 (a11y), Y24 (RLS) e W4 (performance) — sem correção versionada

## Descrição e origem

Oráculo de UUID em require_contact_edit_permission e can_delete_contacts.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.11 Auditorias Y14 (a11y), Y24 (RLS) e W4 (performance) — sem correção versionada).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`NÃO IMPLEMENTADO`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: Migration
- **Prova de hoje**: A migration existe e está aplicada em produção: supabase/migrations/20261009055051_sec_rls_02_03_oraculo_uuid_contato.sql. pg_get_functiondef no banco oficial mostra public.require_contact_edit_permission(p_contact_id uuid) com UM único ponto de recusa — `IF NOT (v_encontrado AND (...)) THEN RAISE EXCEPTION 'contact_not_authorized' USING ERRCODE='42501'` — sem ecoar o uuid e sem distinguir inexistente de fora de alcance (o corpo antigo, que levantava 'contact not found: %', está só como rollback comentado no arquivo da migration, linhas 10-40). public.can_delete_contacts(p_ids uuid[]) traz o predicado de alcance no WHERE (`AND public.can_edit_contact(...)` após `AND c.deleted_at IS NULL`), logo contato fora de alcance não devolve linha. Cruzado com docs/audits/funcionalidades-pendentes-2026-11-28/09-infra-ci-banco-lgpd.md:203.

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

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