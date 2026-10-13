Especialista: iris
(linha exigida pelo cartão; o perfil que executou esta rodada é o designer, para onde o portão roteou o cartão)

## O que mudou e por quê
- src/components/ui/supabase-connectivity-banner.tsx: o efeito que liga `restored` agora ZERA o aviso quando `backendDown` volta a true ou `browserOnline` vira false, e o timer de 4 s saiu para um efeito próprio, dependente só de `restored`. Antes, o cleanup do efeito cancelava o setTimeout sem zerar `restored`: se o navegador caísse dentro dos ~4 s depois do retorno, o aviso "Conexão restabelecida" ficava true e reaparecia preso para sempre quando o navegador voltasse.
- src/components/ui/supabase-connectivity-banner.tsx: texto secundário da faixa trocado de "Verifique sua conexão e tente novamente." para "O servidor não está respondendo; tentaremos de novo automaticamente." O banner só aparece com o navegador online (a conexão do usuário funciona); o problema é o servidor.
- src/components/ui/__tests__/supabase-connectivity-banner.test.tsx: caso NOVO que prova o defeito (backend cai -> volta -> navegador offline antes de 4 s -> volta online -> aviso não pode estar presente); caso "some sozinho" migrado para `vi.useFakeTimers()` avançando 4000 ms, sem corrida com o timeout padrão de 5 s do vitest; `AnimatePresence` mockado como passthrough para a prova de estado não depender de rAF/relógio; asserção do texto secundário novo.

- src/components/ui/supabase-connectivity-banner.tsx: o reset do aviso virou `setRestored(!invalidado)` derivado de `browserOnline`/`backendDown` no fim do efeito (com retorno cedo quando nada mudou), para não introduzir a regra nova de lint `react-hooks/set-state-in-effect` (o `setRestored(false)` direto no corpo do efeito era a ocorrência nova apontada pelo lint-ratchet).

## Prova
- vermelho antes (componente na versão anterior, só a linha do teste novo): `npx vitest run src/components/ui/__tests__/supabase-connectivity-banner.test.tsx` -> `Tests 1 failed | 9 passed (10)`; falha em "não deixa o aviso ... preso se o navegador cair antes de 4 s" com o nó `Conexão restabelecida` presente.
- verde depois (com a correção): `npx vitest run src/components/ui/__tests__/supabase-connectivity-banner.test.tsx` -> `Test Files 1 passed (1); Tests 10 passed (10)`.
- Casos cobertos pelo arquivo: não aparece em online nem em checking; aparece em degraded; aparece em offline da sonda com navegador online; não duplica o OfflineIndicator (navegador offline); role=status + aria-live=polite; botão "Tentar agora" chama retryNow; aviso some sozinho; aviso não fica preso; movimento reduzido sem translate inline; texto secundário novo.

## Pontos do revisor ([refazer 1])
- Ponto 1: `supabase-connectivity-banner.tsx` — o efeito de `restored` zera o aviso quando `backendDown` volta a true ou `browserOnline` vira false E o timer de 4 s foi desacoplado dessas dependências (efeito separado, keyed só em `restored`). Provado pelo caso novo (Ponto 2).
- Ponto 2: teste novo "não deixa o aviso 'Conexão restabelecida' preso se o navegador cair antes de 4 s" no arquivo do cartão. Vermelho antes (1 failed | 9 passed) e verde depois (10 passed), acima.
- Ponto 3: caso "mostra 'Conexão restabelecida' ao voltar e some sozinho" agora usa `vi.useFakeTimers()` e avança 4000 ms em `act`; sem `waitFor` de 5000 ms.
- Ponto 4: texto secundário trocado para "O servidor não está respondendo; tentaremos de novo automaticamente." (com asserção no teste).

## O que NÃO fiz e por quê
- Não mexi em `src/pages/Index.tsx`: a montagem veio inteira pelo cherry-pick da faixa do cartão pai (commit 067935981) e o defeito apontado era só de estado do componente.
- Contraste/px não foram medidos no navegador: a mudança desta rodada é de estado e de texto, sem alterar cores, tokens, tamanho ou layout; o jsdom não calcula contraste e a faixa visual (tokens `bg-warning`/`text-warning-foreground`/`bg-success`) já foi entregue no cartão pai.

## Arquivos do cherry-pick (não são edição minha)
- `src/hooks/system/useSupabaseConnectivity.ts` e `src/hooks/system/__tests__/useSupabaseConnectivity.test.ts` entram no diff porque o cartão MANDA trazer a faixa inteira do cartão pai por `git cherry-pick` (seção DEPENDÊNCIA). São os commits 5a702f0d1/7d544b62f/d2e549720, já revisados no cartão pai (UI-05a); eu não editei nenhum dos dois neste cartão.
