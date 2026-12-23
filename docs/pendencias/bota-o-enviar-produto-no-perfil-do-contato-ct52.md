# CT-52 — Botão "Enviar produto" no perfil do contato

- **Estado**: ENTREGUE — botão com `presetContact` e evento gravado com `contact_id`
- **Prioridade**: P3
- **Anexo**: 05 · **Seção**: 3.3 Catálogo — Finalização (CT-01..CT-100)

## Descrição e origem

Botão "Enviar produto" no perfil do contato.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.3 Catálogo — Finalização (CT-01..CT-100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: Botão + evento com contact_id
- **Existe hoje** (evidência da auditoria): Botão implementado (src/components/contacts/ContactDetailPanel.tsx:304-329); checkbox ainda aberto
- **Falta**: nada
- **Verificação byte-a-byte**: conferido em 13/12/2026 — `ContactDetailPanel.tsx:683-716`: botão "Enviar produto" abre `ExternalProductCatalog` com `presetContact={{id,name,phone,avatar_url}}` do contato do painel; sem WhatsApp fica desabilitado com motivo no `title`. `logCatalogSendEvent` (`useCatalogContactSearch.ts:98-120`) grava `catalog_send_events` com `contact_id`; chamado por `useSendProduct.ts:219` e `CatalogBulkSendDialog.tsx:84`. Em produção: 2 eventos, **2 com `contact_id`** preenchido (query `select count(*), count(contact_id) from catalog_send_events`).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

CT-10

## Critério de aceite

- Botão + evento com contact_id
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conclusão da conferência (13/12/2026)

O checkbox estava aberto por falta de "prova com envio real". A prova existe no banco: os 2 eventos de
envio do catálogo têm `contact_id` preenchido, ou seja, o caminho perfil → catálogo → envio grava o
contato certo. Coberto por `src/components/contacts/__tests__/CT51_52_sendProduct.test.tsx`.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: DIVERGENTE
<!-- origem 3844 --> - **Falta**: Prova com envio real
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3963 --> - **Estado**: DIVERGENTE
<!-- origem 3963 --> - **Falta**: Prova com envio real
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
