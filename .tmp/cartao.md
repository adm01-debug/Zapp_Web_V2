# t_d74c3c91 — [refazer 1] TL-165 Talk X: corrigir hook de supressão server-side e modal sem motivo
· área hooks ·

REFAZER (rodada 1 de 2). A entrega anterior foi recusada e nada entrou.

MOTIVO DA RECUSA (literal): A listagem nova não filtra `removed_at is null`, então o contato removido continua na tabela, e a busca e os filtros no servidor não têm teste nenhum. Há também um crash latente no modal de edição.

TRABALHO ANTERIOR
Branch anterior: `v2/t-195e4bac-2610090422d998`.
Commit anterior: `5e0ab3b1f10076ca71309223514004db8187b87a`.
No workspace novo, traga esse commit com `git cherry-pick` e corrija só os pontos abaixo.

PROBLEMA
`fetchSuppressionPage` perdeu o filtro `.is('removed_at', null)`, então registros removidos podem aparecer na tabela e o total diverge do KPI. A busca server-side mistura colunas do registro pai com campos do embed `contacts:contact_id` dentro de `.or()`, o que não restringe corretamente as linhas do pai no PostgREST. Os testes existentes capturam handlers mas não conferem busca, filtros de origem/motivo nem desempate de ordenação. Além disso, o modal de edição pode quebrar quando `row.reason` é `null`, porque `editReasonOptions` inclui valor vazio para o Radix Select, e `SuppressionOrderKey` aceita `status`, que não é coluna ordenável real.

ARQUIVOS QUE PODE TOCAR
- src/hooks/integrations/useTalkXSuppression.ts
- src/hooks/integrations/__tests__/useTalkXSuppression.test.tsx (novo, se o teste do hook ainda não existir)
- src/components/talkx/TalkXSuppression.tsx
- src/components/talkx/__tests__/TalkXSuppression.authoring.test.tsx
- src/components/talkx/__tests__/TalkXSuppression.contactSearch.test.tsx
- src/components/talkx/__tests__/TalkXSuppression.list.test.tsx
- src/components/talkx/__tests__/TalkXSuppression.states.test.tsx
Fora desta lista: não tocar. Achado em outro arquivo vira comentário no cartão.

O QUE NÃO MUDAR
- Não criar migration, Edge Function, dependência nova, exportação/importação ou edição em massa.
- Não afrouxar nem remover teste existente.
- Não ampliar a UI fora do defeito recusado.

CRITÉRIO DE PRONTO
1. `fetchSuppressionPage` exclui registros com `removed_at` preenchido e há teste que falha sem esse filtro.
2. A busca restringe de fato a listagem usando o embed/relacionamento correto, sem depender de `.or()` que misture recurso pai com embed de forma ineficaz; há teste que confere a chamada server-side gerada.
3. Há teste com asserções para filtro de origem, filtro de motivo e ordenação, incluindo desempate por `id`.
4. `editReasonOptions` não inclui string vazia quando `row.reason` é nulo; abrir/editar registro sem motivo fica coberto por teste.
5. `SuppressionOrderKey` não repassa `status` direto para `.order()`; use apenas colunas reais ou mapeamento explícito coberto por teste.
6. O relato começa com `Especialista: worker (telas)`, lista todos os arquivos tocados e explica como cada ponto da recusa foi resolvido.
7. `zapp-verify . --rapido` verde.

Antes de fechar, rode `jev-juiz pronto .tmp/relato.md` se o fluxo do executor não fizer isso automaticamente.

## Notas do supervisor (comentários, valem como orientação)
- Trazer APENAS o commit 5e0ab3b1f10076ca71309223514004db8187b87a com `git cherry-pick`; resolver conflitos à mão só nos 7 arquivos permitidos.
- Não tocar em phoneOnly, talkxStates.matrix, TalkXPaginacao.tamanhoPagina nem apagar useTalkXSuppression.test.ts (.ts antigo).
- Não usar `rm -rf` nem `git checkout HEAD -- .`. Se o fechar reclamar de untracked de outras tarefas, registrar no relato, não apagar.
- Busca por contato com embed `contacts:contact_id!inner` e `referencedTable`, sem `.or()` misturando pai e embed; teste da chamada gerada.
- Criar `useTalkXSuppression.test.tsx` com mock encadeável do supabase registrando `is`, `eq`, `or`/`ilike`, `order`, `range`.
- Não consultar banco de produção; se precisar de dados, banco local e supabase/migrations.
