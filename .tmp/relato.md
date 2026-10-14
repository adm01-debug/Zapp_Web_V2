Especialista: edgar

## Sensibilidade
- O diff NÃO toca `rateLimit`, `service_role`, `requireRole`, `verifyHmac` nem `DELETE`. Ele adiciona uma segunda
  chamada ao proxy de egresso (IP fixado) para buscar os bytes da imagem.
- Nenhuma proteção afrouxada: o caminho da imagem é NEGADO quando falta autenticação (401) e quando o limite é
  excedido (429) — prova: teste "previa: sem usuario -> 401 e acima do limite -> 429, sem egress de imagem".
- Nenhuma referência ao banco/endpoint de produção (a própria suíte roda com o gateway/stub de teste).
- Para quem chama NADA muda no formato: a resposta segue `{ url, title, description, image, siteName }`. A única
  diferença é que `image` agora é um `data:image/...;base64,...` (o front já usa `data.image` no `<img>`, e o CSP
  do `vercel.json` permite `data:`), em vez da URL remota crua.

## O problema e o que absolutize fazia
`absolutize(og:image, url)` só resolve o valor contra a URL FINAL da página: não valida esquema nem host. Um
`<meta property="og:image" content="http://169.254.169.254/...">` ou `http://<host externo>` passava intacto e ia
para o `<img src>` do atendente — ou seja, o navegador dele conectava direto no host (vazamento de IP), e host
interno era aceito. A correção faz a Edge buscar a imagem pelo proxy de egresso (mesmo caminho do HTML, com o IP
já resolvido/validado) e devolver os bytes embutidos como data URL: o navegador nunca conecta no host do `og:image`.

## O que mudou e por quê
- Diff do cartão: 3 arquivos no commit (index.ts + 1 arquivo de teste + este relato), 1 arquivo de teste,
  4 casos de teste novos.
- `supabase/functions/fetch-link-preview/index.ts`: novo `proxyImage()` — recusa fora de `https:`, recusa host
  interno/metadados (loopback, `localhost`/`.local`/`.internal`, IP literal bloqueado via `isBlockedIpAddress`),
  exige `content-type: image/*`, corta no teto de 512 KB e devolve `data:<mime>;base64,...`; qualquer falha é
  "sem imagem", nunca erro para o cliente. `fetchPreview` passa o `og:image` por `proxyImage` (antes só `absolutize`).
- `supabase/functions/fetch-link-preview/__tests__/image-proxy.test.ts`: novo teste Deno cobrindo os 4 pontos do
  critério (recusa http/interno, corte no teto, embute https, auth/limite preservados).

## Prova
- vermelho antes (só com o teste novo, `index.ts` no HEAD): `deno test ... __tests__/image-proxy.test.ts` ->
  `FAILED | 1 passed | 3 failed`, com `imagem deveria vir embutida como data URL (veio https://img.test/ok.png)`.
- verde depois: `deno test --config scripts/ci/deno.json --frozen supabase/functions/fetch-link-preview/` ->
  `ok | 9 passed | 0 failed` (4 novos + os 5 SEC-EDGE-FUNCTIONS-03 que já existiam).
- `zapp-verify . --rapido`: VERMELHO só em `tipos`, por `tsc` morto com exit 137 (OOM da máquina: 1.7 GB livres,
  swap cheio). `jev-juiz falha <log>` classificou como **ambiente** (certeza 0.89); rodei 3x com o mesmo
  `Killed ... exit 137`. `dependencias` e `db_guard` passaram OK. Não é erro do diff (arquivos Deno fora do
  tsconfig `app`), então registrei aqui e segui sem mexer no código.

## O que NÃO fiz e por quê
- Não toquei o front (`LinkPreviewCard.tsx` usa `data.image` direto, então o data URL já resolve sem mudança).
- `src/components/inbox/LinkPreview.tsx` monta favicon remoto (`${origin}/favicon.ico`), mas está MORTO (nenhum
  import aponta para ele) e não está nos arquivos do cartão — registrei por `kanban_comment`.
