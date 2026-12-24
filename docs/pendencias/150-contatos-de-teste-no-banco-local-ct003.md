# CT-003 — 150+ contatos de teste no banco local

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR 3516
  - `scripts/db/seed-contatos-redesign-local.sql` ganhou mais 130 contatos gerados (ids 41-170): ~170 no total, ~168 visíveis, com os 6 tipos + sem tipo, e-mail em 2 de cada 3, retrato em 1 de cada 4 e empresa em 1 de cada 5. Continua só DML, idempotente e com as 3 travas anti-produção.
  - O wrapper agora exige >= 150 contatos e >= 148 visíveis (antes 38-45 e 36-43). Rodado contra Postgres 16 descartável: antes 0 · 1ª aplicação 170 · 2ª 170, 18 checagens OK; `--rollback` voltou a 0.
  - Fora: `assigned_to` (vários vendedores) não é preenchido — depende de perfis existentes no banco local. Não rodado no banco local real da tarefa (`zapp-db-local`), só numa tabela `contacts` mínima com as mesmas colunas e restrições usadas.
- **Prioridade**: P2
- **Anexo**: 04 · **Seção**: 3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)

## Descrição e origem

150+ contatos de teste no banco local.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Seed local realista
- **Existe hoje** (evidência da auditoria): sem seed em supabase/
- **Falta**: Criar seed
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Testes visuais/filtros sem dados reais

## Dependências

zapp-db-local

## Critério de aceite

- Seed local realista
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR 3516
