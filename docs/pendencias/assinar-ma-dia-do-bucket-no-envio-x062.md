# X062 — Assinar mídia do bucket no envio

- **Estado**: ENTREGUE — IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)

## Descrição e origem

Assinar mídia do bucket no envio.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Referência talkx-media/… + nome do arquivo
- **Existe hoje** (evidência da auditoria): Implementado na edge (process-recipient.ts:57-110)
- **Falta**: Depende do bucket existir
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Idem X061

## Dependências

X061

## Critério de aceite

- Referência talkx-media/… + nome do arquivo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Implementado (2026-12-05)

O upload sobe para `talkx-media`, e o envio (`supabase/functions/talkx-send`) assina o objeto
antes de chamar o provedor. O que faltava não era código, era o bucket ? criado em X061
(`20261204090000_x061_bucket_talkx_media.sql`, mergeado).

- `parseTalkxMediaReference` (process-recipient.ts:74-86): aceita a referência nua
  `talkx-media/<caminho>` e recusa `..`, `\`, `\0` e segmento vazio ? caminho inseguro nunca vira
  objeto assinado.
- `resolveTalkxMediaUrl` (process-recipient.ts:97-113): URL completa de bucket privado também
  é assinada (300 s); a falha de assinatura **sobe** ? nunca se envia a URL crua de um objeto privado.
- `mediaFileNameFromReference` (process-recipient.ts:126-147): para `document`, o provedor recebe o
  nome do último segmento, sem query/fragmento (decodeURIComponent), sem inventar nome fixo.
- Mesmo resolvedor serve o envio de campanha, o envio por destinatário e o `action=test`.

**Verificado**: `deno test` em `supabase/functions/talkx-send/index.test.ts` ? 69 passaram, 0 falharam,
com 9 casos X062 (travessia, `\`, segmento vazio, URL completa, falha do Storage elevando 502 sem POST
ao provedor, e o documento chegando com URL assinada + nome).

## Conferencia de 13/12/2026
Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO
<!-- origem 4062 --> antes de chamar o provedor. O que faltava não era código, era o bucket é criado em X061
<!-- origem 4062 -->   `talkx-media/<caminho>` e recusa `..`, `\`, `\0` e segmento vazio é caminho inseguro nunca vira
<!-- origem 4062 -->   é assinada (300 s); a falha de assinatura **sobe** é nunca se envia a URL crua de um objeto privado.
<!-- origem 4062 --> **Verificado**: `deno test` em `supabase/functions/talkx-send/index.test.ts` é 69 passaram, 0 falharam,
