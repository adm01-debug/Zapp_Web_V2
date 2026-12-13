# L-21 — Carrinho de compras e mensagem de pagamento PIX no chat

- **Estado**: IMPLEMENTADO (13/12/2026 — retirado do catálogo in-app)
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 3.6 Contatos, CRM e Catálogo

## Descrição e origem

Carrinho de compras e mensagem de pagamento PIX no chat.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.6 Contatos, CRM e Catálogo).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: CSF 3.14, 13.5–13.7 ✅
- **Existe hoje** (evidência da auditoria): ShoppingCart, useShoppingCart, PaymentMessage removidos; ainda listados na doc in-app (src/components/docs/featuresSectionsData.ts:155)
- **Falta**: nada — anúncio removido; carrinho e PIX não existem no app
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Promessa de e-commerce no chat sem entrega

## Dependências

Nenhuma registrada.

## Critério de aceite

- CSF 3.14, 13.5–13.7 ✅
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Implementado em 13/12/2026

O card dava duas saídas — retirar dos docs ou reimplementar. Retirado do catálogo:
`src/components/docs/featuresSectionsData.ts` anunciava **Mensagem de pagamento** (seção 3, tipos de mensagem WhatsApp) e **Mensagem de pagamento (PIX, status)** (seção 13, catálogo). Não existe `PaymentMessage` nem envio de cobrança no código (`grep` em `src/` e `supabase/functions` = 0 ocorrências).

- a trava do catálogo (`src/components/docs/__tests__/featuresSectionsData.test.ts`) ganhou a asserção negativa dos dois itens;
- "Mensagem de produto no chat" continua — essa existe.
