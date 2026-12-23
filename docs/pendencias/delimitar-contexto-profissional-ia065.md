# IA-065 — Delimitar contexto profissional

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3506
  - A análise de conversa (ai-conversation-analysis) passa a receber o contexto operacional REAL do contato: fila, canal/conexão e cargo/departamento do atendente responsável (`loadOperationalContext` em `_shared/ai-conversation-pipeline.ts`, consultas separadas, falha vira `null` e não derruba a análise).
  - O prompt manda usar a fila/departamento real como departamento da conversa e citar nos pontos-chave os assuntos de outra área; o contexto usado fica gravado em `coverage.operational` (jsonb, sem DDL).
  - Fora: ai-conversation-summary (contexto próprio) não recebeu o mesmo bloco; nome/e-mail do atendente e `profiles.role` ficam fora do prompt de propósito. Efeito só vale após o deploy das edges (deploy-functions.yml).
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Delimitar contexto profissional.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Departamento/papel/canal na análise
- **Existe hoje** (evidência da auditoria): Prompt recebe nome/regras gerais
- **Falta**: Separar assuntos por área
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

RLS/permissões

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Compras e vendas do mesmo contato se misturam

## Dependências

Nenhuma registrada.

## Critério de aceite

- Departamento/papel/canal na análise
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3506) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3506
