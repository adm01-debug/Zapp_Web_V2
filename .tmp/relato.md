Especialista: senior (area-front-hooks)

Ponto 1: Rebase do commit aprovado 60295f0a9e86 na ponta atual
- Trouxe o commit aprovado com cherry-pick sem commit e resolvi o conflito em src/components/inbox/FileUploader.tsx.
- Resolução: preservei o comportamento aprovado de retry individual/global e preservação do anexo; na região conflitante mantive o botão de remover no formato que já estava na branch atual (h-7/w-7), porque o cartão mandava preservar o que já entrou na branch quando houvesse decisão de conflito.
- Arquivos tocados: src/components/inbox/useFileUploadLogic.ts, src/components/inbox/FileUploader.tsx, src/components/inbox/__tests__/FileUploader.retry-envio.test.tsx, .tmp/relato.md.

Ponto 2: Não acrescentei comportamento além da entrega aprovada
- A resolução ficou restrita ao comportamento já aprovado: item com falha continua na fila, retry reusa o mesmo arquivo/id lógico, enviados saem da fila, prévias são revogadas ao fechar/remover/desmontar.
- Não toquei em Talk X nem em RealtimeInboxView apesar do full apontar falhas antigas fora do escopo.

Ponto 3: Provas executadas
- Vermelho sem a correção de produção: `bun run test src/components/inbox/__tests__/FileUploader.retry-envio.test.tsx` com FileUploader.tsx/useFileUploadLogic.ts restaurados para HEAD -> RED_RC=1; 5 failed | 1 passed; falhas em "Tentar de novo" ausente, diálogo fechado e prévia não revogada.
- Verde com a correção: `bun run test src/components/inbox/__tests__/FileUploader.retry-envio.test.tsx` -> Test Files 1 passed (1); Tests 6 passed (6).
- Verificação rápida: `zapp-verify . --rapido` -> OK db_guard; OK tipos; OK lint; OK migrations; VERIFY: VERDE SEM BANCO.
- Verificação completa: `zapp-verify full .` rodou 1603s e ficou vermelha em testes. O juiz classificou como pre_existing (certeza 0.94). Confirmei na base sem meu diff: `bun run test src/components/talkx/__tests__/RuleValueInput.test.tsx` já falha por não encontrar o botão "Novo segmento"; `bun run test src/components/inbox/__tests__/RealtimeInboxView.selectedMessagesError.test.tsx` já falha por erro de WebSocket/undici. Não corrigi por estar fora do escopo e/ou não fazer parte da entrega aprovada.

Lista exata de arquivos do diff
.tmp/relato.md
src/components/inbox/FileUploader.tsx
src/components/inbox/__tests__/FileUploader.retry-envio.test.tsx
src/components/inbox/useFileUploadLogic.ts

O que não fiz
- Não tornei `zapp-verify full .` verde porque as falhas restantes foram reproduzidas na base sem meu diff e incluem Talk X fora dos arquivos permitidos. Registrei a causa e mantive o escopo do refazer/rebase aprovado.
