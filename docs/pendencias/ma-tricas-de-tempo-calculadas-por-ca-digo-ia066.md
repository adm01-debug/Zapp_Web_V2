# IA-066 — Métricas de tempo calculadas por código

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO e publicado (conferido em 01/12/2026: `ai-conversation-analysis` v677 em produção contém `computeConversationTiming`)
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Métricas de tempo calculadas por código.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Espera/resposta/duração por timestamps
- **Existe hoje** (evidência da auditoria): Prompt pede ao modelo "considerar tempo de resposta" (ai-conversation-analysis/index.ts:124); nenhum cálculo
- **Falta**: Calcular no servidor e passar ao modelo
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Tempo de resposta "inventado" pelo modelo

## Dependências

Nenhuma registrada.

## Critério de aceite

- Espera/resposta/duração por timestamps
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## O que foi feito (29/11/2026)

Antes o prompt da análise só dizia ao modelo para "considerar o tempo de resposta"
(`ai-conversation-analysis/index.ts`), sem entregar **nenhum número** — o modelo então
estimava a espera. Agora a conta é feita em código, sobre os `created_at` reais.

**`supabase/functions/_shared/ai-conversation-pipeline.ts`**
- `ConversationTurn` ganhou `created_at?: string`.
- `computeConversationTiming(turns)` devolve:
  - `totalMinutes` — da primeira à última mensagem do recorte;
  - `avgCustomerWaitMinutes` / `maxCustomerWaitMinutes` — da **primeira** mensagem do
    interlocutor ainda sem resposta até a nossa resposta (contar par a par subestimava
    quando ele manda várias mensagens seguidas);
  - `avgAgentResponseMinutes` — da nossa mensagem até a resposta dele;
  - `customerWaits` e `turnsWithoutTimestamp`.
- Ordena por horário real, não pela ordem do array; horário inválido é descartado em
  vez de produzir `NaN`; sem interlocutor identificado as médias ficam `null` (não
  inventa zero).

**`supabase/functions/ai-conversation-analysis/index.ts`** — o resultado entra no
contexto do prompt com a instrução explícita **"NÃO estime"**, e diz quantas mensagens
ficaram fora do cálculo por não ter horário.

### Evidência

| Verificação | Resultado |
| --- | --- |
| `tests/contracts/ia066-tempos-medidos.contract.test.ts` | **7/7 verdes** |
| Contratos vizinhos (análise, mensagens, golden set) | **33/33 verdes** |
| `deno check supabase/functions/ai-conversation-analysis/index.ts` | limpo |
| `tsc --noEmit -p tsconfig.app.json` | limpo |

Caso real do teste: interlocutor manda às 10:00 e 10:02, respondemos 10:12, ele
responde 10:30, respondemos 10:33 → espera média **7,5 min** (12 e 3), maior espera
**12 min**, nosso tempo de resposta **18 min**, conversa de **33 min**. O teste fixa
os 12 min (e não 10) justamente para travar o erro de contar só do último par.

## Conferencia de 13/12/2026
Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO e publicado (conferido em 01/12/2026: `ai-conversation-analysis` v677 em produção contém `computeConversationTiming`)
<!-- origem 4062 --> - `ConversationTurn` ganhou `created_até: string`.
