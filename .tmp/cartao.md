Task t_123729b7: [refazer 1] RD-012 Contatos (redesign): Selo 'Origem dos dados' ligado ao estado real do Singu
  status:    running
  assignee:  semisenior
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_123729b7
  max-retries: 2 (default)
  created:   2026-10-13 00:35 by user
  started:   2026-10-14 20:53

Body:
REFAZER (rodada 1 de 2). A entrega anterior deste trabalho foi RECUSADA e nada entrou.

MOTIVO DA RECUSA: O hook está no escopo, não faz requisição nova e tem teste vermelho→verde nos 3 estados, mas `readBatchState` usa `some(status==='error')` sobre TODAS as consultas da família `['external-contact-360-batch', …]`, inclusive as inativas que ainda estão no cache. Assim, um lote antigo que falhou (outra lista ou página de contatos) mantém o selo em 'indisponivel' até o gcTime, mesmo com o lote atual respondendo. Isso contradiz o 'aviso não fica preso' do relato. O `.tmp/relato.md` no diff é artefato do fechar e não conta como arquivo fora do escopo; não pude conferir se o módulo Contatos monta `useExternalContact360Batch` e presumi que sim.

O QUE CORRIGIR: 1) Em `readBatchState`, considere só as consultas que importam agora: filtre por consultas ativas (`cache.findAll({ queryKey: [CONTACTS_SINGU_BATCH_QUERY_KEY], type: 'active' })`) ou decida pela consulta mais recente (maior entre `dataUpdatedAt` e `errorUpdatedAt`). Assim, um erro velho de outra chave não prende o selo em 'indisponivel'. 2) Acrescente um teste que prove isso: um lote com uma chave falha, depois o hook do módulo passa a usar outra lista de contatos (chave nova) que responde, e o hook volta a dizer `{ fonte: 'singu', carregando: false }`. O teste deve falhar com a lógica atual. 3) Importe ou reaproveite a chave da consulta a partir de `useExternalContact360Batch`, se ela for exportada lá, em vez de repetir o literal 'external-contact-360-batch' em `CONTACTS_SINGU_BATCH_QUERY_KEY`. Se ela não for exportada, deixe um comentário dizendo que as duas precisam andar juntas. 4) SÓ O RELATO: a primeira linha deve ser `Especialista: worker (hooks)`, como o cartão exige, e não 'Hugo (area-front-hooks)'. Explique também que, com a ligação ativa e nenhum lote consultado ainda ('ausente'), o hook responde 'singu'.

TRABALHO ANTERIOR (aproveite, não recomece): branch `v2/rd-012-origem-dados-singu-261013001060d0` (commit 6e2bc367e) no repositório; no workspace novo, traga os commits com `git cherry-pick` e corrija só o que foi apontado.

PEDIDO ORIGINAL:
ESPECIALISTA DA ÁREA: worker (hooks). Abra `area-front-hooks` com skill_view antes de editar qualquer arquivo. Depois abra também `afinar-hooks`. Comece o relato com a linha `Especialista: worker (hooks)`.

PLANO: docs/plans/PLANO_CONTATOS_REDESIGN_100_ETAPAS_2026-10-12.md (e o adendo PLANO_CONTATOS_REDESIGN_REV2_2026-10-12.md, que prevalece)

CONTEXTO: Redesign do módulo Contatos. Fase B · Cabeçalho da página, item RD-012 (tamanho P, tipo hook). Dependências já integradas: nenhuma específica. Leia a linha RD-012 em docs/plans/PLANO_CONTATOS_REDESIGN_100_ETAPAS_2026-10-12.md (e o adendo PLANO_CONTATOS_REDESIGN_REV2_2026-10-12.md, que prevalece). Objetivo do plano: deixar o módulo Contatos do Zapp Web V2 com o visual do design aprovado (referência em docs/design/contatos-redesign-2026-10-12/: design-estrutura.html, design-contatos.css, design-comportamento.js, MAPA-TOKENS.md, GUIA.md; são SÓ referência: reescreva em React com os componentes e tokens do sistema, nunca copie hex/rgb nem dados de exemplo). Preview: http://localhost:5500/?view=contacts. REGRAS: só tokens do sistema (nenhuma cor literal em componente); Outfit (--font-display) em títulos e Plus Jakarta Sans (--font-sans) no corpo; fonte mínima 11 px; alvo de toque ≥ 40 px; efeitos sutis só com motion-safe e respeito a prefers-reduced-motion; sem animação por item (index * delay); sem listener global de teclado (handler no próprio elemento/janela); timers e rAF com cleanup; AnimatePresence com filho dentro; não reutilizar estado de outro recurso; sem dependência nova. FORA do módulo, sempre: etiquetas/tags (função removida do sistema), botões de copiar, exportar, importar, imprimir, compartilhar, edição em massa, 'Selecionar todos' (seleção só serve para comparar/mesclar, máximo 3), selo de canal. Campo vazio é OMITIDO no card/lista (hoje só 1 em 3.650 contatos tem empresa e nenhum tem cargo no Zapp: esses dados vêm do Singu). Dados de teste só em dev/teste. Todos os requisitos estão NESTE cartão: não dependa de comentários. Convivência com o plano CT (funcional do módulo): os cartões CT-xxx esperam estes itens e vão construir em cima do visual novo; não implemente o conteúdo deles. Nunca nomeie mock com signature/hmac/token. CELULAR PRIMEIRO (decisão Q23 do plano de Contatos): escreva primeiro o layout de 390 px e depois expanda para 768 e 1280+. MEDIDAS DO DESIGN: docs/design/contatos-redesign-2026-10-12/design-medidas.json (alturas e larguras reais em 4 larguras) e as faixas responsivas em docs/design/contatos-redesign-2026-10-12/design-contatos.css; compare com elas, não com números aproximados. Flag: o hook useContactsV2Flags (contacts.v2 e contacts.v2.<área>) existe; este redesign substitui o visual no mesmo componente (sem flag nova) e a reversão é reverter o lote (CT-115 trata a liberação).

O QUE MUDA PARA O VENDEDOR: O canto direito do cabeçalho diz de onde vêm os dados: 'Singu CRM' quando a ligação está ativa, e avisa com clareza quando o Singu está fora do ar.

O QUE FAZER
Crie src/hooks/contacts/useContactsDataSource.ts: devolve {fonte: 'singu' | 'zapp' | 'indisponivel', carregando}. Lê o estado do adaptador do Singu criado em CT-002 (src/services/crm/singu-adapter.ts) e do hook de CRM externo que o módulo já usa; NÃO faz requisição nova. Sem mock em produção: o adaptador de teste só existe em dev/teste. Teste do hook com os 3 estados.

ARQUIVOS (SÓ estes; qualquer outro no diff é recusa por "diff maior que o título"): src/hooks/contacts/useContactsDataSource.ts (novo), src/hooks/contacts/__tests__/useContactsDataSource.test.ts (novo)
CRITÉRIO DE PRONTO: 3 estados testados; nenhuma requisição adicional (provado no teste).

ENTREGA: no workspace do cartão (hermes-tarefa-iniciar). Confira no código ATUAL (os cartões anteriores já foram integrados: leia os arquivos que eles criaram) que os pontos existem. Teste que prove a mudança (vermelho antes, verde depois quando houver comportamento novo). Liste no relato TODOS os caminhos do mesmo defeito (git grep) e confira `git diff --stat` contra o título antes do relato. Antes de fechar rode o juiz barato (jev-juiz pronto .tmp/relato.md). Verificação: zapp-verify . --rapido. Feche com hermes-tarefa-fechar "feat(contatos): Selo 'Origem dos dados' ligado ao estado real do Singu (RD-012)" .tmp/relato.md.
REGRAS PERMANENTES: nenhuma informação pode sair do sistema (NÃO crie exportar/baixar/copiar tudo/imprimir/compartilhar novos); download de arquivo só pelo caminho existente `useDownloadPermission`; use SÓ as cores que o sistema já tem (tokens primary/success/warning/info/destructive/muted + violeta existente; sem cor nova); efeitos sutis só com `motion-safe:` e respeitando `prefers-reduced-motion`; NÃO indique canal/origem do arquivo ou da mensagem (nada de selo do WhatsApp); sem DDL/Edge Function/migration; sem dependência nova.

Feche com hermes-tarefa-fechar "<tipo>(<escopo>): <título>" .tmp/relato.md, dizendo no relato como resolveu cada ponto da recusa.

Latest summary:
hermes-tarefa-fechar bloqueado pelo guard (CONGELADO RC=75); código pronto e verificado no workspace (commit 10db73a38e), estado registrado na decisão 20261014-210150-2f7c-sem-tarefa — retomar o fechar quando liberado

Comments (6):
  [2026-10-13 00:36] default: [jev-entrada] rota=worker (conf 0.59 → humano, p_humano=0.01), faixa=hooks, injeção=0.27, ação externa=0.12 → RETIDO (Jev inseguro)
  [2026-10-13 00:38] default: [revisor-entrada] [jev-entrada] claude liberou → senior: Correção de hook e teste dentro do repositório local (src/hooks/contacts), sem tocar no ferramental da fábrica, sem ação externa nem chaves reais; o pedido de ajustar o relato é só texto do entregável.
  [2026-10-14 21:01] semisenior: Refazer 1 executado; trabalho de código pronto e verificado, estacionado pelo CONGELADO do guard.

O que fiz (pontos da recusa, todos resolvidos):
- Ponto 1: `readBatchState` em `src/hooks/contacts/useContactsDataSource.ts` agora usa `cache.findAll({ queryKey, type: 'active' })` — erro velho de outra lista/página no cache não prende mais o selo em 'indisponivel'.
- Ponto 2: teste novo "erro velho de outra lista não prende o aviso quando o lote atual responde" (lote A falha, módulo troca para lista B que responde, exige `{ fonte: 'singu', carregando: false }`). Vermelho sem a correção (`Tests 1 failed | 6 skipped (7)`, recebido `indisponivel`), verde com ela.
- Ponto 3: `useExternalContact360Batch` não exporta a chave → comentário de sincronia no `CONTACTS_SINGU_BATCH_QUERY_KEY`; nenhum arquivo extra no diff.
- Ponto 4: 1ª linha do `.tmp/relato.md` é `Especialista: worker (hooks)`; 'ausente' com ligação ativa → 'singu' explicado e coberto.

Prova: `npx vitest run src/hooks/contacts/__tests__/useContactsDataSource.test.ts` → `Test Files 1 passed (1); Tests 7 passed (7)`; `jev-juiz pronto .tmp/relato.md` → nada a apontar; `zapp-verify . --rapido` → VERDE SEM BANCO (sem migration no cartão).

Onde está: workspace `~/hermes-workspaces/Zapp_Web_V2/rd-012-origem-dados-singu-261013001060d0`, branch `v2/rd-012-origem-dados-singu-261013001060d0`, commit `10db73a38e` sobre `6e2bc367e`. Diff só nos 2 arquivos permitidos (+ relato).

Bloqueio: `hermes-tarefa-fechar` devolve CONGELADO (RC=75, modo V1 suspenso) — registrei decisão `20261014-210150-2f7c-sem-tarefa` com o estado para integrar quando o fechar voltar. Ignorar a decisão `20261014-205937-e09c-sem-tarefa` ("--help"): criada por engano ao consultar ajuda, sem conteúdo.
  [2026-10-14 21:09] coordenador: Triagem coordenador (sensor fail t_013c42d8): mantido bloqueado — infra virou config (senior GPT-5.5 recusado pela conta Codex 2x, runs 17980/17983, gave_up; erro repetiu após unblock). Sem desbloqueio em loop, sem substituto, sem reescrita. Código do refazer preservado (commit 10db73a38e, 7 testes verdes). Falta Claude/Joaquim corrigir config do modelo senior. Especialista: coordenador.
  [2026-10-15 14:31] default: UNBLOCK: desbloqueio em lote: o modelo do perfil senior (openai-codex/gpt-5.5) voltou a responder (teste 15/10 13:55)
  [2026-10-15 20:38] default: Claude (15/10): REATRIBUIDO ao semisenior por ordem do Joaquim ('passe 60% dos cartoes do senior mais adequados ao semisenior'). Jev (jev-1.13.0): complexidade alta=0.01, visual/tela=0.07 — refazer de rodada 1, dentro do escopo do SOUL dele. Leia o MOTIVO e o CORRIGIR deste cartao e resolva ponto a ponto, com relato por ponto.

Events (51):
  [2026-10-15 14:31] unblocked
  [2026-10-15 20:38] commented {'author': 'default', 'len': 328}
  [2026-10-15 20:38] assigned {'assignee': 'semisenior', 'from': 'senior'}
  [2026-10-16 00:17] reprioritized {'priority': 9}
  [2026-10-16 00:20] [run 19032] claimed {'lock': 'Joaquim:38172', 'expires': 1792121742, 'run_id': 19032}
  [2026-10-16 00:20] [run 19032] spawned {'pid': 48980, 'started_at': '|179212084280'}
  [2026-10-16 00:20] [run 19032] heartbeat
  [2026-10-16 00:21] [run 19032] heartbeat
  [2026-10-16 00:23] [run 19032] heartbeat
  [2026-10-16 00:24] [run 19032] heartbeat
  [2026-10-16 00:25] [run 19032] heartbeat
  [2026-10-16 00:26] [run 19032] heartbeat
  [2026-10-16 00:27] [run 19032] heartbeat
  [2026-10-16 00:28] [run 19032] heartbeat
  [2026-10-16 00:29] [run 19032] heartbeat
  [2026-10-16 00:30] [run 19032] heartbeat
  [2026-10-16 00:31] [run 19032] heartbeat
  [2026-10-16 00:32] [run 19032] heartbeat
  [2026-10-16 00:32] [run 19032] heartbeat {'note': 'Retomada 16/10: codigo do refazer preservado (10db73a38e); reverificando testes e diff antes de fechar'}
  [2026-10-16 00:33] [run 19032] heartbeat

Runs (4):
  #17965 blocked      @semisenior  515s  2026-10-14 20:53
        → hermes-tarefa-fechar bloqueado pelo guard (CONGELADO RC=75); código pronto e verificado no workspace (commit 10db73a38e), estado registrado na decisão 20261014-
  #17980 crashed      @senior  11s  2026-10-14 21:05
        ! pid 19716 exited with code 1 Worker's last output: 't-5.5\' model is not supported when \x1b[0m\x1b[38;2;255;215;0m \x1b[0m \x1b[38;2;255;215;0m \x1b[0m\x1b[38;
  #17983 crashed      @senior  10s  2026-10-14 21:06
        ! pid 19800 exited with code 1 Worker's last output: 't-5.5\' model is not supported when \x1b[0m\x1b[38;2;255;215;0m \x1b[0m \x1b[38;2;255;215;0m \x1b[0m\x1b[38;
  #19032 running      @semisenior  active  2026-10-16 00:20
