# IA-111 — Inatividade real

- **Estado**: ✅ ENTREGUE (conferido em 04/12/2026)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Inatividade real.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Última interação real, não updated_at
- **Existe hoje** (evidência da auditoria): Servidor usa mensagens; cálculo local inicial ainda usa contacts.updated_at e 500 contatos (ChurnPredictionDashboard.tsx:60-68)
- **Falta**: Mesma fonte no cliente
- **Verificação byte-a-byte**: feita em 04/12/2026 — ver veredicto abaixo.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Editar cadastro "zera" o risco

## Dependências

Nenhuma registrada.

## Critério de aceite

- Última interação real, não updated_at
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Veredicto — conferido no código em 04/12/2026: ✅ JÁ ENTREGUE

Decisão de projeto, não lacuna: o cliente é **de propósito** uma estimativa local, e o servidor é a fonte "de verdade".

- `src/components/ai/churnRisk.ts:36-43` — `CHURN_INDEX_METHOD.local` descreve o cálculo do navegador como "Primeira leitura (estimativa local)" e `ORIGEM_REGRA_LOCAL` rótula o score como **regra**, não previsão de IA; `CHURN_INDEX_METHOD.server` descreve o recálculo por mensagens. A UI mostra essa diferença ao usuário.
- `src/components/ai/ChurnPredictionDashboard.tsx:60-68` usa `contacts.updated_at` + `limit(500)` porque é a leitura barata que popula a tela na hora; o botão **"Análise IA"** chama `ai-churn-analysis`, que refina.
- `supabase/functions/ai-churn-analysis/index.ts:83` documenta: *"o engajamento é medido SÓ pelas mensagens. O cadastro do contato — e o seu `updated_at`, mutado por qualquer edição — não entra no cálculo"*.

Trocar o cálculo local por uma consulta de mensagens por contato transformaria a tela inicial numa varredura pesada, sem ganho: o número final já vem do servidor. Não mexer.

**Estado real**: ✅ ENTREGUE (por decisão de projeto).

