# IA-083 — Ingestão rastreável

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Ingestão rastreável.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Extração, trechos, hash, origem
- **Existe hoje** (evidência da auditoria): _shared/ai-kb-ingest.ts + ai-kb-ingest (só formatos texto; PDF/DOCX ficam unsupported, ai-kb-ingest.ts:17,30); sem hash/trechos
- **Falta**: PDF/DOCX, hash, versões
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Manuais em PDF não viram conhecimento

## Dependências

Nenhuma registrada.

## Critério de aceite

- Extração, trechos, hash, origem
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Veredicto — 05/12/2026

**✅ IMPLEMENTADO** (formato PDF/DOCX fica fora do escopo, ver abaixo).

| Peça | Onde | O que faz |
| --- | --- | --- |
| Hash do conteúdo | `_shared/ai-kb-ingest.ts` → `sha256Text()` | sha256 hex do **texto extraído**; reingerir o mesmo documento dá o mesmo hash. Gravado em `knowledge_base_articles.content_sha256` (com índice parcial para dedup). |
| Trechos | `chunkKbText()` + tabela `knowledge_base_chunks` | Corte de ~1.200 chars com 200 de sobreposição, em fim de frase quando possível; guarda `chunk_index`, `char_start`, `char_end`. RLS: leitura para artigo publicado (ou admin/supervisor), escrita só `service_role`. |
| Origem | `kbSourceOrigin()` → `source_origin` | `bucket/caminho` no storage, para auditoria. |
| Ligação ponta a ponta | `supabase/functions/ai-kb-ingest/index.ts` | O INSERT do artigo já leva hash, `chunk_count` e origem; os trechos são gravados antes do `completed`; falha nos trechos desfaz o artigo (sem mentir sobre `chunk_count`). A resposta HTTP devolve `chunks`, `contentSha256` e `origin`. |

**Formato PDF/DOCX — não implementado de propósito.** O próprio módulo declara a regra 2: *"formato sem extrator local NÃO vira artigo — a tela diz isso"*. Extrair PDF exige dependência binária (pdfjs/deno-dom) rodando em edge, com custo e risco de memória; hoje o arquivo fica `unsupported` e a UI avisa. Fica registrado como evolução, não como pendência escondida.

**Validação**: Postgres 17 descartável — migration aplica, **é idempotente**, unique `(article_id, chunk_index)` e check `char_end > char_start` recusam linha errada, `ON DELETE CASCADE` limpa os trechos. `deno test _shared` → **1110 passed**. `deno check` do handler RC=0. `ai-kb-ingest-chunks.test.ts` cobre hash (vetor SHA-256 `abc`), cobertura sem buraco entre trechos e sobreposição exata.

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO
