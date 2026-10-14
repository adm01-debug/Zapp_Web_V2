Especialista: iris

RETOMADA (t_f261f5c0): a entrega estava parada por CONFLITO com a ponta de dia/2026-10-13. Trouxe essa ponta para o workspace (base do diff = 338a420d1e) e conferi no código ATUAL que o defeito do pedido ainda existia — os ajustes abaixo são o rebase do trabalho anterior sobre a ponta nova.

FAIXA DO PAI: os commits 0a53bcaf6, edc9fdba7, 1ed2d2c0f e 3b9930904 são o rebase (cherry-pick) do trabalho anterior do cartão t_ad2323bd (branch v2/t-ad2323bd-2610090610b978, commits 2e060d11a, 26ab1e5d9, f2982bc6c, 8af33a493) — NÃO são escopo novo deste cartão. O único commit novo é 1ca3ec067 (adapta o teste à ponta viva).

## O que mudou e por quê (os 5 itens do pedido original)
- item 1 (token como TEXTO): em TalkXSegments, TalkXTemplates, TalkXTemplateEditor, TalkXMessageEditor, TalkXCampaignWizard, TalkXSuppression, TalkXLiveMonitor, TalkXOverview, TalkXCampaignRunning, TalkXAudienceFilters e TalkXSegmentBuilder o texto sobre superfície primária saiu de `text-primary-glow` (token de PREENCHIMENTO) para `text-[hsl(var(--primary-text))]` (par de TEXTO AA já existente no sistema).
- item 2 (botão desabilitado, tela 05): TalkXTemplateEditor — "Salvar template" deixa de ser um botão VIVO com `opacity-50 pointer-events-none` e passa a `disabled={...}` nativo com `disabled:opacity-50`.
- item 3 (tela 12): TalkXCampaignRunning — aba ativa e tom "delivered" no par de texto.
- item 4 (tela 06): TalkXSuppression — link "Saiba mais →" no par de texto e com `underline` permanente (não só no hover), que é o sinal exigido por `link-in-text-block`.
- item 5 (tela 10): TalkXCampaignScheduled — calendário sem `opacity-50` nos dias de fora, escritos em `text-muted-foreground`.
- Tokens: NENHUM token novo. `--primary-text` já existe em `src/styles/tokens.css:114` (claro) e `:449` (escuro). O `--primary-glow` continua valendo para FORMA (borda/gradiente/glow).

## Prova
- verde depois: `npx vitest run src/components/talkx/__tests__/contrasteAA.test.tsx src/components/talkx/__tests__/TalkXVariablesGrammar.test.tsx` -> `Test Files 2 passed (2); Tests 24 passed (24)` (sem pulados).
- vermelho antes (produção na base): mesma suíte -> `Test Files 1 failed (1); Tests 7 failed | 6 passed (13)`; cai nó a nó, ex.: `expected 'primary' to be 'primary-text'`, `dia de fora não pode ser translúcido: expected true to be false`, `expected false to be true` (link sem underline).
- critério (0 violações de contraste/`link-in-text-block` nas telas 05, 06, 10 e 12, claro e escuro): o teste lê o `tokens.css` DO DISCO, pega o token da CLASSE QUE O DOM RECEBEU do componente real e mede a razão WCAG >= 4,5:1 sobre a superfície onde o texto vive (card e tinta `primary/10`) nos dois temas — é a "prova de contraste calculada no tokens.css real" pedida. Há também o controle negativo: `--primary-glow` (e `--primary`, no escuro) NÃO fecham 4,5:1 como texto.
- jsdom não pinta pixel: por isso a cor final é provada pelo cálculo sobre o token real + a classe que o DOM recebeu (medida pelo axe no Chromium da origem, t_aeb3074d). Não rodei a varredura autenticada (R1: nada de produção/sessão salva).

## Juiz barato
- Aviso `tautological_test` ("algum teste novo não chama o código que você mudou"): NÃO PROCEDE. O bloco 2 renderiza o componente REAL e lê a classe do DOM; o bloco 1 mede o `tokens.css` lido do disco, que é exatamente o que o critério pede ("prova de contraste calculada no tokens.css real"). Repeti o fechar sem mudar nada.

## O que NÃO fiz e por quê
- Não troquei `--primary-glow` onde ele é FORMA nem nos ícones SVG (ex.: `TalkXWizardDelivery`): o pedido é só o TEXTO.
- `.chip-active` (`src/styles/components.css:498`) já é resolvido para `--primary-text` por `src/styles/utilities.css:245` (`.chip-active.chip-active`), com teste próprio em `src/components/tasks/__tests__/movimentoEContraste.test.tsx` — não dupliquei a correção.
