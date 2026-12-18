# C100-95 — Runbook exclusão/legados

- **Estado**: PARCIAL — runbook escrito e marcado; as 2 receitas SQL nunca foram executadas
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.1 Plano Contatos 100 etapas (29/09)

## Descrição e origem

Runbook exclusão/legados.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.1 Plano Contatos 100 etapas (29/09)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: DoD: "2 receitas SQL testadas"
- **Existe hoje** (evidência da auditoria): docs/runbooks/contatos-exclusao-e-legados.md existe e está [x]; fechamento 01/10 lista B4 — receitas não testadas por execução (FECHAMENTO_01/10:234) e nunca foi baixado
- **Falta**: executar as 2 receitas SQL do runbook em banco descartável e registrar a saída
- **Verificação byte-a-byte**: conferido em 13/12/2026 — `docs/runbooks/contatos-exclusao-e-legados.md` existe; o fechamento de 01/10 (`FECHAMENTO_01/10`, item B4) registra que as receitas **não** foram testadas por execução. Não é seguro rodar receita de exclusão contra produção.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Restaurar contato excluído hoje é SQL manual não testado

## Dependências

Banco local

## Critério de aceite

- DoD: "2 receitas SQL testadas"
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conclusão da conferência (13/12/2026)

Não é trabalho perdido — é trabalho **não validado**. O runbook está escrito e conferido; o que falta é
rodar as duas receitas SQL contra um banco descartável e anexar a saída. Não executo contra produção
porque uma delas apaga contato (regra de dado destrutivo).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: DIVERGENTE
<!-- origem 3844 --> - **Falta**: Executar as 2 receitas em banco local e registrar
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3963 --> - **Estado**: DIVERGENTE
<!-- origem 3963 --> - **Falta**: Executar as 2 receitas em banco local e registrar
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
