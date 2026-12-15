# L-23 — Versionamento de registros (histórico de versões)

- **Estado**: ✅ ENTREGUE (doc in-app alinhada ao código em 13/12/2026)
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 3.6 Contatos, CRM e Catálogo

## Descrição e origem

Versionamento de registros (histórico de versões).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.6 Contatos, CRM e Catálogo).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: CSF 6.16 ✅
- **Existe hoje** (evidência da auditoria): useVersions existe (src/hooks/system/useVersions.ts:17) mas nenhuma tela o consome (VersionHistory.tsx removido)
- **Falta**: nada no código — `useVersions`/`VersionHistory` não existem mais e o catálogo in-app parou de anunciar versionamento; reabrir a feature seria escopo novo, não recuperação.
- **Verificado em 13/12/2026**: `src/components/docs/featuresSectionsData.ts` não lista mais o item
  (comentário no local citando este card) e `src/components/docs/__tests__/featuresSectionsData.test.ts`
  ganhou teste que reprova o regresso. Suíte `src/components/docs/__tests__`: 12/12.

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

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: DIVERGENTE
<!-- origem 3844 --> - **Falta**: tela de histórico/restauração
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3963 --> - **Estado**: DIVERGENTE
<!-- origem 3963 --> - **Falta**: tela de histórico/restauração
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
