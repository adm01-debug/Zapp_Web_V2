# IA-060 — Medir utilidade da IA

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Medir utilidade da IA.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Aceitação, edição, retrabalho, tempo de resposta
- **Existe hoje** (evidência da auditoria): Nada (sem registro de uso/descarte de sugestão)
- **Falta**: Telemetria de aceitação + painel (reverificado 10/12/2026 — é PARCIAL, não "Nada": `copilot_feedback` (edit-distance + thumbs) já existe e grava, mas 0 registros em produção até hoje. "Aceitação" (sugestão gerada vs. usada/descartada) nunca é persistida — só em memória, descartada. Decisão de produto: desenhar a métrica de aceitação e o painel de visualização.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Não se sabe se a IA ajuda ou atrapalha

## Dependências

Nenhuma registrada.

## Critério de aceite

- Aceitação, edição, retrabalho, tempo de resposta
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).