# MIG-71 — CSP aplicada

- **Estado**: PARCIAL
- **Prioridade**: P2
- **Anexo**: 05 · **Seção**: 3.9 Migração fresh install (docs/migration) e handoffs antigos

## Descrição e origem

CSP aplicada.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.9 Migração fresh install (docs/migration) e handoffs antigos).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: CSP com allowlist
- **Existe hoje** (evidência da auditoria): Só Content-Security-Policy-Report-Only (vercel.json:28)
- **Falta**: Passar para enforce (reverificado 10/12/2026 — confirmado ainda Report-Only (vercel.json:50, nenhum header Content-Security-Policy enforce em lugar nenhum do repo). O próprio código (csp-report/index.ts:1-6) condiciona o enforce à revisão prévia dos relatórios de violação reais — que NUNCA são persistidos (0 tabelas csp_* em produção, só log efêmero de runtime da edge, sem ferramenta de acesso neste sandbox). Risco alto se aplicado sem essa calibração (CSP errada derruba a aplicação inteira para todos os usuários) — docs/qa/04-PLANO.md:916-937 já classifica como risco alto. Duplicata de 060/091.)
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

banco, RLS/permissões

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Proteção contra XSS só observa

## Dependências

Nenhuma registrada.

## Critério de aceite

- CSP com allowlist
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).