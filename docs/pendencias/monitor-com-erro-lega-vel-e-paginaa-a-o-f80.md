# F80 — Monitor com erro legível e paginação

- **Estado**: ENTREGUE
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

Monitor com erro legível e paginação.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Sem limit(500)
- **Existe hoje** (evidência da auditoria): Monitor com destinatários (teste 07/10)
- **Falta**: Restante
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Sem limit(500)
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferência byte-a-byte — 06/12/2026

Entregue pelo trabalho anterior; conferido linha a linha agora:

- **Paginação de destinatários** — `supabase/functions/multiplix-dispatch/actions/listing.ts:179-229`
  (`handleRecipientsList`): `count: 'exact'` + `.range(offset, offset + limit - 1)` e
  `meta.total` exato. Nada de `limit(500)` fixo no servidor.
- **Paginação no cliente** — `src/hooks/integrations/useMultiplixDispatches.ts:184-194`
  (`RECIPIENT_LIST_LIMIT = 500` por página, `RECIPIENT_MAX_PAGES = 20` como teto
  contra servidor que ignore `offset`) e `:279` que marca `truncated` no teto.
- **Amostra rotulada, não truncada em silêncio** — `src/components/multiplix/MultiplixMonitor.tsx:614-618`
  ("Mostrando os primeiros N destinatários (amostra do total…)", R2-MOD-022).
- **Erro legível** — `MultiplixMonitor.tsx:52-72` (`DISPATCH_LOAD_ERROR_TEXT` por código
  nomeado da edge + `dispatchLoadErrorText`) e `:611` para a falha de destinatários
  ("a lista abaixo pode estar incompleta").

Produção conferida por REST: endpoint de lista responde 200; não há erro de schema.
