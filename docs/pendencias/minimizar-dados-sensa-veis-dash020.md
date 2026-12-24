# DASH-020 — Minimizar dados sensíveis

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3497 (parcial no transporte)
  - Feito: `useAIStats` monta o alerta só com `contact_name`, `sentiment_score` e `consecutive_low` (sem spread do `details`); telefone, agente, mensagem e ids do alerta não entram mais no estado do app. Teste em `useAIStats.test.tsx`.
  - Fora: como o hook passou a usar a RPC `dashboard_sentiment_alerts` (DASH-073), a projeção no servidor exige migration nessa RPC (ela ainda devolve o `details` inteiro, também para `useSentimentData`) — decisão do dono.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Minimizar dados sensíveis.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Metade que falta: a RPC ainda devolve o `details` inteiro (02/12/2026)

O front está entregue e ligado: `src/hooks/analytics/useAIStats.ts:185-196` monta o alerta só
com `contact_name`, `sentiment_score` e `consecutive_low` (sem spread de `details`); o hook é
consumido por `AIStatsWidget.tsx:66` e `AIQuickAccess.tsx:90`, com teste em
`useAIStats.test.tsx:515-544`.

Mas a camada declarada do item é **banco** e o critério é "só campos necessários". Em produção
(`tnnnlkbymytvtqngbbqh`), `pg_get_functiondef(dashboard_sentiment_alerts)` é:

```sql
SELECT a.id, a.entity_id, a.created_at, a.details FROM public.audit_logs a ...
```

A RPC continua devolvendo o **`details` jsonb inteiro** (telefone, agente, trecho da mensagem,
ids) para o navegador do supervisor. O front joga fora o que não usa, mas o dado sai do banco e
atravessa a rede. `useSentimentData` consome a mesma RPC.

**Falta**: migration que projete só os 3 campos do `details` dentro da própria RPC. É DDL em
produção, então segue o fluxo de `docs/agentes/banco.md` (arquivo → PR → merge → deploy do
código → apply) e **precisa do dono**.

## O que ainda faltava e foi fechado (02/12/2026)

A entrega de 01/11 (#3497) cobriu **um** dos três pontos. Os outros dois:

### 1. `useSentimentData` espalhava o `details` inteiro (FECHADO nesta PR)

`src/components/dashboard/useSentimentData.ts:117-123` montava o alerta como
`{ id, contactId, createdAt, ...entry.details }` — spread do jsonb do `audit_logs`. Ou seja: o
mesmo defeito que o DASH-020 corrigiu em `useAIStats` continuava de pé no outro consumidor da
mesma RPC. Telefone do cliente, ids internos e o payload bruto entravam no estado do app.

As telas que renderizam o alerta (`SentimentAlertsDashboard`, `SentimentTabContent`) usam
**6 chaves** e **nunca o telefone**. Agora o hook monta campo por campo, com coerção de tipo
(tipo errado vira ausência, não valor inventado — IA-023), e `contact_phone` saiu do tipo
`SentimentAlert`.

Testes em `src/components/dashboard/__tests__/useSentimentData.test.tsx`, com **controle
negativo**: com o hook da `main`, 3 dos casos reprovam.

### 2. A RPC devolve o `details` inteiro (migration pronta, aguarda o dono)

`pg_get_functiondef(dashboard_sentiment_alerts)` em produção:
`SELECT a.id, a.entity_id, a.created_at, a.details FROM public.audit_logs a ...`.

A cadeia confirmada ponta a ponta em 02/12/2026:
`supabase/functions/sentiment-alert/index.ts:124` grava `contact_phone: contact.phone` no
`details` → `persist_sentiment_alert` faz `INSERT INTO public.audit_logs (..., details)` com
`action='sentiment_alert'` → a RPC entrega o jsonb inteiro ao navegador do supervisor.

**Hoje não há vazamento ativo**: `audit_logs` tem **0 linhas** com `action='sentiment_alert'`
na janela retida — o alerta não disparou. Mas o caminho está vivo: o próximo alerta leva o
telefone. Com a correção do front (ponto 1), o dado já não entra no estado do app; a migration
fecha o furo na origem, para o dado não sair do banco.

A migration está escrita e a projeção foi validada com dado sintético no banco oficial
(completo → mantém as 6 e descarta `contact_phone`/`conversation_id`/`raw`; só-sensível → `{}`;
vazio → `{}`; nulo → `null`). É DDL em produção, então segue o fluxo de
`docs/agentes/banco.md` e **precisa do dono** — vai em PR separada.

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Só campos necessários
- **Existe hoje** (evidência da auditoria): useAIStats faz select('') em audit_logs (useAIStats.ts:143)
- **Falta**: Projeção mínima/RPC
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Supervisor recebe detalhes de auditoria além do necessário

## Dependências

Nenhuma registrada.

## Critério de aceite

- Só campos necessários
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3497) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3497 (parcial no transporte)
