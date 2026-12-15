# B14 — Cota realmente atômica e fechada

- **Estado**: ✅ ENTREGUE (conferido em 04/12/2026)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)

## Descrição e origem

Cota realmente atômica e fechada.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Sem fail-open
- **Existe hoje** (evidência da auditoria): Contador compartilhado ok; quota diária falha aberta (ai-guards.ts:236-244)
- **Falta**: Decisão fail-closed
- **Verificação byte-a-byte**: feita em 04/12/2026 — ver veredicto abaixo.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Erro de banco libera gasto

## Dependências

Nenhuma registrada.

## Critério de aceite

- Sem fail-open
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Veredicto — conferido no código em 04/12/2026: ✅ JÁ ENTREGUE

A cota diária agora falha **fechada**: erro de banco não libera gasto.

- `supabase/functions/_shared/ai-guards.ts:261-269` — erro na leitura da cota → log `[ai-guards] leitura da cota diaria indisponivel; chamada recusada (fail-closed)` e **503**.
- `:276-284` — exceção na leitura → log `[ai-guards] leitura da cota diaria falhou; chamada recusada (fail-closed)` e **503**.
- `:194` — o contador compartilhado (rate limit) já fechava; permanece fechado.
- Teste que trava: `_shared/__tests__/ai-guards-quota-por-acao.test.ts` (casos "REV-RL guarda: erro na consulta da cota FECHA (503)…" e "…contador compartilhado indisponível FECHA (503)…"). Rodado: **6/6 verdes**.
- **Contraprova feita**: trocando os 3 `return errorResponse(…, 503, req)` por `return null` (fail-open), **2 dos 6 casos falham** — o teste realmente protege o comportamento.

**Estado real**: ✅ ENTREGUE.

