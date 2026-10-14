Especialista: worker (design) (design-system-zapp)

## O que mudou e por quê
- src/styles/tokens.css: removi as 3 definições órfãs `--badge-new`, `--dash-tile-violet` e `--dash-violet`,
  o bloco de comentário que documentava `--badge-new` ("Catálogo — badge de destaque") e a menção a
  `--dash-violet` no comentário de reconciliação do roxo (agora cita só `--kpi-tile-purple`).
- tailwind.config.ts: removi as 2 entradas JÁ MORTAS do mapa `dash` — `"tile-violet"` e `violet` — que
  mapeavam exatamente `--dash-tile-violet`/`--dash-violet`. Sem isso o mapa apontaria para variável
  inexistente: uma referência pendurada, o oposto do critério "0 referências".
- tests/contracts/tokens-violetas-orfaos.contract.test.ts (NOVO): trava o defeito. Prova que os 3 tokens
  não voltam — nem declarados no `tokens.css`, nem consumidos via `var(--...)` em nenhum arquivo de
  produção (o mapa `dash` do Tailwind incluído) — e que o par consolidado `--violeta` continua publicado.

## Por que os 2 arquivos fora do tokens.css entraram
1. `tailwind.config.ts`: o coordenador registrou em 12/10 que "o ponto do Jev sobre tailwind.config.ts:129,134
   fora do escopo procede — quando os pais integrarem e o cartão retomar, o escopo precisa incluir o
   tailwind.config.ts". Com os pais integrados o mapa ficou sem consumidor (nenhum arquivo usa as classes
   `bg-dash-violet`/`bg-dash-tile-violet`), mas continuava apontando para as variáveis removidas.
2. O teste: o próprio `hermes-tarefa-fechar` (juiz barato) recusa entrega com "código alterado sem nenhum
   teste novo/alterado neste commit". O lugar canônico dos contratos é `tests/contracts/` (rodam por
   `npm run test:contracts` / `vitest.contracts.config.ts`).

## Prova (vermelho antes, verde depois)
- vermelho antes (mutação): com a base `96dd72dc5f` de volta em `src/styles/tokens.css` e `tailwind.config.ts`
  e o teste NOVO inalterado → `npx vitest run --config vitest.contracts.config.ts tests/contracts/tokens-violetas-orfaos.contract.test.ts`
  → `Test Files 1 failed (1); Tests 2 failed | 1 passed (3)`, falha real:
  `+ "tailwind.config.ts → var(--dash-tile-violet)"` / `+ "tailwind.config.ts → var(--dash-violet)"`.
- verde depois (correção aplicada): mesmo comando → `Test Files 1 passed (1); Tests 3 passed (3)`.
- grep do cartão: `git grep -n -e '--badge-new' -e '--dash-violet' -e '--dash-tile-violet' HEAD -- src tailwind.config.ts`
  → 8 linhas antes (tokens.css:202/357/362/388, tailwind.config.ts:129/134, + 2 comentários em src/lib/journey);
  no working tree → 0 linhas em `src/styles/tokens.css` e `tailwind.config.ts`.
- suíte das áreas tocadas: `npx vitest run src/components/catalog/__tests__/CT40_badgeTokens.test.tsx
  tests/contracts/contraste-cores-categoria.contract.test.ts tests/contracts/contraste-aa-componentes.contract.test.ts
  src/components/__tests__/coresCruasInboxCrm.test.tsx src/components/integrations/__tests__/corCruaTokens.test.tsx`
  → `Test Files 5 passed (5); Tests 65 passed (65)` (0 failed).
- `zapp-verify . --rapido` → `OK db_guard / OK tipos 443s / OK lint 2s / OK migrations` /
  `VERIFY: VERDE SEM BANCO (445s)`.

## Por que não quebrou nada
Os dois pais estão na base (conteúdo conferido): `bddeea6658` migrou TODOS os consumidores fora do Talk X
para `--violeta`/`--violeta-foreground`/`--violeta-text` (22 arquivos: catálogo, contatos, filas, dashboard,
omnichannel, components.css, journey) e a migração do Talk X também está integrada (`e62d8cf13c`/`a0f828819b`).
Nenhum arquivo de produção lê as 3 variáveis.

## O que NÃO fiz e por quê
- Não toquei nas 2 menções em comentário em `src/lib/journey/model.ts:127` e
  `src/lib/journey/__tests__/model.test.ts:110` ("os tokens soltos ... foram consolidados"): fora dos
  arquivos permitidos e o passo 2 do cartão manda não mexer em outros comentários. São prosa histórica,
  não runtime.
- Não atualizei `docs/design/INVENTARIO_VIOLETAS_SOLTOS.md` (ainda diz "tokens.css:202/357/362") nem os
  docs do catálogo (PARIDADE.md / PLANO_FINALIZACAO_CATALOGO_100.md), que citam `--badge-new`: são
  documentos, fora do escopo do cartão; deixo apontado em comentário no cartão.
