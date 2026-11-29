Task t_ca710c3e: RD-083 Contatos (redesign): Comparar contatos no novo visual
  status:    running
  assignee:  iris
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_ca710c3e
  max-retries: 2 (default)
  created:   2026-10-12 10:33 by claude
  started:   2026-10-13 01:28

Body:
ESPECIALISTA DA ÁREA: worker (telas). Abra `area-front-componentes` com skill_view antes de editar qualquer arquivo. Depois abra também `afinar-telas`. Comece o relato com a linha `Especialista: worker (telas)`.

PLANO: docs/plans/PLANO_CONTATOS_REDESIGN_100_ETAPAS_2026-10-12.md (e o adendo PLANO_CONTATOS_REDESIGN_REV2_2026-10-12.md, que prevalece)

CONTEXTO: Redesign do módulo Contatos. Fase I · Descobrir, comparar e dialogs, item RD-083 (tamanho M, tipo front). Dependências já integradas: nenhuma específica. Leia a linha RD-083 em docs/plans/PLANO_CONTATOS_REDESIGN_100_ETAPAS_2026-10-12.md (e o adendo PLANO_CONTATOS_REDESIGN_REV2_2026-10-12.md, que prevalece). Objetivo do plano: deixar o módulo Contatos do Zapp Web V2 com o visual do design aprovado (referência em docs/design/contatos-redesign-2026-10-12/: design-estrutura.html, design-contatos.css, design-comportamento.js, MAPA-TOKENS.md, GUIA.md; são SÓ referência: reescreva em React com os componentes e tokens do sistema, nunca copie hex/rgb nem dados de exemplo). Preview: http://localhost:5500/?view=contacts. REGRAS: só tokens do sistema (nenhuma cor literal em componente); Outfit (--font-display) em títulos e Plus Jakarta Sans (--font-sans) no corpo; fonte mínima 11 px; alvo de toque ≥ 40 px; efeitos sutis só com motion-safe e respeito a prefers-reduced-motion; sem animação por item (index * delay); sem listener global de teclado (handler no próprio elemento/janela); timers e rAF com cleanup; AnimatePresence com filho dentro; não reutilizar estado de outro recurso; sem dependência nova. FORA do módulo, sempre: etiquetas/tags (função removida do sistema), botões de copiar, exportar, importar, imprimir, compartilhar, edição em massa, 'Selecionar todos' (seleção só serve para comparar/mesclar, máximo 3), selo de canal. Campo vazio é OMITIDO no card/lista (hoje só 1 em 3.650 contatos tem empresa e nenhum tem cargo no Zapp: esses dados vêm do Singu). Dados de teste só em dev/teste. Todos os requisitos estão NESTE cartão: não dependa de comentários. Convivência com o plano CT (funcional do módulo): os cartões CT-xxx esperam estes itens e vão construir em cima do visual novo; não implemente o conteúdo deles. Nunca nomeie mock com signature/hmac/token. CELULAR PRIMEIRO (decisão Q23 do plano de Contatos): escreva primeiro o layout de 390 px e depois expanda para 768 e 1280+. MEDIDAS DO DESIGN: docs/design/contatos-redesign-2026-10-12/design-medidas.json (alturas e larguras reais em 4 larguras) e as faixas responsivas em docs/design/contatos-redesign-2026-10-12/design-contatos.css; compare com elas, não com números aproximados. Flag: o hook useContactsV2Flags (contacts.v2 e contacts.v2.<área>) existe; este redesign substitui o visual no mesmo componente (sem flag nova) e a reversão é reverter o lote (CT-115 trata a liberação).

O QUE MUDA PARA O VENDEDOR: Comparar 2 ou 3 contatos mostra colunas lado a lado, com as diferenças destacadas.

O QUE FAZER
Reestilize src/components/contacts/ContactCompareDialog.tsx: janela com 2 ou 3 colunas (foto avatar, nome, tipo, e os campos que existirem), linhas de campo alinhadas, valores diferentes destacados com o token, campos vazios como '—', fecha com Esc e devolve o foco. Máximo 3 contatos (a CT-089 aplica o limite na seleção). Nada de exportar nem copiar. TESTES EXISTENTES (revisão 2): este cartão reescreve componentes que já têm testes. Rode os testes listados em ARQUIVOS ANTES de começar e, no MESMO cartão, atualize os que dependem do markup/classes antigos, mantendo a INTENÇÃO de cada teste (regra de negócio, permissão, acessibilidade); não apague teste para passar; contratos já travados (tipografia, alvo de toque com usePointerCoarse, seleção com mesmos tokens nas 3 visões, permissões de exclusão/mesclagem) continuam valendo e devem passar no visual novo.

ARQUIVOS (SÓ estes; qualquer outro no diff é recusa por "diff maior que o título"): src/components/contacts/ContactCompareDialog.tsx, src/components/contacts/__tests__/ContactCompareDialog.redesign.test.tsx (novo), testes existentes: src/components/layout/__tests__/cabecalho-grupo-crm.test.tsx, src/hooks/contacts/__tests__/ContactsView.v2Flags.test.tsx
CRITÉRIO DE PRONTO: Colunas alinhadas; diferenças marcadas; foco devolvido.

ENTREGA: no workspace do cartão (hermes-tarefa-iniciar). Confira no código ATUAL (os cartões anteriores já foram integrados: leia os arquivos que eles criaram) que os pontos existem. Teste que prove a mudança (vermelho antes, verde depois quando houver comportamento novo). Liste no relato TODOS os caminhos do mesmo defeito (git grep) e confira `git diff --stat` contra o título antes do relato. Antes de fechar rode o juiz barato (jev-juiz pronto .tmp/relato.md). Verificação: zapp-verify . --rapido. Feche com hermes-tarefa-fechar "feat(contatos): Comparar contatos no novo visual (RD-083)" .tmp/relato.md.
REGRAS PERMANENTES: nenhuma informação pode sair do sistema (NÃO crie exportar/baixar/copiar tudo/imprimir/compartilhar novos); download de arquivo só pelo caminho existente `useDownloadPermission`; use SÓ as cores que o sistema já tem (tokens primary/success/warning/info/destructive/muted + violeta existente; sem cor nova); efeitos sutis só com `motion-safe:` e respeitando `prefers-reduced-motion`; NÃO indique canal/origem do arquivo ou da mensagem (nada de selo do WhatsApp); sem DDL/Edge Function/migration; sem dependência nova.


Latest summary:
Aguarda integração de RD-070 (liberado automaticamente pelo motor de gatilhos)

Comments (2):
  [2026-10-12 10:33] default: SCHEDULED: Aguarda integração de RD-070 (liberado automaticamente pelo motor de gatilhos)
  [2026-10-12 19:12] default: UNBLOCK: Dependências integradas: PLANO-RD. Liberado pelo motor de gatilhos.

Events (24):
  [2026-10-12 16:11] edited {'fields': ['title', 'body']}
  [2026-10-12 19:12] commented {'author': 'default', 'len': 76}
  [2026-10-12 19:12] unblocked
  [2026-10-13 01:28] [run 11945] claimed {'lock': 'Joaquim:32040', 'expires': 1791866637, 'run_id': 11945}
  [2026-10-13 01:28] [run 11945] spawned {'pid': 28316, 'started_at': '|179186573708'}
  [2026-10-13 01:29] [run 11945] heartbeat
  [2026-10-13 01:30] [run 11945] heartbeat
  [2026-10-13 01:31] [run 11945] heartbeat
  [2026-10-13 01:32] [run 11945] heartbeat
  [2026-10-13 01:33] [run 11945] heartbeat
  [2026-10-13 01:34] [run 11945] heartbeat
  [2026-10-13 01:35] [run 11945] heartbeat
  [2026-10-13 01:36] [run 11945] heartbeat
  [2026-10-13 01:37] [run 11945] heartbeat
  [2026-10-13 01:38] [run 11945] heartbeat
  [2026-10-13 01:39] [run 11945] heartbeat
  [2026-10-13 01:40] [run 11945] heartbeat
  [2026-10-13 01:41] [run 11945] heartbeat
  [2026-10-13 01:42] [run 11945] heartbeat
  [2026-10-13 01:43] [run 11945] heartbeat

Runs (2):
  #11034 scheduled    @iris  0s  2026-10-12 10:33
        → Aguarda integração de RD-070 (liberado automaticamente pelo motor de gatilhos)
  #11945 running      @iris  active  2026-10-13 01:28
