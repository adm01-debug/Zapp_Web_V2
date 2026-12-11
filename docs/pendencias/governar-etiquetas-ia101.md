# IA-101 — Governar etiquetas

- **Estado**: PARCIAL
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Governar etiquetas.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Catálogo versionado e protegido
- **Existe hoje** (evidência da auditoria): RPC atômica preserva humanas (IA-028)
- **Falta**: Catálogo/alias/revisão (reverificado 10/12/2026 — confirmado ao vivo: `ai_conversation_tags` só tem texto livre, nenhuma tabela de catálogo/alias/revisão existe. `docs/ia/IA-007-reuso-infraestrutura.md:241` já decidiu "estender tabelas existentes", mas não define o schema do catálogo, semântica de alias, quem aprova etiqueta nova nem o que fazer com as etiquetas livres já gravadas — decisões de produto que faltam antes de qualquer migration.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

IA cria etiqueta arbitrária

## Dependências

Nenhuma registrada.

## Critério de aceite

- Catálogo versionado e protegido
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).