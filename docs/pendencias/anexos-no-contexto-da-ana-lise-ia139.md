# IA-139 — Anexos no contexto da análise

- **Estado**: PARCIAL (18/12/2026) — itens 1 e 2 entregues; restam a transcrição automática e o texto de PDF.
  - Feito: quando a TELA manda as mensagens (filtro "qualquer data" ou sem contato), a análise de conversa (Visão) recebe a transcrição do áudio ("Áudio transcrito: …", até 1000 caracteres), o nome/legenda do documento e a legenda de imagem/vídeo, mascarados por `mascararParaIA` (`src/components/inbox/ai-tools/conteudoParaIA.ts`, ligado em `AIConversationAssistant.tsx` e `ChatToolPanels.tsx`). Orçamento agregado de 110000 caracteres: acima disso as mensagens enriquecidas voltam ao texto original, das mais antigas para as mais novas, para nenhuma conversa que hoje analisa receber 422.
  - **Feito em 18/12/2026** (itens 1 e 2 da lista abaixo):
    - Item 1 — o recorte por período no servidor passou a enriquecer o contexto: `loadPeriodMessages` (`supabase/functions/_shared/ai-conversation-pipeline.ts`) lê `transcription`, `caption` e `media_filename` e aplica a MESMA regra do cliente (`supabase/functions/_shared/conteudo-para-ia.ts`), com a máscara de `redactDocumentos` por cima. Quando o enriquecimento não cabe no teto agregado de 120000 caracteres, a mensagem volta ao `content` original — conversa que hoje analisa não passa a ser cortada por causa do anexo.
    - Item 2 — o webhook de entrada passou a gravar legenda e nome do arquivo: `parseMessageContent` (`supabase/functions/_shared/evolution-media.ts`) devolve `caption` e `mediaFilename` de imagem, vídeo, documento e `documentWithCaptionMessage`, e `handleIncomingMessage` (`supabase/functions/_shared/evolution-webhook-messages.ts`) grava em `messages.caption` / `messages.media_filename` logo depois do ingest. `content` continua com o fallback `[Imagem]`/`[Documento]`, então nada que lê só `content` mudou.
  - **Cobertura**: `supabase/functions/_shared/__tests__/ia139-anexos-contexto.test.ts` (12 casos: extração no parse, enriquecimento por tipo e o fallback do teto no recorte por período) + o teste de resposta interativa ajustado ao novo retorno do parse. 37 testes do webhook + 25 de contexto IA verdes; `deno check` limpo nos 4 arquivos.
  - Por que ainda não muda nada observável: áudio com `transcription` = 0/4400 (4078 `failed`, 322 `pending`); documento com `media_filename` = 0/867 antes desta PR; `caption` = 3 imagens no banco todo. O item 2 passa a popular `caption`/`media_filename` nas mensagens NOVAS; as antigas continuam sem o dado.
  - Falta, em ordem:
    1. ~~Recorte por período no servidor (IA-062)~~ — ENTREGUE em 18/12/2026 (ver acima).
    2. ~~Webhook gravar `media_filename` e `caption`~~ — ENTREGUE em 18/12/2026 (ver acima).
    3. Transcrição automática voltar a funcionar (100% `failed`/`pending`) — item próprio de transcrição; é o que dá conteúdo ao áudio no contexto.
    4. Texto extraído de PDF/documento: não existe coluna em `messages` (exige coluna e pipeline novos — decisão do dono).
- **Em andamento**: PR #3950 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Anexos no contexto da análise.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Incluir transcrições/extrações
- **Existe hoje** (evidência da auditoria): MessageSchema preserva type/mediaUrl
- **Falta**: Conteúdo extraído no contexto (reverificado 10/12/2026 — gap real confirmado em produção (SELECT ao vivo: 5365 áudios, 0 com transcrição; 1048 documentos, 0 com media_filename; 3 com caption — praticamente idêntico a 01/12/2026). PR #3613 (fechada sem merge, nunca revisada) já tentou a parte do webhook/transcrição. Decisão do dono: (a) extração de PDF exige coluna/pipeline novos (item 4 do próprio doc) e (b) sequenciar entre corrigir a transcrição automática (100% failed/pending) e o webhook de entrada da Evolution (caminho crítico de toda mensagem recebida) — nenhum dos dois isolado muda algo observável hoje.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Texto de PDF (31/12/2026)

Item 4 entregue sem coluna nova: `supabase/functions/_shared/texto-de-pdf.ts` lê o PDF na hora da
análise e nada é gravado. Vale quando a tela manda as mensagens e quando o servidor busca o período.

- Tetos: 3 PDFs mais novos do recorte, 4 MB, 5 páginas, 3.000 caracteres e 8 s. Falha não derruba a análise.
- Acesso pelo login do atendente (RLS de `messages` e do Storage); CPF, CNPJ e cartão mascarados.
- Não lê PDF digitalizado (só imagem) nem documento que ficou no link cifrado do WhatsApp (até 29/12/2026).

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Resumo ignora áudio/PDF

## Dependências

Nenhuma registrada.

## Critério de aceite

- Incluir transcrições/extrações
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).