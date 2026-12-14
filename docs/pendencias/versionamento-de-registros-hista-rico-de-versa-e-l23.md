# L-23 — Versionamento de registros (histórico de versões)

- **Estado**: IMPLEMENTADO (14/12/2026 — anúncio retirado do catálogo in-app)
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 3.6 Contatos, CRM e Catálogo

## Descrição e origem

Versionamento de registros (histórico de versões).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.6 Contatos, CRM e Catálogo).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: CSF 6.16 ✅
- **Existe hoje** (evidência da auditoria): useVersions existe (src/hooks/system/useVersions.ts:17) mas nenhuma tela o consome (VersionHistory.tsx removido)
- **Falta**: nada — não há versionamento de registros no app; anúncio removido
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Implementado em 14/12/2026

Conferência byte a byte antes de tocar no item:

- `src/hooks/system/useVersions.ts` **não existe** na main — foi removido de propósito e há
  guarda que falha se voltar: `src/hooks/system/__tests__/useVersionsAusente.test.ts`
  (checa `existsSync` do arquivo e o barrel `@/hooks/system`).
- Nenhum `VersionHistory.tsx` no repositório (`git ls-tree -r --name-only origin/main | grep -i versionhistory` = 0).
- `VersionHistory` só aparece em `src/hooks/integrations/useTalkXTemplates.ts` e seu teste —
  histórico de **versões de template TalkX**, outro recurso, não versionamento de registros de contato.

Portanto o item "Versionamento de registros" na seção 6 (Gestão de Contatos) anunciava algo que não existe.

- item retirado de `src/components/docs/featuresSectionsData.ts` com comentário explicando o motivo;
- asserção negativa adicionada em `src/components/docs/__tests__/featuresSectionsData.test.ts`.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sem trilha visível de alterações de contato

## Dependências

Nenhuma registrada.

## Critério de aceite

- CSF 6.16 ✅
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).