# 092 — bundle-secret-guard pós-deploy

- **Estado**: ENTREGUE
- **Prioridade**: P3
- **Anexo**: 07 · **Seção**: 3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos

## Descrição e origem

bundle-secret-guard pós-deploy.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Varredura diária do bundle
- **Existe hoje** (evidência da auditoria): gitleaks em fonte; sem varredura do bundle publicado
- **Falta**: nada — o que o item descrevia já existe em main.
- **Nota**: `scripts/ci/check-bundle-secrets.mjs` faz exatamente a varredura do bundle PUBLICADO (`dist/`): extrai todo JWT, decodifica o payload e reprova `role=service_role`, além de auditar `.env.production`; roda na CI em `.github/workflows/ci.yml:340` (`node scripts/ci/check-bundle-secrets.mjs`). O "sem varredura do bundle publicado" do ledger não vale mais.
- **Verificação byte-a-byte**: feita em 12/12/2026 — código (e banco, quando citado) conferido item a item.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Varredura diária do bundle
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3844 --> - **Falta**: —
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
