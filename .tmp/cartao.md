# Cartão t_f819fa6f — N-132 Talk X: abas Mensagens, Resultados e Logs com dados reais

ESPECIALISTA DA ÁREA: iris (telas). Comece o relato com a linha `Especialista: iris`.

PROBLEMA (P3; lista aprovada pelo Joaquim em 09/10, N-132; fonte: X155)
As outras abas da campanha deixam de ser vazias.

EVIDÊNCIA (conferida em 09/10 na dia/2026-10-09 — confira de novo no código ATUAL antes de editar; se já estiver feito, feche SEM commit com a prova arquivo:linha):
- o que falta (inventário X155): Destinatários: `TalkXRecipientsTable` em modo completo (todas as colunas, ações de X151, paginação). Mensagens: mesma RPC com a mensagem inteira, filtro por status e busca, paginação por cursor, mantendo a regra de `talkxMessageSnapshot.ts`. Resultados: números do painel — total, enviadas, entregues, lidas, respondidas, falhas,…
- evidência do inventário: src/components/talkx/TalkXCampaignRunning.tsx, src/components/talkx/TalkXLiveMonitor.tsx
- plano de origem: docs/talkx/PLANO_TALKX_V4_200_ETAPAS_2026-10-01.md

O QUE FAZER
Talk X: abas Mensagens, Resultados e Logs com dados reais. O critério abaixo diz o que precisa ficar provado; faça o MÍNIMO que o cumpre, sem refatorar o que não é do cartão.

ARQUIVOS ESPERADOS: src/components/talkx/TalkXCampaignRunning.tsx, src/components/talkx/TalkXLiveMonitor.tsx, e os testes ao lado deles.
RECUSA CERTA: (a) commit que é de outro cartão; (b) commit quando a correção já existe (aí feche sem commit, com prova); (c) config/README/workflow global que o cartão não cita; (d) arquivo de outro módulo sem explicar no relato por que é indispensável.

CRITÉRIO DE PRONTO
1. Teste do componente: cada aba lê sua RPC (destinatários, painel, linha do tempo) e mostra vazio/erro; só tokens; motion-safe.
2. O teste falha sem a correção e passa com ela (vermelho→verde numa worktree da base), com o log citado no relato.
3. Nada fora do título; `zapp-verify . --rapido` verde; diff abaixo de 25 mil caracteres (se não couber, entregue a 1ª parte e liste o resto como NÃO FEITO, sem cortar teste).

ORDEM: este cartão só começa depois de N-131 (mexem nos mesmos arquivos ou são pré-requisito). Ao começar, parta da dia ATUAL, que já tem a entrega deles.

ENTREGA: no workspace do cartão (hermes-tarefa-iniciar). Liste no relato TODOS os caminhos do mesmo defeito (git grep) e corrija só os do cartão; os outros viram comentário. Confira `git diff --stat` contra o título antes do relato. Antes de fechar rode o juiz barato (jev-juiz pronto .tmp/relato.md). Verificação: zapp-verify . --rapido.
REGRAS PERMANENTES: nenhuma informação pode sair do sistema (NÃO crie exportar/baixar/copiar tudo/imprimir/compartilhar novos); download de arquivo só pelo caminho existente `useDownloadPermission`; use SÓ as cores que o sistema já tem (tokens primary/success/warning/info/destructive/muted + violeta existente; sem cor nova); efeitos sutis só com `motion-safe:` e respeitando `prefers-reduced-motion`; NÃO indique canal/origem do arquivo ou da mensagem (nada de selo do WhatsApp); nada em produção (push/PR/deploy/migration no banco real são do integrador com autorização do dono); sem dependência nova.

## ESTADO ATUAL DO WORKSPACE (da tentativa anterior que crashou)
- Já existe 1 commit em cima da dia: `4cd9a70cc fix(talkx): remover setState em useEffect para passar no lint ratchet`, que na verdade contém a implementação desta tarefa (mensagem/resultados/paginação) — a mensagem do commit está errada e precisa ser corrigida no final.
- TabMessages usa RPC `talkx_campaign_recipients_page` com filtro/busca/cursor.
- TabResults já ganhou Lidas/Respondidas; TalkXLiveKpiRow e useTalkXMonitor receberam read_count/read_at.
- TabLogs já usa consulta real (E80/X047).
- VERIFICAR: critério 1 (teste por aba lendo sua RPC) e critério 2 (vermelho→verde) — hoje o teste cobre estados (loading/erro/vazio) mas pode não provar red→green. Complete o que faltar. NÃO refatore fora do cartão.
