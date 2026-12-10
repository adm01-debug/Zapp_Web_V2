# IA-096 — Memória por atendimento/assunto

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Memória por atendimento/assunto.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Episódios separados
- **Existe hoje** (evidência da auditoria): Memória só por contact_id
- **Falta**: Segmentação (reverificado 10/12/2026 — confirmado: `conversation_memory` tem `UNIQUE(contact_id)`, uma linha por contato, sem episódio/assunto/ticket. Vários consumidores dependem desse formato hoje. Decisão de produto antes de qualquer migration: o que delimita um novo "episódio" (ticket fechado/reaberto, gap de inatividade, ou troca de assunto por IA) e como migrar o dado existente sem perder histórico.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Problema antigo contamina conversa nova

## Dependências

Nenhuma registrada.

## Critério de aceite

- Episódios separados
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).