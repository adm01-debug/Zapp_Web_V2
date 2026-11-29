Especialista: worker (testes) (area-testes-do-produto)

## O que mudou e por quê
- `src/hooks/sla/__tests__/sla-scope-hooks.test.tsx` (novo): chama os hooks REAIS `useSLAScopeNames`, `useSLAScopeOptions` e `useSLARulesCounts`; a dublagem é só a fronteira de rede (`supabase.from` registra operação/filtros e responde o que o teste manda). Cobre a causa real que o cartão descreve: id corrompido NUNCA vira filtro `.in` (o PostgREST recusa a consulta inteira), o gate de escopo/abertura não consulta fora de hora, a contagem por escopo respeita a precedência da hierarquia (contato > empresa > cargo > tipo > fila > agente) e o `staleTime` declarado faz a remontagem ler o cache em vez de refazer a consulta.
- `src/hooks/sla/__tests__/useSLAConfigurations.invalidacao.test.tsx` (novo): chama o `useSLAConfigurations` real e prova o que a gravação tem de acertar com o resto do sistema — salvar/alternar/excluir invalida `['applicable-sla']` e `['sla-configurations-default']` (sem isso o cartão e o badge seguem com o prazo antigo) e só existe UM padrão: o insert com `is_default` desmarca os padrões antes de gravar (não há id para excluir) e o update desmarca as OUTRAS com `neq` no próprio id.
- commit `ffbf3ad3a`: traz a faixa dos cartões pais (t_0ac355d4 e t_390778e2) pelo `git cherry-pick`, como o cartão manda — sem `useSLAScopeNames/Options/RulesCounts` e sem o `useSLAConfigurations` novo os testes não compilam. O meu commit de teste (só os dois arquivos em `src/hooks/sla/__tests__/`) não toca produção.
- commit `3e49a5842`: tira `.tmp/relato.md` do versionamento (fica ignorado em `.tmp/`), igual ao que o cartão pai fez.

## Prova
- verde depois: `npx vitest run src/hooks/sla/__tests__/sla-scope-hooks.test.tsx src/hooks/sla/__tests__/useSLAConfigurations.invalidacao.test.tsx` → `Test Files 2 passed (2)` / `Tests 19 passed (19)`.
- vermelho antes (mutação só na produção, testes intactos): removi o `.filter(isValidUUID)` + early-return de `useSLAScopeNames`, o `staleTime` das leituras de fila e de contagem, as invalidações de `applicable-sla`/`sla-configurations-default` e o "desmarca os outros" do insert → `Tests 8 failed | 11 passed (19)`, com as falhas exatamente nos 8 casos que cobrem cada comportamento (2 do UUID, 2 do staleTime, 3 da invalidação, 1 do padrão único). Produção restaurada (`git restore`) → `Tests 19 passed (19)` de novo.
- item do cartão "contrato do payload de `useSLANotifications`": já existe no repositório, trazido pelo cartão pai (`src/hooks/__tests__/useSLANotifications.contract.test.ts`); rodei junto ao diretório de SLA → `Test Files 9 passed (9)` / `Tests 80 passed (80)`. Não dupliquei teste nenhum.
- árvore limpa (`git status --short` só mostra o relato em `.tmp`, ignorado).

## O que NÃO fiz e por quê
- Não alterei produção: a única produção no diff é a faixa dos pais (`ffbf3ad3a`), que o cartão pediu explicitamente.
- `src/hooks/sla/__tests__/sla-hooks-staletime-contract.test.ts` (do cartão pai) continua sendo um teste de TEXTO (lê o fonte e procura a string `staleTime:`), que não prova comportamento. Não o removi nem reescrevi porque o cartão não manda mexer em teste existente; os meus cobrem o mesmo contrato chamando o hook.
- O cartão restringe a escrita a `src/hooks/sla/__tests__/` (novos); o contrato de payload do pai mora em `src/hooks/__tests__/`, então só o executei.
