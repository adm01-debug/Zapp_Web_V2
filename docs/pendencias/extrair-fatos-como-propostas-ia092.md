# IA-092 — Extrair fatos como propostas

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Extrair fatos como propostas.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Sugestões estruturadas revisáveis
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: Desenho completo (reverificado 10/12/2026 — confirmado "Existe hoje: Nada": `conversation_memory.facts` só é gravado manualmente pelo atendente, nenhuma tabela de propostas/sugestões existe. O item não tem desenho definido (Falta/Raio de impacto/Dependências vazios na auditoria original) — faltam decisões de produto antes de qualquer diff: o que conta como "fato" extraível, onde a proposta fica armazenada (tabela nova com RLS própria vs. extensão de `conversation_memory`) e a UX de revisão/aprovação.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Sugestões estruturadas revisáveis
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).