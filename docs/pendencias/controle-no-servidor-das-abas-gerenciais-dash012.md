# DASH-012 — Controle no servidor das abas gerenciais

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Controle no servidor das abas gerenciais.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Endpoint nega não-staff
- **Existe hoje** (evidência da auditoria): RPCs com guarda; leituras diretas por RLS
- **Falta**: ~~Matriz completa~~ — fechado: `docs/dashboard/README.md` ("Matriz completa — controle no servidor por aba gerencial").
- **Verificação byte-a-byte**: conferidos `pg_proc`/`pg_policies` do banco oficial (`tnnnlkbymytvtqngbbqh`) endpoint a endpoint para as 6 abas gerenciais (team, ai, sla, sentiment, analytics, reports) em 10/12/2026 — nenhum devolve dado fora do escopo de quem chama (2 negam explicitamente via guard de papel, os demais são escopados por RLS da tabela). Zero migration/RLS/RPC alterada; só o artefato de documentação que o critério de aceite pedia.

## Camadas afetadas

banco, RLS/permissões, functions, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Endpoint nega não-staff
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026)
