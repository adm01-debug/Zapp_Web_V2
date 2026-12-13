# L-22 — Avatar gerado por IA

- **Estado**: IMPLEMENTADO (13/12/2026 — retirado do catálogo in-app)
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 3.6 Contatos, CRM e Catálogo

## Descrição e origem

Avatar gerado por IA.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.6 Contatos, CRM e Catálogo).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: IMPROVEMENT P3.9 ✅, CSF 5.12
- **Existe hoje** (evidência da auditoria): AIAvatarGenerator.tsx removido; nada equivalente no código
- **Falta**: nada — anúncio removido; não há gerador de avatar por IA
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Baixo

## Dependências

Nenhuma registrada.

## Critério de aceite

- IMPROVEMENT P3.9 ✅, CSF 5.12
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Implementado em 13/12/2026

`src/components/docs/featuresSectionsData.ts` (seção 5, Inteligência Artificial) anunciava **Gerador de avatar por IA**. O `AIAvatarGenerator.tsx` foi removido e não há componente nem Edge equivalente (`grep` por `generateAvatar`/`AIAvatar` em `src/` e `supabase/functions` = 0 ocorrências).

- item retirado, com comentário no arquivo explicando o motivo;
- asserção negativa adicionada em `src/components/docs/__tests__/featuresSectionsData.test.ts`.
