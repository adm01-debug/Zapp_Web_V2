# IA-075 — Conhecimento relevante nas sugestões

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Conhecimento relevante nas sugestões.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`NÃO IMPLEMENTADO`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: Usar search_knowledge_base
- **Prova de hoje**: supabase/functions/ai-suggest-reply/index.ts:68-94: pega a última mensagem do cliente e chama rpc('search_knowledge_base', { search_query, max_results: 5 }) (linha 79); em erro do RPC o contexto fica vazio, sem fallback para os 10 artigos publicados (linhas 83-85), e o prompt usa o rank como relevância (linha 90). A função search_knowledge_base existe em pg_proc do projeto oficial. Edge no manifesto: supabase/deployment-manifest.json:1472-1473. Teste offline cobrindo o POST no RPC e o artigo relevante no system: supabase/functions/ai-suggest-reply/index.test.ts:200-265 (ARTIGO_MENTIRA / TOKEN-MENTIRA-7f3a).

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Busca por relevância em vez dos primeiros artigos
- **Existe hoje** (evidência da auditoria): ai-suggest-reply/index.ts:65-68 pega 10 artigos publicados sem relevância
- **Falta**: Usar search_knowledge_base
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sugestão ignora o artigo certo

## Dependências

Nenhuma registrada.

## Critério de aceite

- Busca por relevância em vez dos primeiros artigos
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).