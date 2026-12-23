# IA-080 — Gerar → usar → aprovar → enviar

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3503
  - Trilha gerar → usar → enviar: sugestões de IA inseridas no rascunho (aba IA, sugestões/objeções/universitários, Radar fases 8-15 e RadarLive) ficam marcadas por contato (`src/lib/aiDraftOrigin.ts`); o envio consome a marca antes de liberar o campo e, só depois do aceite do pipeline (`onSendMessage` resolvido), grava `copilot_feedback` com `feedback_type='edit_distance'` (igual/pouco/muito, texto sem assinatura). Falha no envio não grava e devolve a marca; sussurro, edição, campo apagado, troca de conversa e a substituição do rascunho inteiro por template, resposta rápida ou base de conhecimento/catálogo (`discardAiDraftOriginUnlessText` em `ChatPanel.tsx`) descartam.
  - Fora: ditado por voz, templates, base de conhecimento e o painel Radar fase 7 (callback mistura ditado/template com IA) não marcam; o ditado acrescenta ao rascunho e conta como edição da sugestão; o Radar fase 7 também não descarta a marca anterior ao trocar o rascunho; a reescrita de tom (AIRewriteButton) também não. Sem DDL (tabela e policy já existem). Ainda não há tela que mostre essa métrica.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Gerar → usar → aprovar → enviar.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Transições formais até o envio
- **Existe hoje** (evidência da auditoria): Inserção de sugestão separada do envio
- **Falta**: Trilha única e confirmação do pipeline
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sem rastreio do que a IA enviou

## Dependências

Nenhuma registrada.

## Critério de aceite

- Transições formais até o envio
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3503) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3503
