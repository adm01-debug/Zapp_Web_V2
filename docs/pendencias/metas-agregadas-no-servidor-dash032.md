# DASH-032 — Metas agregadas no servidor

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Metas agregadas no servidor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`NÃO IMPLEMENTADO`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: RPC (agregação no servidor, sem transportar histórico)
- **Prova de hoje**: O caminho mudou de arquivo (src/hooks/business/useGoalsDashboard.ts não existe mais; é src/hooks/analytics/useGoalsDashboard.ts). As três contagens são agregadas no servidor: useGoalsDashboard.ts:100-107 usa .select('id', { count: 'exact', head: true }) com .gte/.lte no período (comentário :95-97 registra o motivo do corte de 1.000); src/hooks/analytics/goalCounts.ts:17-24 usa a RPC dashboard_kpi; goalCounts.ts:34-41 usa count exact/head em conversation_closures. Nenhuma linha é baixada, logo o teto de 1.000 do PostgREST não trava mais a meta. Teste existente: src/hooks/analytics/__tests__/useGoalsDashboard.test.tsx.

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Sem transportar histórico
- **Existe hoje** (evidência da auditoria): useGoalsDashboard.ts:106-131 lê sem paginação (corta em 1.000)
- **Falta**: RPC
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Meta "trava" acima de 1.000 mensagens

## Dependências

Nenhuma registrada.

## Critério de aceite

- Sem transportar histórico
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

---

## Conferido (29/11/2026) — já resolvido

`useGoalsDashboard.ts:95-133` já faz as três contagens com
`select('id', { count: 'exact', head: true })` + `.gte/.lte` no período e devolve
`count ?? 0` — nenhuma linha é transportada e o teto de 1.000 do PostgREST não
existe mais nesse caminho. O comentário no próprio hook registra o motivo.
Nenhuma RPC é necessária: a contagem exata já é agregada pelo PostgREST para
**qualquer** volume, e as metas também são por-agente (uma RPC com `group by`
teria o mesmo custo com mais superfície de permissão).

Nada alterado — conferido no código e nos testes existentes
(`useGoalsDashboard.test.tsx` cobre contagem acima de 1.000).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- [r4062] `count éé 0` — nenhuma linha é transportada e o teto de 1.000 do PostgREST não
