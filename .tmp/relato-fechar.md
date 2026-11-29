- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 15s;OK lint 4s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (13/10 01:46, gerados por máquina: valem mais que números escritos à mão)
```
 .tmp/relato.md                                     |  26 +--
 src/components/contacts/ContactCompareDialog.tsx   | 209 ++++++++++++---------
 .../ContactCompareDialog.redesign.test.tsx         | 127 +++++++++++++
 3 files changed, 264 insertions(+), 98 deletions(-)
```
- Testes alterados neste cartão (1 arquivo[s]) rodados AGORA no seu commit: Test Files 1 passed (1);Tests 6 passed (6)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: integrar — sem risco detectado

Especialista: Íris (area-front-componentes) — worker (telas)

## O que mudou e por quê
- `src/components/contacts/ContactCompareDialog.tsx`: reescrevi o diálogo de comparação no visual novo. Cabeçalho com o contexto "Contatos / Comparação", título em `--font-display` (`font-display`) e uma coluna por contato (avatar, nome e selo de tipo). Tabela com linhas de campo alinhadas, valores diferentes marcados com o token (`bg-primary/5` na linha e `text-primary` na célula, com `data-diff="true"`), campo vazio exibido como `—`. Comparação limitada a 3 contatos. O foco volta ao gatilho ao fechar (Esc ou clique fora), via `onCloseAutoFocus` guardando o elemento focado antes de abrir. Removi a animação por item (`motion` com `delay: i * 0.1`) e a linha de Tags (etiquetas estão fora do módulo).
- `src/components/contacts/__tests__/ContactCompareDialog.redesign.test.tsx` (novo): prova coluna por contato (nome + tipo), limite de 3, destaque de linha e célula diferentes, `—` no campo vazio e foco devolvido após Esc.

## Prova
- vermelho antes (componente na base): `npx vitest run src/components/contacts/__tests__/ContactCompareDialog.redesign.test.tsx` → `Tests  4 failed | 2 passed (6)`
- verde depois: mesmo comando → `Test Files  1 passed (1); Tests  6 passed (6)`
- testes existentes que tocam o componente: `npx vitest run src/components/layout/__tests__/cabecalho-grupo-crm.test.tsx src/hooks/contacts/__tests__/ContactsView.v2Flags.test.tsx` → `Test Files  2 passed (2); Tests  7 passed (7)`
- verificação do repositório: `zapp-verify . --rapido` → `OK tipos`, `OK lint`, `OK migrations`; `VERIFY: VERDE SEM BANCO (123s)` (o cartão não tem mudança de banco, por isso a etapa de banco local não se aplica).
- `npx tsc --noEmit` sem erro em ContactCompareDialog; `npx eslint` nos dois arquivos sem aviso.

## Caminhos do mesmo defeito
`git grep -ln "Comparar contatos" -- src` → apenas `src/components/contacts/ContactCompareDialog.tsx`. Não existe outro diálogo de comparação de contatos.

## O que NÃO fiz e por quê
- Sem flag nova: o cartão manda substituir o visual no mesmo componente.
- Nada de exportar/copiar/imprimir; nenhum dado sai do sistema.
- Não mexi em `ContactMergeDialog` nem em outros dialogs (fora do escopo).
