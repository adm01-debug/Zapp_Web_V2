# Descartados (não fazer)

Itens que a triagem concluiu que não fazem mais sentido, com o motivo.


## Acesso e administração (7)

- n 3253 · [SYNC20-23] Banco: reconciliar 153 migrations e lote 1 aplicavel (sem aplicar) — Superado por regra posterior: reconciliação datada de 153 migrations (SYNC20-23); hoje 'o ledger ao vivo é a verdade' (docs/agentes/banco.md:104), conferido pelo db-guard.
- n 4159 · [SYNC20-18] Ambientes: Vercel/preview/variaveis por nome (sem alterar) — Ferramental de agentes, não é produto: retrato datado (SYNC20-18, 17/10) de ambientes/variáveis, sem mudança no sistema; regras atuais em docs/agentes/vercel-deploy.md e AGENTS.md (Serviços).
- n 4214 · 🔒 ver anexo privado
- n 4216 · 🔒 ver anexo privado
- n 4217 · 🔒 ver anexo privado
- n 4220 · 🔒 ver anexo privado
- n 4222 · 🔒 ver anexo privado

## Conexões e servidor (6)

- n 565 · 🔒 ver anexo privado
- n 2583 · 🔒 ver anexo privado
- n 2584 · 🔒 ver anexo privado
- n 3599 · 🔒 ver anexo privado
- n 3636 · 🔒 ver anexo privado
- n 4163 · [SYNC20-26] Edge: lotes de deploy, smoke e rollback (sem deploy) — Ferramental de agentes, não é produto: o pedido é só um documento de sincronização/replay de 17/10 (sem código), ligado a baselines já ultrapassados.

## Inbox e chat (9)

- n 418 · [SYNC20-40] PR 1983: salvamento dos 47 arquivos divergentes (mapa) — Mapa de PR já superada para orientar agentes; ferramental, não é produto.
- n 1244 · SL-077 Inbox/Chat: QA das 8 abas (geometria, cores carvão, 18 checks funcionais, mobile, light, reduced-motion) — Prints e checklist de QA do processo (CP8 em docs/design/INBOX_360_STATUS.md); evidência de agente, não é funcionalidade.
- n 1321 · chore(hooks): arquivos 'use...' que não são hooks passam a ter o nome do que são — Renomear utilitários sem mudar comportamento contraria a regra atual do AGENTS.md ("Diff mínimo, zero churn: não refatore, renomeie").
- n 1450 · test(inbox): componentes da raiz sem teste (menu avançado, encaminhar, link, modelos, voz, reatribuição) — Contraria o AGENTS.md (sem código morto): o que falta é testar src/components/inbox/MessagePreview.tsx, que nenhum arquivo importa (o único MessagePreview importado no inbox é ./interactive-builder/MessagePreview, em InteractiveMessageBuilder.tsx:23). Não testar componente sem uso; removê-lo é limpeza à parte.
- n 3874 · 🔒 ver anexo privado
- n 3875 · Arquivos: evidências visuais e relatório final de QA (#152-B) — Relatório/evidência de QA do processo de entrega (ferramental de agentes), não muda o produto; os testes úteis de Arquivos estão na etapa E268.
- n 3956 · Mapear importadores estáticos de framer-motion no caminho inicial — Levantamento interno para agentes (lista de importadores de framer-motion), não é entrega de produto.
- n 3983 · P2 Arquivos não tem os entregáveis finais de QA no baseline (#152) — Relatório/evidência de QA do processo de entrega (ferramental de agentes), não muda o produto; os testes úteis de Arquivos estão na etapa E268.
- n 4228 · 🔒 ver anexo privado

## Contatos (8)

- n 482 · [refazer 2] feat(contatos): Contatos de teste realistas para o ambiente local (CT-003) — Ferramental de desenvolvimento (massa de dados local), não é produto; já existe scripts/db/seed-contatos-redesign-local.sql para o redesign.
- n 3068 · 🔒 ver anexo privado
- n 3344 · CT-029 Contatos: Roteiro visual reutilizável — Ferramental de agentes, não é produto: roteiro de captura visual para revisão por agente (já há scripts/qa/contatos-redesign-baseline.cjs).
- n 3447 · MC-005 Contatos: Mapa de fronteiras com os planos vivos — Ferramental de agentes, não é produto: mapa de fronteiras arquivo->plano/cartão para coordenar agentes.
- n 3451 · MC-009 Contatos: Roteiro visual reutilizável — Ferramental de agentes, não é produto: mesmo roteiro de captura do n 3344.
- n 3470 · RD-003 Contatos (redesign): Guia de composição do módulo Contatos — Ferramental de agentes, não é produto: guia de composição do redesign, orientação para agentes (docs/design/contatos-redesign-2026-10-12/).
- n 3474 · RD-010 Contatos (redesign): Roteiro de captura visual do redesign e fechamento da Fase A — Ferramental de agentes, não é produto: comando de captura do redesign e fechamento de fase do plano.
- n 3483 · RD-020 Contatos (redesign): Medida de fidelidade: a tela contra as medidas do design — Ferramental de agentes, não é produto: comparador de medidas do design usado só por revisão de agente.

## Talk X (5)

- n 344 · 🔒 ver anexo privado
- n 603 · [refazer 2] P2 Talk X: contrato SQL deve rejeitar chamada antiga sem confirmação (#124) — Comportamento pedido já existe: chamada antiga sem p_confirm_relaunch cai no DEFAULT false e a RPC recusa reabrir campanha concluída (supabase/migrations/20261006210406_talkx_retry_reabertura_consentimento.sql:359 e :591; decisão do DEFAULT documentada em :47).
- n 635 · [retomar] fix(multiplix): conclusao do dispatch decide pela fila por item quando ela existe (#47) — Sem efeito no produto: a função legada complete_multiplix_dispatch_if_drained não tem chamador; o worker usa complete_multiplix_dispatch_if_items_drained (supabase/functions/multiplix-send/index.ts:1227-1237; teste index.test.ts:1021-1044).
- n 1673 · Atualizar status de X156 em TALKX_MULTIPLIX.md — Ferramental/relatório de agentes, não é produto: só muda o status de um item em docs/reconciliation/reports/modules/TALKX_MULTIPLIX.md:391 (docs é histórico, AGENTS.md).
- n 3630 · 🔒 ver anexo privado

## Equipe (1)

- n 534 · 🔒 ver anexo privado

## Telefonia e e-mail (5)

- n 343 · SL-240 Telefonia: Scripts measure/colors/func/axe (E.2-E.5) — Ferramental de agentes, não é produto: scripts de medição de tela que o próprio plano de Telefonia coloca fora do repositório; a cobertura de produto fica em e2e/telefonia.spec.ts.
- n 884 · SL-239 Telefonia: Fechamentos de fase 8 e 9 (screenshots, axe, PR de testes) — Ferramental de agentes, não é produto: capturas, resultados de measure/colors/func/axe e PR de testes de fechamento de fase. O único item de produto (it.todo de espera/transferência, calls-access.test.ts:285) está adiado no n 879.
- n 3146 · Executar #169: alinhar cabeçalho do plano de Telefonia ao estado real — Contraria a regra atual do AGENTS.md (documentos em docs/ são histórico): ajuste de cabeçalho em docs/design/PLANO_TELEFONIA_FINALIZACAO_100_ETAPAS_2026-09-29.md:3, sem efeito no produto.
- n 3232 · 🔒 ver anexo privado
- n 3664 · SL-186 E-mail: Comparação pixel a pixel contra referencias/01_EMAIL_DIRECAO_VISUAL.png — Ferramental de agentes, não é produto: comparação pixel a pixel contra referencias/01_EMAIL_DIRECAO_VISUAL.png, arquivo que não existe no repositório.

## Operação e indicadores (4)

- n 406 · SL-155 Catálogo: Adicionar seção "Catálogo" ao CLAUDE.md — Ferramental de agentes (seção em CLAUDE.md/AGENTS.md), não é produto. CLAUDE.md só inclui AGENTS.md, que é mantido enxuto com detalhe em docs/agentes/.
- n 1071 · P2 Catálogo histórico com 349 marcações de conclusão não comprova os fluxos ativos (#306) — Contraria/superado por regra atual: AGENTS.md:3 declara docs/ como histórico, então docs/COMPLETE_SYSTEM_FEATURES.md não vale como prova de fluxo ativo.
- n 3267 · SL-158 Catálogo: Tag catalog-v1.0.0, notas e HANDOFF_v1 — Tag/release e handoff do catálogo são processo de entrega, não produto; docs/catalogo/HANDOFF_v1.md:94 já registra que a tag não foi criada.
- n 4151 · [SYNC20-01] CI main vermelha: causa-raiz CI/CD Pipeline — Documento de causa-raiz de um run antigo de CI (38986918764): ferramental de agentes, não é produto.

## Plataforma e qualidade (11)

- n 101 · [SYNC20-41] CI: pin E2E + mapa dos 98 erros TS (pacote minimo) — Ferramental de agentes, não é produto: relatório de sincronização/branches/worktrees ou mapa pontual de erros pedido a agente; o commit com o documento não é ancestral da main e nenhum comportamento do app depende dele.
- n 190 · [SYNC20-15] Docs: reconciliacao e registro permanente — Ferramental de agentes, não é produto: relatório de sincronização/branches/worktrees ou mapa pontual de erros pedido a agente; o commit com o documento não é ancestral da main e nenhum comportamento do app depende dele.
- n 582 · [SYNC20-25] Banco: runbook de aplicacao do lote 1 (sem aplicar) — Ferramental de agentes, não é produto: relatório de sincronização/branches/worktrees ou mapa pontual de erros pedido a agente; o commit com o documento não é ancestral da main e nenhum comportamento do app depende dele.
- n 906 · Corrigir quebra do ESPELHO DO CI causada pelo rename de utilitários (cherry-pick 332643e7a) — Contraria regra atual do AGENTS.md ("não refatore, renomeie ou comente o que não foi pedido"): é só rename de três hooks que funcionam (useForwardMedia, useCatalogContactPreset, useCatalogContactSearch).
- n 4005 · P3 Encerramento E50 não comprova exclusão imediata da branch final (#481) — Ferramental de agentes, não é produto: só registro, num plano de agente, da exclusão de uma branch (docs/plans/PLANO_VOLUME_MIDIA_50_ETAPAS_2026-09-27.md).
- n 4152 · [SYNC20-02] E2E logado: causa-raiz infra/browsers e caminho p/ verde — Ferramental de agentes, não é produto: relatório de sincronização/branches/worktrees ou mapa pontual de erros pedido a agente; o commit com o documento não é ancestral da main e nenhum comportamento do app depende dele.
- n 4153 · [SYNC20-04] types-sync vermelho: causa-raiz e plano de regeneracao — Ferramental de agentes, não é produto: relatório de sincronização/branches/worktrees ou mapa pontual de erros pedido a agente; o commit com o documento não é ancestral da main e nenhum comportamento do app depende dele.
- n 4156 · [SYNC20-12] Worktrees: inventario completo e classes (sem podar) — Ferramental de agentes, não é produto: relatório de sincronização/branches/worktrees ou mapa pontual de erros pedido a agente; o commit com o documento não é ancestral da main e nenhum comportamento do app depende dele.
- n 4160 · [SYNC20-20] Performance/orcamento e rituais anti-re-divergencia F22/F26 — Ferramental de agentes, não é produto: relatório de sincronização/branches/worktrees ou mapa pontual de erros pedido a agente; o commit com o documento não é ancestral da main e nenhum comportamento do app depende dele.
- n 4165 · [SYNC20-34] PR 1983 (lote 880): veredito e resolucao local — Ferramental de agentes, não é produto: relatório de sincronização/branches/worktrees ou mapa pontual de erros pedido a agente; o commit com o documento não é ancestral da main e nenhum comportamento do app depende dele.
- n 4211 · [refazer 1] docs(paridade): plano da paridade V3 para V2 dos docs 02 e 03 — Ferramental de agentes, não é produto: documento de cartões de planejamento (PB-01..47); as decisões estão em docs/adr/ADR-011-paridade-batch1-batch2.md.

## Descartados na segunda rodada

- n 879 · SL-018 Telefonia: it.todo: espera (hold), transferencia e conferencia de chamada — Fora de escopo registrado: docs/telefonia/CAPACIDADES.md:38 (espera, transferência e conferência sem capacidade comprovada).
- n 2678 · SL-188 Edge Functions: Registry de provedores, provider fake, WhatsApp Cloud API como 2º provedor, switchover — Decisão registrada DE5: não portar a API oficial da Meta (docs/plans/PLANO_PARIDADE_V3_DOCS_10_A_40_2026-10-12.md, seção 2; vale se o dono não vetar).
- n 2865 · 🔒 ver anexo privado
- n 3018 · 🔒 ver anexo privado
- n 3133 · 🔒 ver anexo privado
- n 3162 · 🔒 ver anexo privado
- n 3618 · 🔒 ver anexo privado
- n 3778 · 🔒 ver anexo privado
- n 4070 · SL-146 CI/DevOps: CODEOWNERS por área e ownership-gate — Decisão posterior: `docs/adr/ADR-004-branch-protection-solo-maintainer.md` fixa mantenedor único com 0 aprovações; `.github/CODEOWNERS` já separa as áreas e todas as entradas são `@adm01-debug`, então um ownership-gate não teria o que exigir sem bloquear todas as PRs.
- n 4073 · 🔒 ver anexo privado
- n 4090 · SL-226 Performance: Religar Service Worker com banner de atualização — Desligado de propósito: `src/config/service_worker.ts` (`SERVICE_WORKER_ENABLED = false`, com o motivo), `vite.config.ts` ("PWA disabled to resolve preview issues") e `docs/prod-readiness.md:1483` (X18, "Desligado de propósito"). `docs/pendencias/pwa-completo-web-push-l15.md` trata a reativação como decisão futura de custo.
- n 4104 · 🔒 ver anexo privado
- n 4196 · [refazer 2, última] N-042 SalesView: vinculados à conversa aberta — O modelo não tem conversa separada do contato (conversation_closures e demais conversation_* usam contact_id; não há tabela conversations): o que está vinculado à conversa aberta é o que está vinculado ao contato, e src/components/inbox/tabs/SalesViewTab.tsx:18-41 já filtra por contactId.
- n 4307 · 🔒 ver anexo privado
- n 4308 · 🔒 ver anexo privado
- n 4309 · 🔒 ver anexo privado
- n 4310 · 🔒 ver anexo privado
- n 4311 · 🔒 ver anexo privado
- n 4312 · 🔒 ver anexo privado
- n 4401 · SL-244 Telefonia: Seção "Telefonia" no CLAUDE.md — Ferramental de agentes, não é produto: seção de instruções em CLAUDE.md/AGENTS.md.
