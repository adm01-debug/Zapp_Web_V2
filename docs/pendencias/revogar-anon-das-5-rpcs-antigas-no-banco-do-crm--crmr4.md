# CRM-R4 — Revogar anon das 5 RPCs antigas no banco do CRM, rotacionar anon key, remover VITE_CLIENTES_

- **Estado**: ✅ ENTREGUE (verificado em 07/12/2026) — a exposição não existe mais

- **Prova medida contra `pgxfvjmuubtbowutlide.supabase.co` com a chave publishable (anon)
  pública, em 07/12/2026**:
  | RPC | Resposta para anon |
  |---|---|
  | `get_companies_by_phones_batch` | `HTTP 401 · 42501 permission denied` |
  | `get_contact_360_by_phone` | `HTTP 401 · 42501 permission denied` |
  | `get_contact_intelligence_by_phone` | `HTTP 401 · 42501 permission denied` |
  | `search_contacts_advanced` | `HTTP 404 PGRST202` — **não existe mais** |
  | `sync_interaction_from_zapp` | `HTTP 404 PGRST202` — **não existe mais** |
- Ou seja: o GRANT para `anon` foi revogado nas 3 que sobreviveram, e as 2 de escrita/leitura
  avançada nem existem no banco do CRM. **Nenhum portador da anon key lê empresas ou
  clientes por essas funções.**
- `VITE_CLIENTES_`: **0 ocorrências** em `src/`, scripts e `.env*` — nada exposto no bundle.
- O que continua fora do meu alcance: **rotacionar a anon key** do projeto CRM. A chave
  publishable é feita para ser pública por design; rotacionar só faz sentido junto com o app do
  CRM externo, que não é este repositório. Fica como ação de painel do dono, não bloqueia o item
  porque a chave pública sem GRANT não abre nada.
- **Prioridade**: P0
- **Anexo**: 04 · **Seção**: 3.6 CRM externo (Singu) — integração, sincronização e segurança

## Descrição e origem

Revogar anon das 5 RPCs antigas no banco do CRM, rotacionar anon key, remover VITE_CLIENTES_.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.6 CRM externo (Singu) — integração, sincronização e segurança).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): BLOQUEADO.
- **Planejado**: Fechar exposição
- **Existe hoje** (evidência da auditoria): docs/crm-external-grants.md "GATE C — pendente"; nenhuma prova de revogação
- **Falta**: Primeiro conferir o corpo das 5 funções (checagens auth.jwt()/auth.role()), que está no banco do CRM e não foi lido; depois revogar no pgxfvjmuubtbowutlide
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Se as funções não tiverem checagem interna, qualquer portador da anon key pública lê ~57k empresas/48k clientes (exposição não confirmada)

## Dependências

Admin do CRM externo

## Critério de aceite

- Fechar exposição
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).