# 060 — CSP enforce + headers

- **Estado**: PARCIAL
- **Prioridade**: P2
- **Anexo**: 07 · **Seção**: 3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos

## Descrição e origem

CSP enforce + headers.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: CSP aplicado
- **Existe hoje** (evidência da auditoria): validation.ts:116-125 Content-Security-Policy-Report-Only nas edges; front em report-only
- **Falta**: Promover a enforce (reverificado 10/12/2026 — confirmado ainda Report-Only nos 2 pontos (edges: _shared/validation.ts:116; front: vercel.json) — mesma lacuna de MIG-71/091. Relatórios de violação não são persistidos em nenhum lugar consultável (só log efêmero da edge). Promover para enforce sem esse histórico pode bloquear silenciosamente OAuth/mapas/mídia do WhatsApp/widgets para todos os usuários — decisão de risco de produção do dono.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, RLS/permissões, functions, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

XSS menos contido

## Dependências

Nenhuma registrada.

## Critério de aceite

- CSP aplicado
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).