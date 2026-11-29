Especialista: senior (area-front-componentes)
Cartao: t_76967302 — ticks de entregue/lido do team-chat (PE-69 / t_8979ec6f), [refazer 2 de 2]
Branch: v2/ticks-entregue-lido-team-chat-2610130622-26101613336fed (base dia/2026-10-16)

RESUMO: o Ponto 2 da recusa (estado `failed` sem teste) ficou resolvido e provado por mutacao.
O Ponto 1 (`readBy` sem chamador) NAO se resolve dentro dos ARQUIVOS QUE PODE TOCAR — por isso o
cartao vai a bloqueio, como a propria recusa pediu, com os arquivos exatos listados no Ponto 1.

TRABALHO ANTERIOR TRAZIDO: `git cherry-pick a6f8bd2988 b96c046e92` (branch anterior do cartao).
`git show --stat` dos dois commits: TeamMessageItem.tsx + __tests__/TeamMessageItem.status.test.tsx.
Foram os dois unicos arquivos que entraram; a faixa do cartao-pai (8 commits, ad07fb517) NAO foi
trazida — ela nao serve a nenhum ponto desta recusa (ver Ponto 1: a view dela nao expoe leitores).

--- Ponto 2 da recusa: cobrir em teste o estado `failed` (icone AlertCircle, nome "Falha no envio" e a cor aplicada) ---

O que mudei (arquivo unico: src/components/team-chat/__tests__/TeamMessageItem.status.test.tsx):
  - novo caso `falha no envio: icone de alerta, nome "Falha no envio" e a cor aplicada`;
  - cabecalho do arquivo passa a listar o estado de falha junto dos demais.

O que o teste afirma (chama o componente REAL, sem mock de componente):
  - `screen.getByRole('img', { name: 'Falha no envio' })` (nome acessivel) e `title` igual;
  - `:scope > svg.lucide-circle-alert` — o icone e FILHO DIRETO do wrapper (e o que faz o seletor
    `[&>svg]` da cor alcancar o icone; com o MessageStatus antigo o svg vinha aninhado);
  - a classe de cor sai do DOM real e o token e conferido em src/styles/tokens.css
    (`--primary-foreground` existe: tokens.css:110 e :436), e nao e `text-info` (cor do lido);
  - nenhum `svg.lucide-check` / `svg.lucide-check-check` na tela (nao e estado de sucesso).

VERDE: `bunx vitest run src/components/team-chat/__tests__/TeamMessageItem.status.test.tsx`
  -> Test Files 1 passed (1) / Tests 13 passed (13)

VERMELHO (prova de mutacao no codigo real, .tmp/prova_mutacao.sh; componente restaurado depois de cada uma):
  1) `: AlertCircle` -> `: Check`            -> AssertionError: expected null to be truthy (assertiva do icone)
  2) `[&>svg]:text-primary-foreground` -> `[&>svg]:text-info`
                                             -> AssertionError: expected '[&>svg]:text-info' to contain 'text-primary-foreground'
  3) `failed: 'Falha no envio'` -> `failed: 'Falhou'`  -> falha do caso (nome acessivel/title deixam de bater)
  Depois das tres: `git status --short src/components/team-chat/TeamMessageItem.tsx` vazio (componente intacto).

Nota de honestidade: a primeira versao do meu teste pinava `svg.lucide-alert-circle` e ficou VERMELHA
(AssertionError: expected null to be truthy). Na lucide-react 0.577 o import `AlertCircle` e alias de
`CircleAlert`, cuja classe no DOM e `lucide-circle-alert`. Corrigi a assertiva para a classe real e
documentei o alias no teste.

--- Ponto 1 da recusa: prop `readBy` sem chamador -> BLOQUEIO com os arquivos exatos ---

Medido nesta copia (nada aqui e opiniao, e leitura do codigo):
  - `rg -n "readBy" src` -> so aparece em TeamMessageItem.tsx:42,57,76-78 e no teste. Nenhum chamador.
  - `src/components/team-chat/TeamChatPanel.tsx:154` renderiza `<TeamMessageItem ...>` sem `readBy`
    (arquivo FORA de ARQUIVOS QUE PODE TOCAR, que libera so TeamMessageItem.tsx + testes).
  - `src/hooks/team-chat/useTeamMessages.ts` (146 linhas) monta a lista pela RPC
    `get_team_messages_page`; os `Returns` em src/integrations/supabase/types.ts:11364-11379 NAO trazem
    `status` nem leitores (o comentario do hook, linhas 18-22, ja registra isso: status fica em 'sent').
  - A view do cartao-pai (supabase/migrations/20261009214931_team_message_read_state_view.sql,
    commit 522423ef9a/ad07fb517) expoe `member_count`, `read_count`, `all_read` — NENHUM NOME de quem leu.
    O hook `src/hooks/team-chat/useTeamReadState.ts` do mesmo cartao NAO existe nesta copia (nao veio no
    cherry-pick desta faixa) e, mesmo trazido, so devolve contagem — nao preenche `readBy`.
  - O dado existe e e alcancavel: `public.team_message_receipts` (profile_id, status) e a policy
    `"Conversation members can read receipts"` (supabase/migrations/20260928430000_team_chat_fix_policies_to_authenticated.sql)
    ja deixa o membro da conversa ler os recibos dos outros membros.

Arquivos exatos que faltam (e o que cada um precisa):
  1. supabase/migrations/<nova>_team_message_read_state_leitores.sql — nova view/RPC que devolva os
     LEITORES por mensagem (hoje a view do cartao-pai so conta): `team_message_receipts` status='read',
     profile_id <> m.sender_id, JOIN `profiles` para o nome, agregado por message_id.
  2. src/integrations/supabase/types.ts — regenerar para o novo objeto (a view/`Returns` acima).
  3. src/hooks/team-chat/useTeamReadState.ts — trazer do cartao-pai (commit 522423ef9a) e passar a
     devolver os NOMES de quem leu, nao so read_count/all_read.
  4. src/hooks/team-chat/useTeamMessages.ts — expor esse mapa por mensagem ao lado da lista.
  5. src/components/team-chat/TeamChatPanel.tsx:154 — passar `readBy={...}` no render do TeamMessageItem.
  Decisao que nao e minha: expor QUEM leu a mensagem (dado de leitura de terceiros) e decisao de produto;
  e o cartao libera so o componente + testes. Por isso: bloqueio pelo motivo que a recusa pediu
  ("para que o dono amplie o escopo ou crie o cartao de banco").

A prop `readBy` fica no componente como contrato da ligacao pendente (documentada nas linhas 40-42 e 72-78),
com os testes do refazer 1 (tooltip/nome com nomes, lista vazia, conversa direta) — nada removido.

--- Arquivos do diff (git diff --name-only dia/2026-10-16...HEAD, colado do comando) ---
src/components/team-chat/TeamMessageItem.tsx
src/components/team-chat/__tests__/TeamMessageItem.status.test.tsx

`git diff --stat dia/2026-10-16...HEAD`: 2 files changed, 254 insertions(+), 8 deletions(-).
Os dois sao exatamente os de ARQUIVOS QUE PODE TOCAR. Nada de SQL, manifesto, guarda ou CI no diff.

--- Verificacao (comando e resultado reais) ---
`zapp-verify . --rapido`
  OK      db_guard        0s
  OK      tipos         149s
  OK      lint            1s
  OK      migrations      0s
  AVISO   banco_local  NAO VERIFICADO: sem nome de conjunto (passe o nome como terceiro argumento)
  VERIFY: VERDE SEM BANCO (150s)
(o diff nao toca SQL, entao a checagem de banco nao se aplica)

--- Segunda passada (defeito NOVO do meu diff) ---
  - unico arquivo que EU mudei nesta rodada foi o teste; o componente esta exatamente como o refazer 1 o deixou;
  - nenhum chamador precisou mudar (`rg -n "<TeamMessageItem" src` -> so TeamChatPanel.tsx:154, nao tocado);
  - sem efeito duplicado (aviso/log/escrita), sem arquivo de guarda/manifesto/CI, nada fora do titulo.
