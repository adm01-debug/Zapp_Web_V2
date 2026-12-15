# LGPD-2 — Exportação/portabilidade e exclusão a pedido do titular

- **Estado**: NÃO IMPLEMENTADO (reverificado 12/12/2026 — confirmado)
- **Prioridade**: P1
- **Anexo**: 07 · **Seção**: 3.8 LGPD, backup, observabilidade e segurança operacional

## Descrição e origem

Exportação/portabilidade e exclusão a pedido do titular.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.8 LGPD, backup, observabilidade e segurança operacional).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Função de exportação + SLA 15 dias
- **Existe hoje** (evidência da auditoria): nada no src/edges (grep vazio)
- **Falta**: Implementar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Não há como atender pedido do titular no prazo

## Dependências

Nenhuma registrada.

## Critério de aceite

- Função de exportação + SLA 15 dias
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reverificação 12/12/2026

Confirmado por evidência negativa explícita, não por ausência de busca:

- `supabase/functions` não tem nenhuma função de LGPD/exportação (`ls | grep -i "lgpd|export|titular"`: zero).
- `grep` por `portabilidade`, `direito_do_titular` e `exportar_dados` em `supabase/functions` e `supabase/migrations`: zero resultados.
- O que existe é retenção automática por prazo (LGPD-1, `supabase/migrations/20261204200000_lgpd1_gatilho_aceita_expurgo.sql`, anonimização com tombstone), que **não** atende pedido de titular.

**Falta**: função que exporte os dados de um contato (JSON), caminho de exclusão a pedido e trilha de auditoria com SLA de 15 dias.

<!-- recuperado de r4080 (consolidacao 2026-12-19: linhas exclusivas dessa versao do card) -->
- **Estado**: NÃO IMPLEMENTADO (reverificado 12/12/2026 — confirmado)
## Reverificação 12/12/2026
Confirmado por evidência negativa explícita, não por ausência de busca:
- `supabase/functions` não tem nenhuma função de LGPD/exportação (`ls | grep -i "lgpd|export|titular"`: zero).
- `grep` por `portabilidade`, `direito_do_titular` e `exportar_dados` em `supabase/functions` e `supabase/migrations`: zero resultados.
- O que existe é retenção automática por prazo (LGPD-1, `supabase/migrations/20261204200000_lgpd1_gatilho_aceita_expurgo.sql`, anonimização com tombstone), que **não** atende pedido de titular.
**Falta**: função que exporte os dados de um contato (JSON), caminho de exclusão a pedido e trilha de auditoria com SLA de 15 dias.
