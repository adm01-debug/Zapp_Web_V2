# IA-089 — Abster-se sem fundamento

- **Estado**: IMPLEMENTADO (12/12/2026 — o motivo da abstenção chega à tela; falta só uma fonte de estoque/prazo/desconto para o IA-074 confirmar promessa)
  - `chatbot-l1` separa falha da busca na base (`handled:false`, `reason:'kb_unavailable'`, sem chamar a IA) de base sem artigo relevante (`reason:'no_kb_match'`, `transfer_reason:'no_grounding'`).
  - Removido o fallback que injetava 5 artigos publicados quaisquer como "mais relevantes"; sem artigo, só saudação/despedida (`detected_intent`) é respondida, e citar artigo não recuperado também abstém.
  - Consulta da base: a RPC `search_knowledge_base` usa `websearch_to_tsquery` (AND de todas as palavras) — com o fallback removido, "Oi, qual o prazo de entrega para São Paulo?" não achava o artigo e o bot se absteria quase sempre. A edge (`buildKbSearchQuery`) agora envia só os termos significativos (minúsculas, sem pontuação, sem saudação/palavra de função PT-BR, ≥3 letras, até 12) unidos por ` or ` → `'praz' | 'entreg' | 'paul'` (conferido só-leitura em produção). Mensagem sem termo (ex.: "Oi, bom dia") não chama a RPC.
  - Limitação (sem DDL): o `ILIKE '%texto%'` da RPC recebe a consulta com " or " e quase nunca casa — o acerto vem só do FTS; OR aumenta o recall (um termo basta) e a ordenação por `ts_rank` decide; artigo com termo comum à pergunta mas assunto diferente pode entrar no contexto. Em 01/12/2026 a base de produção tinha 0 artigos publicados — enquanto isso o bot se abstém em tudo que não for saudação.
  - Provado por `supabase/functions/chatbot-l1/index.test.ts` (casos IA-089).
  - **Tela (12/12/2026)**: o motivo que faltava já era gravado — o IA-107 passa o `transfer_reason` como `p_note` e o RPC `transfer_conversation` grava `metadata.note` no evento. A linha do tempo de SLA lia `to_agent_id`/`to_queue_id` e descartava `metadata`, então a transferência aparecia sem explicação. Agora o select traz `metadata`, o marco ganha `note` e a seção mostra `Motivo: …` com o código traduzido (`no_grounding` → "bot sem base para responder"); motivo desconhecido aparece cru, nunca some. Provado por `src/lib/__tests__/slaTimeline.test.ts`, `src/hooks/sla/__tests__/useContactSlaTimeline.test.tsx` e `src/components/inbox/contact-details/__tests__/SlaTimelineSection.test.tsx`.
  - Fora do escopo deste item: o volume de respostas automáticas deve cair onde a busca não acha artigo — medir pelos logs.
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Abster-se sem fundamento.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Distinguir ausência de dado e falha
- **Existe hoje** (evidência da auditoria): Chatbot cai em 5 artigos sem relevância (chatbot-l1/index.ts:115-116); transfere por baixa confiança (:259-263)
- **Falta**: (revisto 10/12/2026) PR #3486 realmente mergeou em main (merge_commit b5060e067, merged_at 2026-12-01T05:18:51Z, base.ref=main, `git merge-base --is-ancestor b5060e067 origin/main` = true, HEAD atual dee4d1fe92). As linhas citadas existem em main (index.ts:182 `{handled:false,…
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Resposta factual fabricada

## Dependências

Nenhuma registrada.

## Critério de aceite

- Distinguir ausência de dado e falha
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).