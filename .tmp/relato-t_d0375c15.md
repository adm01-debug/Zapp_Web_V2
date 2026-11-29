Especialista: worker (testes)

Refazer 1 do TL-175D-c (regua teclado/axe em e2e/talkx-visual.spec.ts). Diff contra a entrega recusada (commit 2bce0b2a3 da branch v2/regua-axe-teclado-talkx-2610120800ebbf): 1 arquivo, +32/-8, patch em .tmp/refazer-t_d0375c15.patch. Sem workspace proprio (hermes-tarefa-iniciar devolve CONGELADO exit 75, mesmo bloqueio registrado em t_ebcad0ef); o fix foi aplicado e medido no checkout da entrega recusada e segue nao-commitado no worktree para o dono commitar.

Ponto 1 — fluxo 08->09 vermelho: SKIP JUSTIFICADO (interceptar talkx_recipients e inviavel, como a recusa previa como alternativa).
O que mudei: test.skip(true) no teste da tela 09 e no teste do Esc do mesmo fluxo, com o motivo medido no proprio skip (2 skips no run).
Por que inviavel (prova, nao hipotese): a elegibilidade do wizard vem de countAudience -> supabase.rpc('talkx_resolve_audience'), nunca de leitura PostgREST em talkx_recipients (useCampaignEditor.ts:531; eligibleCount em :683; gating audienceOk em TalkXWizardDelivery.tsx:242). Medicao no navegador real (sessao falsa + backend mockado, fixture 08): a chamada lanca `TypeError: Cannot read properties of undefined (reading 'rest')` ANTES de qualquer HTTP — stack `at rpc (@supabase_supabase-js.js) at Module.countAudience (useTalkXSegments.ts:412)`. Causa: `const rpc = supabase.rpc` destacada e chamada sem bind; no supabase-js 2.117.2 `rpc()` e metodo de prototipo (`return this.rest.rpc(...)`), entao `this` e undefined. O log de rede confirma 0 requisicoes POST rpc/talkx_resolve_audience no fluxo. Com a RPC quebrada no produto, eligibleCount=0 e "Lancar campanha" nunca habilita — nenhum intercept de tabela resolve.
Vermelho antes (.tmp/base-teclado.log): `PASSO TRAVADO — Passo 4 ... "Lancar campanha" segue desabilitado. Pendencias antes de lancar Nenhum contato elegivel no publico. Sonda: countAudience lancou: Cannot read properties of undefined (reading 'rest')`.
Depois: skip registrado citando o achado de produto t_ebcad0ef (cartao existe, com 3 provas independentes da mesma causa-raiz) e acompanhamento em t_bd50db06. O defeito de produto foi comentado neste cartao (nao corrigido: fora da lista de arquivos).

Ponto 2 — Enter e Espaco no mesmo teste com re-foco fragil na Ajuda: SEPARADOS EM DOIS TESTES.
O que mudei: 'Enter aciona controles' e 'Espaco aciona controles'. Motivo medido: apos X189 a Ajuda virou tela com rota propria — Enter/Espaco no botao navegam para ela e o botao some da pagina, entao o re-foco exigido pelo teste antigo era impossivel (travava em `locator.focus` ate o timeout de 120s, medido no run base).
Verde depois (.tmp/pos-teclado.log): `[3/8] Enter aciona controles` e `[4/8] Espaco aciona controles` passaram; total: 1 failed (Tab, pre-existente, ver abaixo), 2 skipped (ponto 1), 5 passed (46.3s).

Ponto 3 — relato com run das 17 telas nos 2 temas (nao so 08 e 13).
Run (.tmp/axe-full.log): `PLAYWRIGHT_BASE_URL=http://127.0.0.1:5241 npx playwright test --project=chromium-talkx-visual e2e/talkx-visual.spec.ts -g "axe" --workers=1` (viewport 1672x941 do projeto, dev server local, sessao falsa + backend mockado): 34 testes (17 telas x claro/escuro) -> 23 failed, 4 skipped, 7 passed (6.4m), EXIT=1. Os 23 reds sao violacoes axe REPORTADAS pela regua (defeito de produto, nunca escondido): 40 ocorrencias color-contrast + 4 aria-progressbar-name + 4 button-name. Os 4 skips sao as telas 14/15 (ponto 4).
Antes/depois de t_45f49634 (cartao done/aprovado; numeros do relato do designer, nao re-medidos por mim): o contador da tela 08 claro foi de 3,30:1 para 5,04:1 (Badge variant=subtle) e a regua deixou de aponta-lo. No meu run a tela 08 claro ainda acusa 2 nos (div[data-title] 3,1 #ef4343 sobre #f5e5e7; .text-whatsapp 2,19) — residuos de contraste fora do meu escopo (ex.: --foreground-secondary do TL-175B, ja mapeado no comentario do designer em t_45f49634).

Ponto 4 — tela 13 existe:false->existe:true; 14/15 por aplicavel:false.
Spec (linhas 107-109, inalteradas neste refazer): 13 'Campanha pausada e retomada' existe:true com abrir via fixture (abrirCampanha(p, 'Campanha Pausada Renova')); 14 e 15 existe:false. Fixtures medidas: 13-campanha-pausada-retomada.json traz dados reais (talkx_segments...); 14 declara `tela.aplicavel=false` ("o Talk X nao expoe rota/componente de relatorio de campanha concluida... Nada a medir."); 15 declara `tela.aplicavel=false` ("importacao e vinculacao CRM360 nao tem componente/rota no Zapp Web... Nada a medir."). O spec pula via naoAplicavel() (~linhas 400-406). Prova no run: as 4 entradas 14/15 (claro+escuro) estao entre os 4 skipped do axe-full.log; a tela 13 rodou nos 2 temas (red por color-contrast de produto — medida, nao pulada).

O que NAO fiz (fora dos 4 pontos, de proposito): o teste 'Tab percorre o modulo na ordem visual' volta byte-identico ao da entrega recusada — cheguei a prototipar uma tolerancia a rolagem e a reverti (reversao com assert). O vermelho dele reflete achado de produto comentado neste cartao: a barra do modulo (Analytics/Templates com dropdown) precede o <TabsContent> no DOM (TalkXView.tsx:477) e o Content pinta desde y~=0, entao o Tab salta de Templates (y=174) de volta ao topo do painel (div role=tabpanel tabindex=0, 1576x1269) antes de 'Conectar WhatsApp' (y=196) — medido em viewport 1672x941, fixture 01.

Arquivos (git diff --name-only contra a entrega recusada):
e2e/talkx-visual.spec.ts

Verificacoes (comandos reais, mesmos resultados):
- npx tsc --noEmit -> exit 0 (sem erro).
- teclado (-g teclado): antes 4 failed/3 passed (base-teclado.log); depois 1 failed/2 skipped/5 passed (pos-teclado.log).
- axe (-g axe, 17x2): 23 failed (produto) / 4 skipped (14-15) / 7 passed (axe-full.log).
- git diff --stat: e2e/talkx-visual.spec.ts | 40 ++++---- (32 insercoes, 8 remocoes).
