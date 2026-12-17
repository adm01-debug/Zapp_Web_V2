# IA-057 — Indicadores de saúde dos provedores

- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Indicadores de saúde dos provedores.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: p50/p95, erros, disponibilidade e recuperação por provedor
- **Existe hoje** (evidência da auditoria): AIProviderHealthPanel.tsx:28,66,87-88 (p50/p95 sobre amostra de 50 chamadas/24 h)
- **Falta**: — (visão por provedor entregue em 12/12/2026; amostra acima de 50 chamadas segue como pendência de custo)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Saúde do provedor estimada por amostra pequena

## Dependências

Nenhuma registrada.

## Critério de aceite

- p50/p95, erros, disponibilidade e recuperação por provedor
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Reverificação e entrega (12/12/2026)

- **Estado**: IMPLEMENTADO para o critério de aceite "p50/p95, erros, disponibilidade e recuperação **por provedor**".
- **O que faltava** (`src/components/settings/ai-providers/AIProviderHealthPanel.tsx`): a saúde era só agregada — um provedor degradado diluía-se na média e o painel não dizia qual origem puxava o número para baixo. O nome do provedor só aparecia na lista de chamadas recentes.
- **O que foi entregue**:
  - `provedorDe(log)` — leitura única do `metadata.provider_type` (padrão histórico `lovable_ai`), reutilizada na lista e na agregação.
  - `agregarPorProvedor(logs)` — agrupa a amostra por provedor e devolve chamadas, sucessos, falhas, fallbacks, disponibilidade (só desfechos próprios, igual ao agregado) e p50/p95 das durações medidas (`null` quando não há medição, nunca 0 ms).
  - Bloco "Desempenho por provedor" no card, com tabela ordenada por volume: provedor · chamadas (+ falhas) · disponibilidade · p50 · p95 · fallbacks.
- **Amostra**: segue a janela de 24 h com as 50 chamadas mais recentes — o texto do card já declara isso explicitamente ("amostra das 50 mais recentes da janela"). Ampliar o limite é decisão de custo de leitura, não de tela; registrada como pendência separada.
- **Verificação**: `bunx vitest run src/components/settings/ai-providers` → 6 arquivos, 27 testes verdes (3 novos em `AIProviderHealthPanel.por-provedor.test.tsx`, cobrindo agrupamento, disponibilidade 67% com 1 falha em 3, fallback não contado como erro e provedor sem duração → `null`); `bunx tsc -p tsconfig.app.json --noEmit` exit 0.

## Histórico

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3876 --> - **Estado**: PARCIAL
<!-- origem 3876 --> - **Em andamento**: PR #3876 (trata deste item; conferir o estado antes de refazer)
