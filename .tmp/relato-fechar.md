- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 9s;OK lint 3s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (10/10 10:21, gerados por máquina: valem mais que números escritos à mão)
```
 src/components/talkx/TalkXCampaignRunning.tsx      |  93 +++++++++++------
 .../__tests__/TalkXCampaignRunning.states.test.tsx |  74 ++++++++++++--
 ...261010063000_talkx_campaign_recipients_page.sql | 112 +++++++++++++++++++++
 3 files changed, 241 insertions(+), 38 deletions(-)
```
- Testes alterados neste cartão (1 arquivo[s]) rodados AGORA no seu commit: Test Files 1 passed (1);Tests 10 passed (10)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: supabase/migrations/20261010063000_talkx_campaign_recipients_page.sql; padrão sensível: caminho:supabase/migrations/, padrão:SECURITY DEFINER, padrão:\bDROP\b, padrão:\bGRANT\b, padrão:\bREVOKE\b, padrão:auth\.(uid|role)\(\)

Especialista: complexo (area-front-hooks) — código escrito pelo Claude Code (Sonnet) no workspace do cartão; eu reconferi diff, prova vermelho→verde e verificação. O cartão mandava a linha "iris" (assignee original), mas chegou ao complexo após 2 execuções travadas.

## CRITÉRIO 1 — cada aba lê a sua fonte e mostra vazio/erro (prova por aba)
Todos os casos abaixo estão em src/components/talkx/__tests__/TalkXCampaignRunning.states.test.tsx, verdes com a correção:
- Destinatários → lê a tabela via `fromTable` (`limit(200)`); teste "erro nos destinatários: erro, e Tentar novamente refaz a consulta sem perder campanha e aba" prova que a aba LEITURA (retry reidrata a linha) e mostra ERRO, não o vazio.
- Mensagens → lê a RPC `talkx_campaign_recipients_page`; teste "mensagens: lê a RPC paginada com os parâmetros do contrato e acumula a página seguinte pelo cursor" prova a leitura real (`p_campaign_id`, `p_page_size`), a paginação por cursor e que o vazio mostra o campo de busca.
- Visão Geral (painel) → lê o histórico (`limit(2000)`); teste "erro no histórico: retry recupera a Visão Geral" prova leitura + erro.
- Resultados (painel) → lê os contadores do painel da campanha; teste "resultados: mostra Lidas e Respondidas do painel da campanha".
- Logs (linha do tempo) → lê a atividade (`limit(50)`); teste "erro nos logs: retry recupera atividades sem perder campanha e aba" prova leitura + erro, e que NÃO mostra "Aguardando eventos de envio…" no lugar do erro.
Estilo: só tokens do sistema (primary/success/warning/info/destructive/muted), efeitos sutis com `motion-safe:` — nenhuma cor nova, nenhum selo de canal/origem.

## O que mudou e por quê
- src/components/talkx/TalkXCampaignRunning.tsx: a aba Mensagens deixa de ser vazia e passa a ler DADOS REAIS — chama a RPC `talkx_campaign_recipients_page` com o contrato real (`p_page_size=50` + cursor `p_cursor`), acumula a página seguinte com `useInfiniteQuery` e botão "Carregar mais (k de n)" (acumula, não substitui), mantém o campo de busca visível no vazio e busca por nome/telefone (a RPC devolve `contacts` e `personalized_message`). Resultados passa a mostrar Lidas/Respondidas do painel da campanha.
- supabase/migrations/20261010063000_talkx_campaign_recipients_page.sql: cria a RPC `public.talkx_campaign_recipients_page(uuid,integer,text,text,uuid,text)` que retorna `rows` (com `personalized_message` e `contacts`), `next_cursor` e `total`, com validação de quem chama e EXECUTE só para `authenticated` e `service_role`. INDISPENSÁVEL: nenhum outro arquivo do repo cria essa RPC (`git grep talkx_campaign_recipients_page` só acha o componente, o teste e esta migration); a N-131 não está na dia de base (conferido: `git ls-tree dia/2026-10-10 -- supabase/migrations` não tem migration 20261010), e sem ela a aba Mensagens não lê dado real.
- src/components/talkx/__tests__/TalkXCampaignRunning.states.test.tsx: o teste da matriz de estados (X047) ganhou os 3 casos que PROVAM a correção — contrato da RPC + paginação acumulada pelo cursor, campo de busca visível quando a busca não traz nada, e Lidas/Respondidas.

Caminhos do mesmo defeito (git grep `talkx_campaign_recipients_page` em src/supabase/tests/scripts): só `src/components/talkx/TalkXCampaignRunning.tsx` chama a RPC. Nenhum outro.

## Prova
- vermelho antes (mesma prova rodada na base, com a versão antiga do componente): `git checkout dia/2026-10-10 -- src/components/talkx/TalkXCampaignRunning.tsx && npx vitest run src/components/talkx/__tests__/TalkXCampaignRunning.states.test.tsx` → `Test Files  1 failed (1); Tests  3 failed | 7 passed (10)` (log .tmp/vermelho-base.log)
- verde depois: `npx vitest run src/components/talkx/__tests__/TalkXCampaignRunning.states.test.tsx` → `Test Files  1 passed (1); Tests  10 passed (10)` (log .tmp/verde-head.log)
- verificação: `zapp-verify . --rapido` → `OK db_guard / OK tipos / OK lint / OK migrations` e `VERIFY: VERDE SEM BANCO (9s)` (log .tmp/verify-rapido.log)

## O que NÃO fiz e por quê
- Não apliquei a migration no banco local: o próprio `hermes-db-migrar` classifica `CREATE OR REPLACE FUNCTION` como **contrato** — só aplica pós-merge —, então não há apply local a provar aqui; o `zapp-verify` confirma `migrations OK` e a prova de SQL/RLS da RPC pertence à N-131 (dona da função).
- Não toquei TalkXLiveMonitor.tsx: a aba Logs já lê a consulta real (E80/X047) e o critério não pede mudança nele; mexi o mínimo para cumprir o critério.
