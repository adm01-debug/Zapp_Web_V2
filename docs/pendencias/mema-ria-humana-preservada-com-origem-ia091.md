# IA-091 — Memória humana preservada com origem

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR 3504
  - Corrigido o salvamento: `updated_by` passa a ser o `profiles.id` (RPC `current_profile_id`), não o id de auth — antes violava a FK e todo salvamento com usuário logado falhava.
  - Cada item da memória agora grava origem (`humano`/`ia`), natureza (`declarado`/`hipotese`/`confirmado`), autor e data; item legado (texto puro) é lido como declarado por pessoa; salvar não reescreve a autoria dos itens não mexidos. A tela mostra selo "hipótese"/"IA"/"confirmado" e deixa marcar item novo como hipótese; o briefing de handoff rotula hipótese.
  - Fora: botão "confirmar hipótese da IA" (nenhum código gera item de IA hoje) e nome do autor na tela. Leitores neste repo: só `useConversationMemory`, `useNextBestAction`, `handoffBriefing` e `ConversationMemorySection` (todos tratam o formato novo e o legado); nenhuma função SQL lê essas colunas; a tabela tinha 0 linhas em produção na revisão de 01/12/2026. Risco aberto: a busca de código do GitHub acha leitores de `conversation_memory` na V3 (`src/features/inbox/hooks/useConversationMemoryData.ts`, `src/features/inbox/components/NextBestActionEngine.tsx` em `adm01-debug/Zapp_Web_V3`). NÃO VERIFICADO (sem acesso de leitura à V3 nesta sessão): se a V3 usa o banco `tnnnlkbymytvtqngbbqh` e se lê `facts`/`objections_handled`/`promises_made`/`pending_items` como lista de texto — se sim, ela mostraria `[object Object]` para itens gravados pela V2 e precisa aceitar `{texto, ...}` antes de haver dado real.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Memória humana preservada com origem.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Autoria e separação fato/hipótese
- **Existe hoje** (evidência da auditoria): Identidade da memória corrigida (IA-029); conversation_memory sem campo de origem
- **Falta**: Origem por item
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

IA sobrescreve nota humana

## Dependências

Nenhuma registrada.

## Critério de aceite

- Autoria e separação fato/hipótese
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR 3504
