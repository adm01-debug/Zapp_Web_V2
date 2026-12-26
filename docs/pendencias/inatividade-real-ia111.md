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

## Reaberto e corrigido — 22/12/2026

O veredicto acima estava **errado no essencial**: a primeira leitura da tela (que é o que o operador
vê ao abrir) usava `contacts.updated_at` — campo mutado por qualquer edição de cadastro. Editar o
contato "reiniciava" a inatividade e o risco despencava **sem nenhuma interação nova**; e como o
servidor mede por mensagem, a tela e o recálculo discordavam entre si.

O que foi feito (sem consulta pesada, sem função nova no banco):

- `src/services/churnEngagement.ts` — leitura da última mensagem por contato pela RPC
  `get_last_message_dates` (GROUP BY `contact_id`, `MAX(created_at)`), que já existe, já filtra por
  `is_contact_visible_to_user` e é a mesma usada na lista de contatos. Uma chamada por carga de tela,
  não uma por contato.
- `src/components/ai/churnRisk.ts` — `computeChurnRisk(contact, now, engagement)` mede a inatividade
  pela última **mensagem**; sem mensagem preserva a lacuna (`daysSinceLastMessage: null` +
  motivo "Sem histórico de interação registrado"), como o servidor. `updated_at` saiu do tipo como
  fonte de cálculo (fica só documentado como ignorado).
- `src/components/ai/ChurnPredictionDashboard.tsx` — busca o engajamento antes de calcular, mostra
  "sem interação registrada" em vez de "0d sem contato" e não usa mais `updated_at` (nem no `select`
  nem na ordenação). Falha na leitura de mensagens não inventa inatividade pelo cadastro.
- Testes: `src/components/ai/__tests__/ChurnPredictionDashboard.ia111.test.tsx` (7 casos: cadastro
  editado hoje + mensagem de 100 dias atrás continua crítico; mensagem recente com cadastro antigo
  dá risco baixo; lacuna preservada; clock skew; RPC chamada com os ids; dias na tela; falha de RPC).
  As 3 suítes existentes do painel seguem verdes (94 testes em `src/components/ai/__tests__/`).

**Estado real**: ✅ ENTREGUE — cliente e servidor medem a mesma coisa.
