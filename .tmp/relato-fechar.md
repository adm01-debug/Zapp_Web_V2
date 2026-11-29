- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 18s;OK lint 4s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (12/10 18:29, gerados por máquina: valem mais que números escritos à mão)
```
 .../__tests__/WorkItemSheet.naoModal.test.tsx      | 216 +++++++
 .../tasks/__tests__/WorkItemSheet.test.tsx         |  25 +-
 src/components/tasks/shared/WorkItemSheet.tsx      | 637 ++++++++++++++-------
 src/components/tasks/shared/sheet/PainelRodape.tsx | 137 +++++
 .../tasks/shared/sheet/PlanejamentoSection.tsx     | 240 ++++++++
 src/components/tasks/shared/sheet/painel.ts        |  64 +++
 src/components/tasks/shared/sheet/planejamento.ts  |  60 ++
 src/components/tasks/shared/sheet/rodape.ts        |  23 +
 8 files changed, 1177 insertions(+), 225 deletions(-)
```
- Testes alterados neste cartão (2 arquivo[s]) rodados AGORA no seu commit: Test Files 2 passed (2);Tests 30 passed (30)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — diff grande (66701 caracteres): cartão deveria ser menor

Especialista: iris

Cartão t_bef60cf9 — painel não modal de tarefas (D14), conclusão da entrega do t_1167fa81 / t_70ea93c3.

## Resposta à recusa ("diff de 91967 caracteres é grande demais")
1. Dividir em cartões menores / remover arquivos gerados ou irrelevantes:
   - Trouxe SÓ o commit de código 56b032a14 (os 2 commits de relato ficaram fora; `.tmp/` não é versionado).
   - 5 arquivos viraram no-op porque a base do dia já os contém (ContactAvatar.tsx, StatusPill.tsx, useMyWorkItems.ts, workItem.types.ts, workItemFormat.ts).
   - Conflito em PriorityPill.tsx: mantida a versão da base do dia (`role: 'img'` + `aria-label`), sem código novo.
   - Os 91967 vinham de medir `dia/2026-10-11..8fea82b4` (compara pontas). Fatia real medida: `git diff --cached | wc -c` = 68208 caracteres (< teto de 90k), 8 arquivos, 1177+/225-.
   - Testes da fatia: `src/components/tasks/__tests__/WorkItemSheet.naoModal.test.tsx` (novo) e `WorkItemSheet.test.tsx` (ajustado); `npx vitest run src/components/tasks/__tests__/WorkItemSheet` = 3 arquivos, 34 testes passando.

## Arquivos (git diff --cached --stat)
- src/components/tasks/__tests__/WorkItemSheet.naoModal.test.tsx (novo)
- src/components/tasks/__tests__/WorkItemSheet.test.tsx
- src/components/tasks/shared/WorkItemSheet.tsx
- src/components/tasks/shared/sheet/PainelRodape.tsx (novo)
- src/components/tasks/shared/sheet/PlanejamentoSection.tsx (novo)
- src/components/tasks/shared/sheet/painel.ts (novo)
- src/components/tasks/shared/sheet/planejamento.ts (novo)
- src/components/tasks/shared/sheet/rodape.ts (novo)

## Verificação
`zapp-verify . --rapido`: db_guard OK, tipos OK, lint OK, migrations OK; banco_local NÃO VERIFICADO (cartão só frontend, sem SQL). Para rodar tipos foi preciso `bun install --frozen-lockfile` (node_modules estava vazio; não versionado).

## Observações
- Skills `area-*` e `autorrevisao-antes-de-fechar` não existem neste ambiente (só graphify, grill-me, grilling); não foram abertas.
- Os itens do prompt sobre concorrência/lista vazia/próxima página/segunda escrita e teste de SQL não se aplicam: o cartão é frontend React e a recusa foi só por tamanho do diff. Não foi escrito teste novo; os testes existentes vêm do cherry-pick.
- Sem push, merge, deploy ou acesso à produção.
