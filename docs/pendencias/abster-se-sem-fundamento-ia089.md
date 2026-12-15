# IA-089 — Abster-se sem fundamento

- **Estado**: ENTREGUE (verificado no código em 13/12/2026)
  - `chatbot-l1` separa falha da busca na base (`handled:false`, `reason:'kb_unavailable'`, sem chamar a IA) de base sem artigo relevante (`reason:'no_kb_match'`, `transfer_reason:'no_grounding'`).
  - Removido o fallback que injetava 5 artigos publicados quaisquer como "mais relevantes"; sem artigo, só saudação/despedida (`detected_intent`) é respondida, e citar artigo não recuperado também abstém.
  - Consulta da base: a RPC `search_knowledge_base` usa `websearch_to_tsquery` (AND de todas as palavras) — com o fallback removido, "Oi, qual o prazo de entrega para São Paulo?" não achava o artigo e o bot se absteria quase sempre. A edge (`buildKbSearchQuery`) agora envia só os termos significativos (minúsculas, sem pontuação, sem saudação/palavra de função PT-BR, ≥3 letras, até 12) unidos por ` or ` → `'praz' | 'entreg' | 'paul'` (conferido só-leitura em produção). Mensagem sem termo (ex.: "Oi, bom dia") não chama a RPC.
  - Limitação (sem DDL): o `ILIKE '%texto%'` da RPC recebe a consulta com " or " e quase nunca casa — o acerto vem só do FTS; OR aumenta o recall (um termo basta) e a ordenação por `ts_rank` decide; artigo com termo comum à pergunta mas assunto diferente pode entrar no contexto. Em 01/12/2026 a base de produção tinha 0 artigos publicados — enquanto isso o bot se abstém em tudo que não for saudação.
  - Provado por `supabase/functions/chatbot-l1/index.test.ts` (casos IA-089). Fora: UI não exibe o motivo (nenhum front lê `reason` do chatbot-l1) e o volume de respostas automáticas deve cair onde a busca não acha artigo — medir pelos logs.
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Abster-se sem fundamento.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Distinguir ausência de dado e falha
- **Existe hoje** (evidência da auditoria): Chatbot cai em 5 artigos sem relevância (chatbot-l1/index.ts:115-116); transfere por baixa confiança (:259-263)
- **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
- **Nota**: PR #3486 mergeada (`b5060e067ce0`, `merged=true`), commit ancestral de `origin/main`; o caminho `{ handled: false, ... }` do agente está em `supabase/functions/ai-assistant/index.ts`.
- **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.

- **Nota**: PR #3486 mergeada (`b5060e067ce0`, `merged=true`), commit ancestral de `origin/main`; o caminho `{ handled: false, ... }` do agente está em `supabase/functions/ai-assistant/index.ts`.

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

## Fechamento (13/12/2026)

Confirmado em `supabase/functions/chatbot-l1/index.ts`: `abstainNoGrounding` (linha 380) separa
falha de busca (`reason:'kb_unavailable'`, sem chamar a IA) de base sem artigo relevante
(`reason:'no_kb_match'`); o fallback dos 5 artigos publicados não existe mais. Nada pendente.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL (revisto em 10/12/2026)
<!-- origem 3844 --> - **Falta**: (revisto 10/12/2026) PR #3486 realmente mergeou em main (merge_commit b5060e067, merged_at 2026-12-01T05:18:51Z, base.ref=main, `git merge-base --is-ancestor b5060e067 origin/main` = true, HEAD atual dee4d1fe92). As linhas citadas existem em main (index.ts:182 `{handled:false,…
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3853 --> - **Estado**: ENTREGUE (revisto em 10/12/2026)
<!-- origem 3970 --> - **Em andamento**: PR #3843 + PR #3853 + PR #3902 (trata deste item; conferir o estado antes de refazer)
<!-- origem main --> - **Estado**: IMPLEMENTADO (conferido em 15/12/2026)
<!-- origem main --> - **Falta**: — (conferido em 15/12/2026; nada pendente — ver "Conferência de 15/12/2026")
<!-- origem main --> ## Conferência de 15/12/2026
<!-- origem main --> - PR #3486 mergeou em main (`merge_commit b5060e067`, `git merge-base --is-ancestor` = true).
<!-- origem main --> - Substância: `supabase/functions/chatbot-l1/index.ts` devolve `{handled:false}` quando não há fundamento, com `index.test.ts` cobrindo o caminho.
<!-- origem 3963 --> - **Estado**: PARCIAL (revisto em 10/12/2026)
<!-- origem 3963 --> - **Falta**: (revisto 10/12/2026) PR #3486 realmente mergeou em main (merge_commit b5060e067, merged_at 2026-12-01T05:18:51Z, base.ref=main, `git merge-base --is-ancestor b5060e067 origin/main` = true, HEAD atual dee4d1fe92). As linhas citadas existem em main (index.ts:182 `{handled:false,…
<!-- origem 4013 --> - **Estado**: ENTREGUE (verificado no código em 13/12/2026)
<!-- origem 4013 --> - **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
<!-- origem 4013 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
<!-- origem 4062 -->   - Consulta da base: a RPC `search_knowledge_base` usa `websearch_to_tsquery` (AND de todas as palavras) — com o fallback removido, "Oi, qual o prazo de entrega para São Pauloé" não achava o artigo e o bot se absteria quase sempre. A edge (`buildKbSearchQuery`) agora envia só os termos significativos (minúsculas, sem pontuação, sem saudação/palavra de função PT-BR, ≥3 letras, até 12) unidos por ` or ` → `'praz' | 'entreg' | 'paul'` (conferido só-leitura em produção). Mensagem sem termo (ex.: "Oi, bom dia") não chama a RPC.
