Especialista: iris

## O que mudou e por quê
Cartão: remover os quatro órfãos do painel do contato. Confirmei no código ATUAL da branch do dia (grep) que nenhum dos quatro tem consumidor de produção.

- src/components/inbox/contact-details/ExternalContact360Panel.tsx — apagado. Único uso era por ele mesmo; o comentário em CRMAutoSync.tsx:93 não é import.
- src/components/inbox/contact-details/Contact360Helpers.tsx — apagado. Só era importado pelo ExternalContact360Panel (apagado) e por 2 testes (apagados).
- src/components/inbox/chat/CrmBadges.tsx — apagado. Sem import em nenhum lugar (não é reexportado em chat/index.ts).
- src/hooks/crm/useContactAssignment.ts — apagado.
- src/hooks/crm/index.ts — removida a linha `export * from './useContactAssignment';` (único reexport do hook).
- src/components/inbox/contact-details/__tests__/Contact360Helpers.fuso.test.tsx — apagado (testava só o arquivo apagado; importava CompanyCard, ContactDetailCard de Contact360Helpers).
- src/components/inbox/contact-details/__tests__/Contact360Helpers.href-seguro.test.tsx — apagado (mesmo caso; importava CompanyCard, SocialLinks).
- tests/contracts/_adv_vocabulary-consumers-gaps.test.ts — removida a entrada do mapa CHAVE_EN que pinava `src/components/inbox/contact-details/Contact360Helpers.tsx` (padrão `sentimentEmoji: ... positive:`). O arquivo foi apagado, então a entrada deixaria o contrato apontando para um arquivo inexistente. Nenhuma outra entrada do mapa foi tocada.

## Prova
- vermelho antes (arquivos já apagados, entrada do contrato ainda no lugar): `bunx vitest run --config vitest.contracts.config.ts tests/contracts/_adv_vocabulary-consumers-gaps.test.ts` → `Test Files 1 failed (1); Tests 1 failed | 37 passed (38)`, com `Error: ENOENT: no such file or directory, open 'src/components/inbox/contact-details/Contact360Helpers.tsx'` na entrada do mapa CHAVE_EN.
- verde depois (mesma execução, após remover a entrada): → `Test Files 1 passed (1); Tests 37 passed (37)`.
- verde depois, área completa: `npx vitest run src/components/inbox` → `Test Files 200 passed | 1 skipped (201); Tests 1650 passed | 4 todo (1654)`. Nenhuma falha; nenhum teste relacionado a este cartão foi pulado ou apagado além dos dois arquivos de Contact360Helpers.tsx listados acima.
- `npm run typecheck` (`tsc -b --force`) → exit 0, sem saída de erro.
- `npx eslint .` → passa o ratchet de lint (a dívida antiga do repositório está no baseline `scripts/ci/eslint-baseline.json`; o pre-commit rodou `node scripts/ci/lint-ratchet.mjs --staged` e o commit passou, ou seja, zero dívida nova).
- grep de consumidores depois do commit: `git grep -n "ExternalContact360Panel\|Contact360Helpers\|CrmBadges\|useContactAssignment" -- src tests supabase e2e scripts` → só o comentário `src/components/inbox/CRMAutoSync.tsx:93: * Manual sync button — drop into ContactDetails or ExternalContact360Panel.` (texto de comentário, sem import); nenhuma referência executável.

## Nota sobre o teste de contrato tocado (o fechar avisa que ele passa na base)
`tests/contracts/_adv_vocabulary-consumers-gaps.test.ts` é um mapa adversarial de gaps JÁ EXISTENTE no repositório
(nasceu antes deste cartão e passa na base da dia). Ele não é a prova do defeito deste cartão: é um registro de leitura
de fonte, e o que fiz nele foi remover a entrada que apontava para o arquivo que o cartão mandou apagar — sem isso o
teste quebra com ENOENT (mostrado no vermelho acima). A prova de que o cartão foi cumprido é outra: os quatro órfãos
não existem mais, o grep de consumidores não acha nenhum import (linha do grep acima), e tsc/vitest/lint ficaram verdes.
Este cartão não tem "defeito de comportamento" para teste vermelho→verde: é remoção de código morto.

## Resposta aos três pontos do juiz do fechar
1. Não cabe teste novo: o cartão pede remoção de código morto (não há comportamento novo a exercitar). O vermelho que
   existe é o do mapa de contrato (`ENOENT` no arquivo apagado), colado acima; e a prova de cumprimento é o grep sem
   import + tsc/vitest/lint verdes.
2. Os dois testes removidos (`Contact360Helpers.fuso.test.tsx`, `Contact360Helpers.href-seguro.test.tsx`) são
   exatamente "os testes que só existem para eles" que o cartão manda apagar: ambos importavam `Contact360Helpers`,
   apagado neste mesmo commit. Nenhum outro teste foi pulado, afrouxado ou removido.
3. `tests/contracts/_adv_vocabulary-consumers-gaps.test.ts` é um dos "testes correspondentes" do cartão: ele lê o fonte
   de `Contact360Helpers.tsx` por `readFileSync` e falha com ENOENT quando o arquivo é apagado. Não tocar nele deixaria
   a suíte vermelha; a alteração é uma única entrada removida do mapa (a que apontava para o arquivo apagado), nada mais.

## O que NÃO fiz e por quê
- ContactIntelligencePanel não foi tocado (é do CI1, avisado no cartão).
- As menções nos arquivos de `docs/` (auditorias de 30/09 e 07/10, planos de design, PLAN_REGISTRY.json, reauditoria de 03/10) são registro histórico do estado de então e não são código; não estão na lista de arquivos do cartão e não foram alteradas. Se o dono quiser atualizar o inventário, é outro cartão (documentação).
- Não apaguei `src/hooks/crm/useExternalContact360.ts` nem `src/types/contact360.ts`: eles continuam em uso por `ContactHeaderSection.tsx` (useExternalContact360) e pelo hook, fora do escopo deste cartão.
