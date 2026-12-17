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

## Reverificado (12/12/2026) — metade entregue: edge em enforce

O gap se parte em dois, e só um lado estava livre para virar `enforce`:

- **Edge (entregue nesta rodada)**: `SECURITY_HEADERS` em `_shared/validation.ts:112` e a resposta 422 de
  `_shared/schemas.ts:777` passam de `Content-Security-Policy-Report-Only` para `Content-Security-Policy`
  (`default-src 'none'` cobrindo script, estilo, imagem, fonte, conexão, mídia, objeto, frame, base e form).
  Risco zero por construção: são respostas JSON de API, não documentos — nenhum recurso carrega ali.
  Seguro para blindar sem calibração.
- **Front (`vercel.json:50`) segue Report-Only** — e deve seguir até existir o histórico de violações. É a
  única parte que pode derrubar a aplicação para todos os usuários, e o material de calibração não existe:
  `csp-report/index.ts` foi escrito para **não persistir** (o cabeçalho do arquivo diz que o objetivo é ter os
  relatórios no log da edge), `pg_policies`/schema de produção não têm nenhuma tabela `csp_*`, e o log da edge
  não é acessível por este ambiente (REST do Supabase não expõe logs; a Analytics API exige PAT com
  privilégio de projeto, e o PAT disponível recebe `Your account does not have the necessary privileges`).

**O que falta, em ordem**: persistir o relatório (tabela `csp_violations` ou receptor que grave por edge) →
7 dias de tráfego real → ajustar `connect-src`/`img-src` a partir das diretivas violadas → então trocar
`Report-Only` por enforce no `vercel.json`. Sem o passo 1 a decisão do passo 4 é aposta.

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