# IA-069 — Histórico sem nova geração

- **Estado**: ENTREGUE
- **Prioridade**: P3
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Histórico sem nova geração.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Abrir/filtrar/comparar análises antigas sem pagar
- **Existe hoje** (evidência da auditoria): src/components/inbox/ai-tools/HistoryTab.tsx
- **Falta**: nada — abrir, filtrar e comparar análises antigas funciona sem chamar a IA.
- **Verificação byte-a-byte**: feita em 12/12/2026 — o histórico agora tem filtro local (busca em resumo/tópicos/pontos-chave e chips de departamento, HistoryTab.tsx) e comparação lado a lado de duas análises (ComparacaoAnalises: sentimento, nota, status, urgência, mensagens, satisfação, churn e tópicos), com no máximo 2 marcadas; nada disso chama a IA nem gera análise. Testes: HistoryTab.test.tsx 9 verdes (4 novos) e 2914 verdes em src/components/inbox; tsc limpo; lint novas=0.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Paga-se de novo para ver o que já existe

## Dependências

Nenhuma registrada.

## Critério de aceite

- Abrir/filtrar/comparar análises antigas sem pagar
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

- 12/12/2026 — filtro e comparação entregues em `src/components/inbox/ai-tools/HistoryTab.tsx`;
  abrir uma análise continua sendo `onLoadHistory` (clique no card), sem parar no botão Analisar.

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Estado**: PARCIAL  <!-- main -->
- **Falta**: Acesso independente do botão gerar; comparar  <!-- main -->
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).  <!-- main -->

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
<!-- origem 3942 --> - **Falta**: Acesso independente do botão gerar; comparar
<!-- origem 3942 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3970 --> - **Em andamento**: PR #3945 (trata deste item; conferir o estado antes de refazer)
