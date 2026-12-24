# SEC-FRONTEND-02 — href sem validação (XSS no clique)

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — já coberto por PR mergeada #3281)
- **Prioridade**: P2
- **Anexo**: 07 · **Seção**: 3.9 Achados de segurança de 07/10 (Y24–Y29) — tratamento previsto no §5 do plano de qualidade

## Descrição e origem

href sem validação (XSS no clique).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.9 Achados de segurança de 07/10 (Y24–Y29) — tratamento previsto no §5 do plano de qualidade).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: isSafeHttpUrl
- **Existe hoje** (evidência da auditoria): Contact360Helpers.tsx:136,245
- **Falta**: ~~Aplicar guard existente~~ — já coberto por PR mergeada: #3281 (19/11/2026) ligou `isSafeHttpUrl`/`isSafeExternalHref` (`src/lib/urlSafety.ts`) em `Contact360Helpers.tsx` (logo_url, website, redes sociais). Confirmado: 17 testes passando (`urlSafety.test.ts`, `urlSafety.href-seguro.test.ts`).
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Script malicioso vindo do CRM roda com a sessão do atendente

## Dependências

Nenhuma registrada.

## Critério de aceite

- isSafeHttpUrl
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3281) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — já coberto por PR mergeada #3281)
