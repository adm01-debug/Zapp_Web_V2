Especialista: worker (design) (design-system-zapp)

## O que mudou e por quê
- src/styles/tokens.css: removi as 3 definições órfãs `--badge-new`, `--dash-tile-violet` e `--dash-violet`,
  o bloco de comentário que documentava `--badge-new` ("Catálogo — badge de destaque") e a menção a
  `--dash-violet` no comentário de reconciliação do roxo (agora cita só `--kpi-tile-purple`).
- tailwind.config.ts: removi as 2 entradas JÁ MORTAS do mapa `dash` — `"tile-violet"` e `violet` — que
  mapeavam exatamente `--dash-tile-violet`/`--dash-violet`. Sem isso o mapa apontaria para variável
  inexistente: uma referência pendurada, o oposto do critério "0 referências".

## Por que o tailwind.config.ts entrou (o cartão só citava tokens.css)
O coordenador registrou em 12/10 que "o ponto do Jev sobre tailwind.config.ts:129,134 fora do escopo
procede — quando os pais integrarem e o cartão retomar, o escopo precisa incluir o tailwind.config.ts".
Com os 2 pais integrados o mapa ficou sem consumidor: nenhum arquivo usa as classes `bg-dash-violet`/
`bg-dash-tile-violet` (grep de `(bg|text|from|to|border)-dash-` só acha amber/blue/green/red). Dif de
2 linhas, sem quebra de build — sem consumidor, o Tailwind não emite a regra.

## Prova
- vermelho antes: `git grep -n -e '--badge-new' -e '--dash-violet' -e '--dash-tile-violet' HEAD -- src tailwind.config.ts`
  → 8 linhas: tokens.css:202/357/362/388 e tailwind.config.ts:129/134 (mais 2 comentários em src/lib/journey).
- verde depois: mesmo grep no working tree → 0 linhas em `src/styles/tokens.css` e `tailwind.config.ts`.
- suíte das áreas tocadas: `npx vitest run src/components/catalog/__tests__/CT40_badgeTokens.test.tsx
  tests/contracts/contraste-cores-categoria.contract.test.ts tests/contracts/contraste-aa-componentes.contract.test.ts
  src/components/__tests__/coresCruasInboxCrm.test.tsx src/components/integrations/__tests__/corCruaTokens.test.tsx`
  → `Test Files 5 passed (5); Tests 65 passed (65)` (0 failed).
- `zapp-verify . --rapido` → `OK db_guard / OK tipos 443s / OK lint 2s / OK migrations` /
  `VERIFY: VERDE SEM BANCO (445s)`.

## Por que não quebrou nada
Os dois pais estão na base (conteúdo conferido): `bddeea6658` migrou TODOS os consumidores fora do Talk X
para `--violeta`/`--violeta-foreground`/`--violeta-text` (22 arquivos, inclui catálogo, contatos, filas,
dashboard, omnichannel, components.css) e a migração do Talk X também está integrada
(`e62d8cf13c`/`a0f828819b`). Nenhum arquivo de produção lê as 3 variáveis.

## O que NÃO fiz e por quê
- Não toquei nas 2 menções em comentário em `src/lib/journey/model.ts:127` e
  `src/lib/journey/__tests__/model.test.ts:110` ("os tokens soltos ... foram consolidados"): fora dos
  arquivos permitidos e o passo 2 do cartão manda não mexer em outros comentários. São prosa histórica,
  não runtime — o texto acima já as lista como resíduo.
- Não atualizei `docs/design/INVENTARIO_VIOLETAS_SOLTOS.md` (ainda diz "tokens.css:202/357/362") nem os
  docs do catálogo (PARIDADE.md/PLANO_FINALIZACAO_CATALOGO_100.md), que citam `--badge-new`: são
  documentos, fora do escopo do cartão; deixo apontado em comentário para o dono dos docs.
