# E-05 — Game day / exercício de DR / restore provado

- **Estado**: NÃO IMPLEMENTADO
- **Em andamento**: PR #3820 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P2
- **Anexo**: 08 · **Seção**: 3.10 Engenharia (100 etapas Cline, REFACTORING_REPORT, ADRs, audit_report)

## Descrição e origem

Game day / exercício de DR / restore provado.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.10 Engenharia (100 etapas Cline, REFACTORING_REPORT, ADRs, audit_report)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: etapas 070, 079, 095
- **Existe hoje** (evidência da auditoria): docs/BACKUP-RECOVERY-STRATEGY.md existe; nenhum registro de exercício
- **Falta**: exercício com evidência (reverificado 10/12/2026 — confirmado NÃO INICIADO (reauditoria de 05/12/2026 já chegou à mesma conclusão). Exige ação real de infraestrutura (disparar restore/PITR via painel Supabase, medir RPO/RTO) que depende de decisão de custo/plano e acesso ao painel (billing) que o MCP de banco SELECT-only não oferece — dependência explícita "Joaquim/infra" no próprio cartão. Item-gêmeo de PITR-teste-de-restore (CE33/ME21/SL029), mesma dependência.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Restore pode falhar no dia do incidente

## Dependências

Joaquim/infra

## Critério de aceite

- etapas 070, 079, 095
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).