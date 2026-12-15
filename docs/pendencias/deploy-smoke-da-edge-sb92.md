# SB-92 — Deploy/smoke da edge

- **Estado**: PARCIAL
- **Prioridade**: P2
- **Anexo**: 04 · **Seção**: 3.3 Sidebar "Detalhes do Contato" em 3 seções (02/10)

## Descrição e origem

Deploy/smoke da edge.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.3 Sidebar "Detalhes do Contato" em 3 seções (02/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Smoke autenticado
- **Existe hoje** (evidência da auditoria): Código mergeado
- **Falta**: Smoke em produção (reverificado 10/12/2026 — o smoke que roda hoje no CI (`scripts/edge-deploy/smoke-functions.mjs`) só testa OPTIONS/CORS/POST-anônimo-401, não exercita `lookup:'sidebar'` com contato real. Não dá para rodar nesta sessão: `requireAuth` exige Bearer JWT de usuário real via sessão autenticada de produção, que esta sessão não tem; a RPC `get_contact_sidebar_by_phone` vive no banco externo do CRM/Singu, cujo MCP exige autenticação que esta sessão também não tem.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Smoke autenticado
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).