Especialista: worker (telas)

Arquivos tocados:
- src/hooks/integrations/useTalkXSuppression.ts
- src/hooks/integrations/__tests__/useTalkXSuppression.test.tsx (novo, no caminho permitido)
- src/components/talkx/TalkXSuppression.tsx
- src/components/talkx/__tests__/TalkXSuppression.authoring.test.tsx

Sem cherry-pick: o workspace já continha o 5e0ab3b1 via fb3930d03 (decisão do cartão).

Pontos da recusa:
1. removed_at: `.is('removed_at', null)` presente em fetchSuppressionPage; teste "filtra removidos" falha sem ele.
2. Busca: um único `.or(name/email/phone.ilike, { referencedTable: 'contacts' })` com embed `contacts:contact_id!inner` (só quando há busca, para o bloqueio só por telefone continuar na listagem). Removidos o `.or()` do pai e o `contact_id!inner(...)` duplicado de LIST_COLUMNS. Teste confere select, `.or()` e referencedTable.
3. Testes de origem (eq), motivo (ilike), "all" sem filtro, ordenação asc/desc com desempate por id e range.
4. editReasonOptions nunca inclui ''. Teste abre e salva a edição com reason nulo.
5. SuppressionOrderKey sem `status` (derivado, não é coluna); ORDER_KEY_MAP só com colunas reais.

Pendências / limites:
- O teste do hook estava em src/components/talkx/__tests__/useTalkXSuppression.test.tsx (fora da lista). Criei o novo no caminho permitido, mas `git mv`/`git rm` foram negados no sandbox: o arquivo antigo AINDA EXISTE e precisa ser removido (git rm).
- A busca agora cobre só nome/e-mail/telefone do contato; telefone/motivo da própria linha deixam de entrar na busca (limitação do PostgREST sem OR entre pai e embed). TalkXSuppression.phoneOnly (fora da lista) já falhava antes por motivo anterior ao meu diff (falha até no teste sem busca).
- zapp-verify --rapido VERMELHO em tipos: 3 erros novos em useTalkXSuppression.hook-morto.test.ts (fetchTalkXSuppressionActivity / SUPPRESSION_ACTIVITY_EVENT_TYPES inexistentes) — arquivo proibido, preexistente no HEAD (o commit 59e4569bf removeu a baseline). Também falham add/atividade/kpis/Reasons/phoneOnly (fora da lista, preexistentes).
