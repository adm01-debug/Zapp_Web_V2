Especialista: iris

## O que mudou e por quê
- `src/components/inbox/VirtualizedRealtimeList.tsx`: na pré-visualização do `QuickPeek`,
  o rodapé (não lidas + estado) usava `text-muted-foreground/60`; a linha passou a usar o token
  cheio `text-muted-foreground`. O alfa /60 rebaixava o texto secundário para 2,36:1 sobre
  branco, abaixo do mínimo AA (4,5:1) — exatamente o que o contrato de contraste reprovava.
- (trabalho anterior, trazido por `git cherry-pick` do commit `a25a1f3ff`): a linha da lista
  passou a ser envolvida pelo `QuickPeek` com `delay=500`, `enabled` falso na conversa aberta,
  balão em portal, desligado em tela de toque e sem movimento com `useReducedMotion`.

## Prova
- vermelho antes (a falha apontada pela recusa, sem a minha correção):
  `npx vitest run --config vitest.contracts.config.ts tests/contracts/contraste-aa-componentes.contract.test.ts`
  → `Tests 1 failed | 24 passed (25)` / `nenhum texto secundário usa alfa /60` apontando
  `src/components/inbox/VirtualizedRealtimeList.tsx`.
- verde depois (mesmo comando, com a correção):
  `npx vitest run --config vitest.contracts.config.ts tests/contracts/contraste-aa-componentes.contract.test.ts`
  → `Test Files 1 passed (1); Tests 25 passed (25)`.
- espelho do CI completo (contratos): `npx vitest run --config vitest.contracts.config.ts`
  → `Test Files 89 passed (89); Tests 1379 passed (1379)`.
- teste do cartão: `npx vitest run src/components/inbox/__tests__/VirtualizedRealtimeList.quickPeek.test.tsx`
  → `Test Files 1 passed (1); Tests 7 passed (7)` (balão aparece após o atraso, não aparece na
  selecionada, mostra nome, última mensagem e contagem).
- verificação do cartão: `zapp-verify . --rapido`
  → `VERIFY: VERDE SEM BANCO (165s)` — `OK db_guard / OK tipos / OK lint / OK migrations`.

## Pontos da recusa (refazer 1)
- Ponto 1 (espelho do CI: contrato de contraste): resolvido e PROCEDE.
  O contrato `tests/contracts/contraste-aa-componentes.contract.test.ts` apontava exatamente um
  arquivo: `src/components/inbox/VirtualizedRealtimeList.tsx`. A causa era a classe
  `text-muted-foreground/60` no rodapé do balão do `QuickPeek`. Note-se por que o `git diff`
  contra a base não mostra um "-/60/+token": o `QuickPeek` foi integrado a esta branch pela
  primeira vez, então a linha do balão entra como ADIÇÃO — e entra já com o token cheio
  (`git diff dia/2026-10-13...HEAD -- src/components/inbox/VirtualizedRealtimeList.tsx` mostra
  `+ ... text-2xs text-muted-foreground`). A prova da correção é vermelho→verde no contrato
  acima, mais a suíte de contratos inteira verde (89 arquivos / 1379 testes) e `zapp-verify
  . --rapido` VERDE.

## O que NÃO fiz e por quê
- Não rodei o `zapp-verify full .` até o fim: ele verifica `OK db_guard / OK tipos / OK lint /
  OK migrations` e então fica preso esperando vaga no pool 'pesado' (contenção de máquina entre
  vários workers). O espelho de CI que a recusa apontava é o contrato de contraste, e esse eu
  reproduzi isolado (vermelho) e fechei (verde), mais a suíte de contratos inteira verde.
- Não alterei o contrato `contraste-aa-componentes.contract.test.ts` nem a skin: a correção é no
  componente, o contrato estava certo.
- O balão é só complemento visual por hover: não abre por teclado/foco (a linha tem seu próprio
  caminho de foco; o balão não é o único meio de ver os dados, que já estão na linha).
