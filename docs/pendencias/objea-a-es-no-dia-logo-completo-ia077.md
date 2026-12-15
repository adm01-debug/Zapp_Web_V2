# IA-077 — Objeções no diálogo completo

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR 3508
  - Feito: o detector de objeções envia ao modelo o diálogo das duas partes ("Cliente:"/"Atendente:"), ordenado por horário, e o prompt manda ignorar objeção que o atendente já respondeu e o cliente aceitou/superou (`src/hooks/inbox/useObjectionDetector.ts`; teste `useObjectionDetector.ia077.test.tsx`).
  - O contador/estado vazio da tela continua contando só mensagens do cliente.
  - Fora: o histórico continua sendo o que a tela carregou (busca do período no servidor é a IA-062); custo por chamada sobe por incluir as falas do atendente.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Objeções no diálogo completo.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Considerar ambas as partes e ordem
- **Existe hoje** (evidência da auditoria): Recorte de mensagens + gate de contexto
- **Falta**: Diálogo integral
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Objeção já resolvida reaparece

## Dependências

IA-062

## Critério de aceite

- Considerar ambas as partes e ordem
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR 3508
