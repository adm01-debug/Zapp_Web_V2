Especialista: Hugo (area-front-hooks)

# t_1dc8d8aa — Resolve src/** conflicts with dia preference

## O que foi feito
Merge de `origin/main` (`1730cd2d42`) na base do dia `dia/2026-10-16` (`d723a90107`) no workspace
proprio do cartao (`hermes-tarefa-iniciar`), e resolucao da fatia `src/**` com a politica do cartao:
preferir dia (ours).

- 292 conflitos `src/**` (classe UU/AA) resolvidos com `git checkout --ours -- <path>` + `git add <path>`.
- 4 conflitos modify/delete (`DU`, apagados pela dia, modificados pela main) resolvidos com `git rm -f`
  — preferir dia significa que o arquivo nao existe:
  - src/components/connections/IntegrationsPanel.tsx
  - src/components/inbox/contact-details/Contact360Helpers.tsx
  - src/components/multiplix/MultiplixComposerDialog.tsx
  - src/hooks/inbox/useBulkActions.ts
  (Some a versao da MAIN desses 4 arquivos; e a decisao destrutiva do cartao e esta declarada aqui.)

## Contagens (aceite)
- src/components: antes = 210 nao resolvidos -> depois = 0
- src/hooks:      antes = 68  nao resolvidos -> depois = 0
- src/lib = 7, src/pages = 9, src/styles = 1, src/raiz (App.tsx) = 1 -> todos resolvidos.
- anteriormente 297 caminhos src nao resolvidos; restam 1.

## Excecao unica (nao resolvida, de proposito)
`src/integrations/supabase/types.ts` — unico caminho em que duas regras da politica do merge apontam
para lados opostos (`src/** -> dia` x `tipos gerados -> main`). O cartao diz "do not touch ...
generated manifests"; o cartao irmao t_ae84ce46 tem "schema-catalog manifest/generated types" na
propria fatia. Nao toquei, para nao decidir por conta propria nem invadir a fatia irma.

## Prova (medida agora, no workspace)
- `git diff --name-only --diff-filter=U | grep '^src/'` -> apenas `src/integrations/supabase/types.ts`.
- Para TODOS os 292 caminhos resolvidos por mim: `git diff --cached --quiet HEAD -- <path>` da 0 -> a
  resolucao "preferir dia" e neutra em conteudo: o indice em src/ ficou igual a HEAD (dia).
- Os 4 `git rm` deixam o indice igual a HEAD (dia tambem nao tem esses arquivos).
- `git status` sem untracked; nao-resolvidos totais 425 -> 129 (todos fora de src/**).
- Nao toquei em workflows, scripts, migrations, edge functions nem em qualquer caminho fora de src/**.

## Nada mudou fora de src/** por minha acao
As 13 diferencas de src/ contra HEAD que aparecem no `diff --cached` sao auto-merge do proprio git
(arquivos sem conflito), nao edicao minha: nenhuma delas esta na lista de caminhos que eu resolvi.

## O que falta (motivo do bloqueio)
O merge NAO pode ser commitado enquanto os 129 conflitos fora de src/** estiverem abertos, e neste
modo cada cartao recebe workspace proprio (a guarda exige o `.hermes-tarefa` daquele cartao), entao
nenhum worker consegue retomar o merge de outro. Logo este cartao nao gera artefato durável
(commit de merge): o objetivo real (t_78f54e6f / t_1a728bc4) e trabalho de integracao e precisa ser
feito por inteiro num unico contexto (integrador/Claude/complexo). Registro tambem que a verificacao
`hermes-tarefa-fechar` nao passaria por motivo alheio a esta fatia: a arvore tem marcador de conflito
em 129 arquivos fora do meu escopo e `git commit` e recusado durante merge com caminho nao resolvido.
