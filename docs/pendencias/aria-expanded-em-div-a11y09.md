# A11Y-09 — aria-expanded em div

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3497 (DASH-089)
  - Já estava na `main`: o `CollapsibleTrigger` envolve um `<button type="button">` (`ProgressiveDisclosureDashboard.tsx`) e o `SectionHeader` não tem mais onClick (sem toggle duplo). Prova em `src/components/dashboard/__tests__/ProgressiveDisclosure.a11y.test.tsx`.
  - Só esta linha de estado mudou; a conferência foi feita no PR #3517.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.8 Resíduos/débitos do Dashboard e auditoria A11Y

## Descrição e origem

aria-expanded em div.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.8 Resíduos/débitos do Dashboard e auditoria A11Y).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: —
- **Existe hoje** (evidência da auditoria): ProgressiveDisclosureDashboard.tsx:76-77 (asChild com div)
- **Falta**: Botão real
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

- —
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3497) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3497 (DASH-089)
