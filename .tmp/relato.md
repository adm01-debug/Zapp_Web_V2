Especialista: edgar

## Sensibilidade
- Padrões tocados: `service_role` (cliente admin desta função — JÁ existia antes e
  continua criado só DEPOIS da autorização, nunca ampliado), autorização de papel
  (`is_admin`) e rate limit persistente (`enforceRateLimit`/`consume_rate_limit`).
  Diff: `supabase/functions/migrate-media-storage/` (Edge) + este relato
  (`.tmp/relato.md`).
- Nenhuma proteção afrouxada: o ramo de papel saiu de `is_admin_or_supervisor` para
  `is_admin` (mais restrito). O caso NEGADO é provado: teste (3) — supervisor recebe
  403 sem download e sem consulta; teste (1) — host fora da política é recusado
  SEM nenhuma requisição.
- Nenhuma referência ao banco/endpoint de produção: teste usa host sintético
  (`127.0.0.1`) e `evil.example`; nenhum id de projeto.
- O que muda para quem chama: quem não for ADMIN passa a receber 403 (antes o
  supervisor conseguia rodar); a segunda execução simultânea do mesmo admin recebe
  429; o corpo ganha o campo `ignored`; a `message` de "nada migrado" passou a
  separar arquivo expirado de host recusado. O formato consumido pelo front
  (`success/processed/migrated/failed/details/message`) continua igual.

## O que mudou e por quê
- `supabase/functions/migrate-media-storage/index.ts` — handler exportado
  (`handleMigrateMediaStorage`, `Deno.serve` atrás de `if (import.meta.main)`):
  - **SSRF por host:** o filtro `.or('media_url.like.%mmg.whatsapp.net%')` casava o
    host no meio da URL e o download fazia `fetch(cdnUrl)` cru. Agora cada
    `media_url` é validada por `resolveMediaEgressUrl` com política FECHADA
    (`trustedOrigins: []`, só `mmg.whatsapp.net`/`pps.whatsapp.net`), ANTES da
    rede; o que não casar conta como ignorado e nunca vira requisição. O prefilro
    SQL virou prefixo do host (`https://mmg.whatsapp.net/%`).
  - **Teto de bytes:** o download passou a `downloadMediaWithEgressPolicy` com
    `maxBytes = 25 MB`, `redirect: "manual"` revalidando cada salto (antes era
    `fetch` + `arrayBuffer()` inteiro, sem limite nem validação de redirect).
  - **Papel:** `is_admin` (não `is_admin_or_supervisor`) — supervisor → 403.
  - **Trava de execução:** `enforceRateLimit('migrate-media-storage:run:<admin>', 1,
    5 min)` sobre o contador atômico `consume_rate_limit`; o segundo clique é
    recusado antes de qualquer download.
  - **Auditoria:** grava `audit_logs` (ator, ação `media_migration`, contagens) sem
    URL completa.
- `supabase/functions/migrate-media-storage/__tests__/index.test.ts` (NOVO) — 6
  testes offline que chamam o handler REAL com deps injetadas (caller, supabase,
  fetcher, rate limiter); cobrem os critérios 1 a 5 e a política de host.
- Arquivos no diff (3): `supabase/functions/migrate-media-storage/index.ts`,
  `supabase/functions/migrate-media-storage/__tests__/index.test.ts` e
  `.tmp/relato.md`. Só 1 arquivo é de teste, com 6 casos novos.

## Ramo de erro que mudou (comparação com o anterior)
- Antes: falha na consulta principal chamava `migrateSimple` — uma SEGUNDA consulta
  com o MESMO filtro frouxo e o MESMO `downloadAndUpload` sem validação (duplicava o
  buraco) e, se a principal falhasse por schema, a função ainda respondia 200
  degradada (fail-open).
- Depois: falha na consulta é `errorResponse(..., 500)` (fail-closed) e o caminho de
  download é ÚNICO e validado. Efeito: nenhuma migração passa por um caminho sem
  validação de host; o que antes degradava em silêncio agora falha alto.

## Prova
- vermelho antes: `git stash` do `index.ts` + `deno test .../__tests__/index.test.ts`
  → `Found 10 errors / error: Type checking failed` — o módulo original não exportava
  handler nem política e não era testável; o defeito no código original está em
  `fetch(cdnUrl)` + `arrayBuffer()` (sem host/teto) e `.or('...like.%mmg.whatsapp.net%')`.
- verde depois: `deno test --config scripts/ci/deno.json --frozen --allow-env --allow-read --allow-net=127.0.0.1 supabase/functions/migrate-media-storage/__tests__/index.test.ts`
  → `ok | 6 passed | 0 failed (956ms)`.

## Teste: por que está inline e não em `src/tests`
- O teste é um teste de Edge Function com `Deno.test` (importa
  `https://esm.sh/@supabase/supabase-js` e `_shared/validation.ts`), então ele roda
  por `deno test`, não por vitest — o caminho reconhecido pelo fechar (`^(src|tests)/`)
  é o do vitest, que não resolve os módulos `esm.sh`. Por isso ele vive ao lado da
  função (`supabase/functions/migrate-media-storage/__tests__/index.test.ts`), o
  mesmo padrão de `supabase/functions/create-user/index.test.ts`. A prova vermelho→verde
  está na seção Prova acima.

## O que NÃO fiz e por quê
- **Manifesto** (`supabase/deployment-manifest.json`): NÃO regenerei. Ele JÁ estava
  desatualizado antes deste cartão (`node scripts/edge-deploy/generate-manifest.mjs
  --check` na árvore limpa → `stale`); regenerar mudaria o hash de ~20 funções que
  eu não toquei. O integrador regenera os derivados.
- **Front-end** (`src/components/admin/MediaMigrationTool.tsx`): fora da minha área;
  a resposta continua compatível (só acrescenta `ignored`). Se o produto quiser
  esconder o botão de supervisor, é outro cartão.
