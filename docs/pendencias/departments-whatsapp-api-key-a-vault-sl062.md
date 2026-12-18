# SL-062 — departments.whatsapp_api_key → Vault

- **Estado**: ENTREGUE — ? IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 07 · **Seção**: 3.6 Pendências do Dono (08/10) — itens da área

## Descrição e origem

departments.whatsapp_api_key → Vault.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.6 Pendências do Dono (08/10) — itens da área).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: DROP COLUMN, segredo no Vault
- **Existe hoje** (evidência da auditoria): 20261006213734_team_chat_f10_department_whatsapp_safe_config.sql deixa de devolver o segredo em claro; coluna continua em texto puro
- **Falta**: Mover para Vault + DROP
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Segredo de WhatsApp em tabela comum

## Dependências

trilha de banco

## Critério de aceite

- DROP COLUMN, segredo no Vault
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Entregue (05/12/2026)

Migration `supabase/migrations/20261205210000_sl062_departments_segredo_vault.sql`:

- `public.departments.whatsapp_api_key_vault_id` (uuid) referencia o segredo em `vault.secrets`.
- Os valores que estavam em texto puro viram segredos `department_whatsapp_api_key_<id>` no Vault
  (idempotente: segredo existente e reaproveitado).
- `set_department_whatsapp_config` grava no Vault (`create_secret` na 1a vez, `update_secret` nas
  seguintes) e **nunca** em coluna de tabela; guarda canonica, vocabulario de modo, "p_api_key NULL =
  manter", auditoria `whatsapp_updated` com `has_api_key` medindo o estado armazenado: tudo preservado.
- `get_department_whatsapp_config` (tela) continua devolvendo `mode, instance_id, has_api_key`.
- `get_department_whatsapp_credentials` / `get_department_whatsapp_api_key` (service_role-only) devolvem
  a chave decifrada do Vault, mesmo formato e mesmas permissoes.
- `DROP COLUMN whatsapp_api_key` executado **somente** quando nao resta valor sem referencia no Vault
  (zero perda de dado); a migration aborta o drop e avisa caso contrario.

Prova: `scripts/db-audit/sl062-department-whatsapp-vault.test.sh` (27 assercoes, PostgreSQL 17
descartavel com Vault falso, migration REAL). Roda no `.github/workflows/db-guard.yml`.
Replay local: `REPLAY=verde`, 1187 ok, 0 falha inesperada.

Pendente do dono: promover a migration a producao (regra 8 ? contem DDL).

## Conferencia de 13/12/2026
Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ? IMPLEMENTADO
<!-- origem 4062 --> - **Estado**: é IMPLEMENTADO
<!-- origem 4062 --> Pendente do dono: promover a migration a producao (regra 8 é contem DDL).
