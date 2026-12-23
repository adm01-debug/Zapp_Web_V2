# L-45 — Etiqueta do WhatsApp → estágio do pipeline

- **Estado**: OBSOLETO — dependia do pipeline removido em 07/10/2026 (L-20); a etiqueta continua gravada como tag
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 3.9 Telefonia e webhooks

## Descrição e origem

Etiqueta do WhatsApp → estágio do pipeline.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.9 Telefonia e webhooks).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: EVOLUTION_WEBHOOKS_DOCUMENTATION §10.2 ("usado para sincronizar o Pipeline de Vendas")
- **Existe hoje** (evidência da auditoria): handleLabelsAssociation só grava tag wa:<id>:<nome> (supabase/functions/_shared/evolution-webhook-handlers.ts:273-295)
- **Falta**: — (pipeline foi removido; L-20)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, integrações, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Baixo

## Dependências

L-20

## Critério de aceite

- EVOLUTION_WEBHOOKS_DOCUMENTATION §10.2 ("usado para sincronizar o Pipeline de Vendas")
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conclusão da conferência (13/12/2026)

O destino prometido por este item — "sincronizar o Pipeline de Vendas" — não existe mais: a tela foi
fundida em Tarefas em 07/10/2026 (ver L-20). O que existe e continua funcionando é o que o handler já faz:
`handleLabelsAssociation` (`supabase/functions/_shared/evolution-webhook-handlers.ts:273-295`) grava a
etiqueta do WhatsApp como tag `wa:<id>:<nome>` no contato. Não há trabalho parcial a retomar; mapear
etiqueta → estágio exigiria criar estágios, o que é decisão de produto nova.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: NÃO IMPLEMENTADO
<!-- origem 3963 --> - **Estado**: NÃO IMPLEMENTADO
