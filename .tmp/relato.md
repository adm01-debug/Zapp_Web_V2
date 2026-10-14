Especialista: worker (design) (design-system-zapp)

## O que mudou e por quê
- src/styles/tokens.css: removidas as 3 definições órfãs `--badge-new`, `--dash-tile-violet` e
  `--dash-violet` e os comentários que as citavam (o bloco "Catálogo — badge de destaque" e a menção a
  `--dash-violet` no comentário de reconciliação do roxo, que ficou citando só `--kpi-tile-purple`).
- tailwind.config.ts: removidas as 2 entradas do mapa `dash` que mapeavam essas variáveis (`"tile-violet"`
  e `violet`), agora sem nenhum consumidor e apontando para variável inexistente.
- tests/contracts/tokens-violetas-orfaos.contract.test.ts (novo): contrato que impede o retorno dos 3
  tokens — não declarados no `tokens.css` nem consumidos via `var(--...)` em arquivo de produção.

## Prova
- vermelho antes (mutação: base `96dd72dc5f` de volta em tokens.css + tailwind.config.ts, teste novo sem
  alteração): `npx vitest run --config vitest.contracts.config.ts tests/contracts/tokens-violetas-orfaos.contract.test.ts`
  → `Test Files 1 failed (1); Tests 2 failed | 1 passed (3)`
- verde depois, mesmo comando → `Test Files 1 passed (1); Tests 3 passed (3)`
- áreas tocadas: `npx vitest run src/components/catalog/__tests__/CT40_badgeTokens.test.tsx
  tests/contracts/contraste-cores-categoria.contract.test.ts tests/contracts/contraste-aa-componentes.contract.test.ts
  src/components/__tests__/coresCruasInboxCrm.test.tsx src/components/integrations/__tests__/corCruaTokens.test.tsx`
  → `Test Files 5 passed (5); Tests 65 passed (65)`
- `zapp-verify . --rapido` → `OK db_guard`, `OK tipos`, `OK lint`, `OK migrations`, `VERIFY: VERDE`
- grep do cartão no working tree: 0 linhas para os 3 tokens em `src/styles/tokens.css` e `tailwind.config.ts`
  (antes: 8 linhas, contando as 3 definições, 2 no mapa do Tailwind e 3 comentários)

## Arquivos fora do tokens.css, com autorização
- `tailwind.config.ts`: o coordenador registrou em 12/10 que "o ponto do Jev sobre tailwind.config.ts:129,134
  fora do escopo procede — quando os pais integrarem e o cartão retomar, o escopo precisa incluir o
  tailwind.config.ts". Sem isso o mapa guardaria referência a variável removida.
- o teste: exigido pelo próprio `hermes-tarefa-fechar` ("código alterado sem nenhum teste novo/alterado
  neste commit"); o lugar canônico é `tests/contracts/`, rodado por `vitest.contracts.config.ts`.

## Contexto que sustenta a remoção
Os dois pais estão na base: `bddeea6658` migrou todos os consumidores fora do Talk X para o par
`--violeta`/`--violeta-foreground`/`--violeta-text` (22 arquivos) e a migração do Talk X também está
integrada (`e62d8cf13c`/`a0f828819b`). Confirmado por grep: nenhum arquivo de produção lê as 3 variáveis
e as classes `bg-dash-violet`/`bg-dash-tile-violet` não têm nenhum consumidor.

Comentários históricos em `src/lib/journey/model.ts:127` e `src/lib/journey/__tests__/model.test.ts:110` e
documentos em `docs/` ainda citam os nomes por extenso; ficam como estão porque o passo 2 do cartão proíbe
tocar em outros comentários e o escopo é `tokens.css`.
