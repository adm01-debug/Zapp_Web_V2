Especialista: hugo

## O que mudou e por quê

- `src/hooks/integrations/useGmailLabels.ts` (novo): camada de escrita dos marcadores do Gmail — `useGmailLabelsManagement(accountId)` devolve `createLabel`, `renameLabel` e `deleteLabel`. Cada mutação (1) valida no cliente (`normalizeGmailLabelName`: apara o nome, recusa vazio/só espaços e acima de 225), (2) recusa marcador de sistema antes da viagem (apagar/renomear), (3) escreve OTIMISTICAMENTE na MESMA consulta `['gmail-labels', accountId]` que o `useGmail` já lê, (4) chama a Edge `gmail-sync` com as ações do PE-94 (`create-label` / `update-label` / `delete-label`) e (5) em erro desfaz só o que ela mesma escreveu e repropaga o erro. Também exporta `gmailLabelsQueryKey()`/`GMAIL_LABEL_MAX_NAME_LENGTH` e os tipos de entrada.
- `src/hooks/integrations/useGmail.ts` (somente integração): a consulta de leitura usa `gmailLabelsQueryKey(activeAccount?.id)` (mesma chave de antes: `['gmail-labels', activeAccount?.id]`, conferida contra a base na linha 278) e o hook passa a devolver `labelsManagement`. O `export {...} from './useGmailLabels'` deixa o hook alcançável pelo barril `hooks/integrations` (`export * from './useGmail'`), sem tocar no `index.ts`.
- `src/hooks/integrations/__tests__/useGmailLabels.test.ts` (novo): 11 testes chamando o hook REAL com `QueryClientProvider` e `callGmailFunction` mockado.

Contrato com a Edge: conferi no handler `supabase/functions/gmail-sync/index.ts` (linhas 130–280) que as ações leem exatamente `action`, `account_id`, `label_id`, `name`, `color` (objeto `{backgroundColor,textColor}`), `label_list_visibility`, `message_list_visibility`, e respondem `{success:true,label}` / `{success:true,deleted:true}`; resposta `success:false` (inclui o 400 de marcador de sistema) viram erro no cliente — não há caminho em que falha vire sucesso.

## Dependência: por que `supabase/functions/gmail-sync/*` aparece no diff da branch

A instrução 1 do cartão manda trazer a faixa da base até o commit pai `88cf58b98d9391d5bb59a3f881731beabecb77c6` (`git cherry-pick 88cf58b98d...`), e essa faixa tem exatamente 1 commit: `feat(gmail): acoes create/update/delete-label no gmail-sync` — que traz `index.ts`, `gmail-labels-mutation.test.ts` e `gmail-labels-schema.test.ts`. Ele é indispensável porque o hook só chama `action: 'create-label' | 'update-label' | 'delete-label'` do `gmail-sync`, que NÃO existiam na minha base (`git show dia/2026-10-13:supabase/functions/gmail-sync/index.ts` não tem nenhuma dessas ações). Não escrevi nada nesses arquivos: o meu próprio commit `feat(gmail): hook de gerenciamento de marcadores com atualizacao otimista (PE-94)` toca apenas os 3 arquivos da minha área (`git show --stat` = `useGmailLabels.ts`, `useGmail.ts`, `__tests__/useGmailLabels.test.ts`). O cherry-pick é a própria instrução do cartão, não um achado fora do escopo.

## Critério de pronto

1. Camada de dados dos marcadores — `src/hooks/integrations/useGmailLabels.ts:75` (`useGmailLabelsManagement`) + `useGmail.ts:300` (`labelsManagement`, exposto no retorno em `useGmail.ts:472`); provado por `useGmailLabels.test.ts` (11 testes: otimista, rollback, guarda de sistema, nome inválido, resposta sem sucesso, corrida entre duas mutações).
2. `zapp-verify . --rapido` verde — rodado pelo fechar (bloco FATOS MEDIDOS abaixo).

## Prova

- vermelho antes: `git ls-tree dia/2026-10-13 -- src/hooks/integrations/useGmailLabels.ts` → vazio (arquivo não existe na base); o teste não compila na base (`Cannot find module '../useGmailLabels'`).
- verde depois: `npx vitest run src/hooks/integrations/__tests__/useGmailLabels.test.ts` → `Test Files 1 passed (1); Tests 11 passed (11)`.
- regressão do arquivo integrado: `npx vitest run .../useGmailLabels.test.ts .../useGmail.test.ts` → `Test Files 2 passed (2); Tests 25 passed (25)`.
- Edge que este hook chama (faixa trazida do pai): `deno test supabase/functions/gmail-sync/gmail-labels-mutation.test.ts supabase/functions/gmail-sync/gmail-labels-schema.test.ts` → `ok | 14 passed | 0 failed`.

## Dependência (faixa do pai)

`git merge-base --is-ancestor 88cf58b98 HEAD` era falso, então trouxe a faixa inteira com `git cherry-pick 88cf58b98` (o `--empty=drop` deste git recusou a opção; a faixa tinha 1 commit, `git rev-list --reverse --no-merges dia/2026-10-13..88cf58b98` = `88cf58b98`), resultando no commit `a0e1d8d88a feat(gmail): acoes create/update/delete-label no gmail-sync`, sem conflito. Sem ele o hook não teria as ações; com ele as 14 provas da Edge passam no meu workspace.

## O que NÃO fiz e por quê

- Não toquei `src/hooks/integrations/index.ts` nem telas: o cartão limita os arquivos a `useGmailLabels.ts` (novo), `useGmail.ts` (integração) e testes; a barra lateral é o PE-44 (iris).
- Não invalido a consulta de conversas ao apagar marcador: a Edge espelha só `email_labels`, e invalidar `gmail-threads` prometeria uma atualização de `label_ids` que o diff não faz.
- Não uso `.limit()`/paginação aqui: a lista de marcadores vem inteira da consulta existente.
