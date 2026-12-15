# X061 — Bucket privado talkx-media

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO (29/11/2026)
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)

## Descrição e origem

Bucket privado talkx-media.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Bucket 16 MB + policies + colunas
- **Existe hoje** (evidência da auditoria): Nenhuma migration cria o bucket; código já o usa: talkx-send/process-recipient.ts:39-42, expurgo 20261003232707:1260, front useTalkXMediaUpload.ts:25
- **Falta**: Migration do bucket
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Upload de mídia impossível; telas prontas ficam desligadas

## Dependências

Nenhuma registrada.

## Critério de aceite

- Bucket 16 MB + policies + colunas
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Implementado (29/11/2026)

**Causa real.** O motor do Talk X já usava o bucket em todo lugar —
`talkx-send/process-recipient.ts:41-44` (`TALKX_MEDIA_BUCKETS`), a assinatura de
URL privada (X062) e o expurgo de órfãos (`talkx-storage-purge`) — e a tela
enviava o arquivo direto (`src/components/talkx/useTalkXMediaUpload.ts:28`,
`TALKX_MEDIA_BUCKET`). Mas **nenhuma migration criava o bucket**: em qualquer
ambiente restaurado pela cadeia de migrations, anexar mídia no Talk X falhava com
"Bucket not found".

**Banco** — `supabase/migrations/20261129173000_x061_bucket_talkx_media.sql`:

- bucket `talkx-media` privado (`public = false`), 16 MB (16 777 216 bytes, o
  mesmo `TALKX_MEDIA_MAX_BYTES` da tela) e lista fechada de 10 tipos MIME,
  idêntica a `TALKX_MEDIA_MIME_TYPES` (conferência programática: zero tipos
  faltando).
- 4 policies em `storage.objects` para `authenticated`, todas restritas ao
  prefixo `<uid>/` do contrato de `talkxMediaObjectPath`:
  `talkx_media_insert_proprio_prefixo`,
  `talkx_media_update_proprio_prefixo`,
  `talkx_media_select_proprio_ou_admin`,
  `talkx_media_delete_proprio_ou_admin` (esta também libera admin/supervisor).
- `ON CONFLICT (id) DO UPDATE` mantém o ambiente onde o bucket foi criado à mão.
- Leitura para envio **não** depende de policy: X062 usa `createSignedUrl` com
  service role, que ignora RLS.

**Validação real**

- Postgres 16 (docker): schema `storage` + `foldername` stubados; migration
  aplicada e reaplicada; bucket com `public=false`, limite 16 777 216 e 10 MIME;
  as 4 policies criadas para `authenticated`; `foldername` confere o prefixo
  (uuid no primeiro segmento, NULL na raiz).
- `bash scripts/db-audit/replay-local.sh` → **REPLAY=verde** (1153 ok, 0
  inesperadas).

**Não verificado**: migration não aplicada em produção (`db push` pendente).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO (29/11/2026)
<!-- origem 4080 --> **Conferido em produção (14/12/2026):** o `db push` já ocorreu — `storage.buckets` tem
<!-- origem 4080 --> `talkx-media` com `public = false` e `file_size_limit = 16777216` (16 MiB). A pendência de
<!-- origem 4080 --> migration deste card era falsa.
