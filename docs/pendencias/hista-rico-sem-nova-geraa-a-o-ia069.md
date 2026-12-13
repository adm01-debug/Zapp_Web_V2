# IA-069 — Histórico sem nova geração

- **Estado**: PARCIAL
- **Em andamento**: PR #3945 (trata deste item; conferir o estado antes de refazer)
- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Histórico sem nova geração.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Abrir/filtrar/comparar análises antigas sem pagar
- **Existe hoje** (evidência da auditoria): src/components/inbox/ai-tools/HistoryTab.tsx
- **Falta**: Acesso independente do botão gerar; comparar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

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

## Entrega (IA-069)

**Causa raiz** — `HistoryTab` só era renderizado dentro de `AnalysisTabs`
(`AIConversationAssistant.tsx`, condição `analysis && !isLoading`). Para abrir
qualquer leitura salva o usuário tinha de gerar uma análise nova e paga. Além disso o
componente só listava, sem busca, filtro ou comparação.

**O que mudou**

- `src/components/inbox/AIConversationAssistant.tsx` — bloco "Análises anteriores"
  com `Badge` de contagem, renderizado sempre que `!analysis && !isLoading &&
  analyses.length > 0`, independente do botão gerar/`canAnalyze`. O clique abre a
  leitura salva via `onLoadHistory={setAnalysis}` (mesmo caminho das abas, sem
  `invoke`).
- `src/components/inbox/ai-tools/HistoryTab.tsx` — busca textual (resumo, tópicos,
  pontos-chave), chips de sentimento com contagem, seleção de duas análises
  (`ArrowLeftRight`) e painel de comparação: sentimento/status/urgência/mensagens,
  delta de sentimento em p.p. com ↑/↓/=, pontos-chave que entraram/saíram.
  Nota ausente não vira variação inventada (`null`).
- `docs/...` — este card.

**Evidência**

- `src/components/inbox/ai-tools/__tests__/HistoryTab.test.tsx` — 8 verdes
  (IA-026 + 3 casos IA-069: filtro por sentimento, busca textual, comparação com
  delta e pontos).
- `src/components/inbox/__tests__/AIConversationAssistant.ia069.test.tsx` — 3 verdes:
  histórico visível antes de qualquer geração (`invoke` nunca chamado), abrir a
  análise antiga pelo clique (histórico sai quando o painel carrega), conversa curta
  sem servidor abre o histórico e mantém o aviso de mínimo de 5 mensagens.
- Prova negativa: `git stash` dos dois arquivos de implementação — o teste de
  integração falha (`HistoryTab.test` continua verde porque o componente antigo
  também listava).
- `tsc -b --force` limpo; `eslint` nos 4 arquivos = 2 erros herdados em
  `AIConversationAssistant.tsx` (`react-hooks/set-state-in-effect` no efeito de troca
  de período e `preserve-manual-memoization` em `handlePlaySummary`), idêntícos na
  `main`; nenhum introduzido aqui.

**Nota de ambiente** — `TooltipProvider` é global em
`src/providers/AppProviders.tsx:128`; o teste de integração precisa envolver o
`render` para as abas não quebrarem (mocks de TTS também precisam ser referências
estáveis, senão o efeito de período zera a análise aberta).
