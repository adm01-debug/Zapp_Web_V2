# SL-200 — Card de produto dentro da mensagem

- **Estado**: IMPLEMENTADO (2026-12-22) — mesmo trabalho do FID-45, ver bloco no fim do arquivo
- **Prioridade**: P3
- **Anexo**: 06 · **Seção**: 3.8 Inbox 360, Fidelidade Carvão, Coluna/Header

## Descrição e origem

Card de produto dentro da mensagem.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.8 Inbox 360, Fidelidade Carvão, Coluna/Header).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Componente de produto no balão
- **Existe hoje** (evidência da auditoria): nenhum ProductCard em src/components/inbox
- **Falta**: Implementar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Vendedor não vê produto enviado como cartão

## Dependências

catálogo

## Critério de aceite

- Componente de produto no balão
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Implementado (verificado em 2026-12-22)

- **Contrato**: `src/lib/productCard.ts` — chave `product_card` em `messages.media_meta` (`productId`, `name`, `sku`, `variantLabel`, `salePrice`, `imageUrl`, `catalog`). Sem migration: `media_meta` é Json livre e as guards de imutabilidade não barram a coluna.
- **UI**: `src/components/inbox/chat/ProductMessageCard.tsx` — thumb 56px, nome, variante/SKU, preço (`formatBRL`, ausente = "Preço a confirmar") e clique que abre `ProductDetailDialog` sob demanda via `useExternalProduct(id, { enabled: aberto })` (nenhum fetch no render dos balões).
- **Render**: `src/components/inbox/chat/MessageBubble.tsx` — o cartão é renderizado logo após mídia/imagem e antes da condicional de texto, valendo para mensagem só-texto, imagem sem legenda e imagem com caption.
- **Persistência**: `src/services/catalog-product-card.service.ts` — `attachProductCardToMessage` faz merge em `media_meta` preservando as demais chaves (`outbound_delivery_payload` etc.), detecta RLS/linha inexistente via `.select('id')` e é fail-soft (log + `false`).
- **Envio real**: ligado aos dois fluxos — individual (`useSendProduct.ts`, `SendProductDialog.tsx`) e lote (`CatalogBulkSendDialog.tsx`), sempre à primeira mensagem enviada do produto.
- **Testes**: `MessageBubble.productCard.test.tsx` (6), `catalog-product-card.service.test.ts` (4), `useSendProduct.test.tsx` (+3), `CatalogBulkSendDialog.bulkOutcome.test.tsx` (+1) — todos passando; suíte completa `src/components/inbox/chat/__tests__` 462 passed; `tsc --noEmit` 0 erros; eslint sem novo erro (2 avisos/erro herdados: warning de import do supabase em `MessageBubble.tsx:24` e `no-secret-compare` em `SendProductDialog.tsx:257`, ambos pré-existentes).
- **Não verificado em execução real**: entrega do evento de UPDATE de `messages` pelo Realtime para a tela já aberta atualizar o cartão sem refetch.