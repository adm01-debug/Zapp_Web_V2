Especialista: worker (geral)

## Resultado: NÃO CONCLUÍ (por dependência de fatias irmãs, não por defeito no diff)

A remoção INTEIRA da fatia "núcleo" foi feita e está commitada (`d855b39db7`,
8 arquivos, todos da lista). `tsc -b --force` fica com **3 erros, todos em 2
arquivos FORA da lista** — cada linha já pertence a um cartão irmão, que é quem
remove o lado consumidor:

- `src/hooks/inbox/useInboxFilters.ts(65,22)` — `Property 'tags' does not exist on type 'UrlFiltersState'`
- `src/hooks/inbox/useInboxFilters.ts(79,7)` — `'tags' does not exist in type 'Partial<UrlFiltersState>'`
  → cartão `t_3df6eced` (fatia inbox), que lista `src/hooks/inbox/useInboxFilters.ts (só o filtro por tag)`.
- `src/hooks/crm/useContactsSearch.ts(97,9)` — `'tag_filter' does not exist in type 'SearchContactsParams'`
  → cartão `t_7d38e49b` (fatia contatos), que lista `src/hooks/crm/useContactsSearch.ts (só filterTag, uniqueTags, tag_filter)`.

Não toquei nessas 2 linhas de propósito: o cartão manda "Fora desta lista: não
tocar", e só remover o lado do hook sem o lado da tela deixa o filtro
"Etiquetas" do inbox sem efeito (falha silenciosa) — os dois lados têm de entrar
juntos, na fatia que é dona delas.

## O que mudou e por quê
- `src/hooks/system/useUrlFilters.ts`: a URL parou de ler/gravar `?tags=` (sai do tipo `UrlFiltersState`, de `PARAM_KEYS`, do parse e de `hasActiveFilters`) — link antigo com `?tags=` é ignorado sem erro.
- `src/hooks/voice/voiceActionPlan.ts`: `'tags'` saiu de `FILTER_PARAM_KEYS` (o "Limpar" não apaga mais param de tag) e o comentário do contrato deixou de citar `?tags=`.
- `src/services/contact.service.ts`: saiu `tag_filter` de `SearchContactsParams` e do corpo do RPC `search_contacts`; saiu `fetchAITags()` (lia `ai_conversation_tags`, sem consumidor no app).
- `src/hooks/crm/useContactCrm360.ts`: saiu a consulta `contacts.select('tags')`, o input `tagNames` de `aggregateCrm360` e a derivação de `interesses` (agora `[]`, com comentário: `Crm360Tab` ainda lê o campo).
- `src/hooks/integrations/useTalkXSegments.ts`: `AudienceContact` perdeu o membro `tags` (ninguém o lia; `git grep AudienceContact` só acha casting interno). `'tags'` continua no tipo/catálogo do construtor de segmentos só por dado legado, com comentário no arquivo, porque `TalkXAudienceFilters/CONTROLLED_FIELDS` ainda precisa renderizar regra antiga.
- `src/types/contact360.ts`: `Contact360Contact` perdeu o campo `tags`.
- `src/components/talkx/TalkXAudienceFilters.tsx`: nada a remover — o controle de Tags saiu desta tela em 12/10/2026 (comentário nas linhas 20-21) e o membro removido do hook não era usado aqui. Nenhum hit de `tags` no arquivo é a função de tags de contato.
- Testes (todos da lista): `src/hooks/__tests__/useUrlFilters.test.tsx`, `src/hooks/crm/__tests__/useContactCrm360.test.ts`, `src/hooks/integrations/__tests__/useTalkXSegments.test.ts`.

## Prova (saídas reais, rodadas agora neste workspace)
- vermelho antes (teste do link antigo, com o patch revertido):
  `npx vitest run src/hooks/__tests__/useUrlFilters.test.tsx` →
  `× ignora ?tags= de link antigo sem erro e sem filtro ativo` / `Tests 1 failed | 12 passed (13)`
- verde depois: `npx vitest run src/hooks/__tests__/useUrlFilters.test.tsx` → `Test Files 1 passed (1); Tests 13 passed (13)`
- verde da fatia: `npx vitest run <3 testes da lista> src/hooks/voice src/components/talkx/__tests__/TalkXSegments.groups.test.tsx` → `Test Files 6 passed (6); Tests 73 passed (73)`
- verde amplo (hooks/system, voice, components/inbox, components/talkx): `Test Files 1 failed | 379 passed | 1 skipped (381)` — a única falha era `TalkXSegments.groups.test.tsx` ("ícone tags"), causada por eu ter trocado o campo padrão de `newRule()`; **desfiz essa troca** e o arquivo voltou a passar sozinho (`Test Files 2 passed (2); Tests 36 passed (36)`). O campo padrão do construtor de segmento pertence à fatia do Talk X, não a esta lista.
- typecheck: `npx tsc -b --force` → `erros=3`, os 3 acima, todos fora da lista.

## O que NÃO fiz e por quê
- Não alterei `useInboxFilters.ts` nem `useContactsSearch.ts` (fora da lista; dependência acima).
- Não alterei `TalkXSegments.groups.test.tsx`: a troca do campo padrão de `newRule()` quebraria esse teste alheio, e o cartão diz "se o seu diff quebrar outro teste, conserte o seu diff" — consertei o meu diff.
- Não troquei o campo padrão de `newRule()` (`'tags'` → `'company'`): é mudança de comportamento do construtor de segmentos, não "membro de tag de contato", e o cartão limita este arquivo a "só membro de tag de contato".

## Para destravar (uma das duas)
1. as fatias `t_3df6eced` (inbox) e `t_7d38e49b` (contatos) entrarem antes — as 3 linhas somem sozinhas; o commit desta fatia já está pronto; ou
2. o coordenador autorizar esta fatia a tocar as 3 linhas (`useInboxFilters.ts` ×2, `useContactsSearch.ts` ×1) junto com elas.
