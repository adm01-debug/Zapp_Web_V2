# IA-139 - Anexos no contexto da análise

<<<<<<< HEAD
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
=======
- **Estado**: PARCIAL (13/12/2026) - item 1 (recorte do período no servidor) **entregue** nesta rodada.
  - Feito (tela, 01/12/2026): quando a TELA manda as mensagens, a análise recebe transcrição de áudio, nome do documento e legenda de imagem/vídeo, mascarados por `mascararParaIA` (`src/components/inbox/ai-tools/conteudoParaIA.ts`, ligado em `AIConversationAssistant.tsx` e `ChatToolPanels.tsx`). Orçamento agregado de 110000 caracteres.
  - **Feito (servidor, 13/12/2026)**: `loadPeriodMessages` lia só `content`, então a análise do período (padrão "7 dias" com contato) perdia toda a mídia. Agora lê `transcription`, `caption` e `media_filename` e aplica o mesmo enriquecimento por `conteudoDoTurno` antes do truncamento e da máscara de PII.
  - Falta, em ordem:
<<<<<<< HEAD
    1. Recorte por período no servidor (IA-062, padrão "7 dias" com contato): `loadPeriodMessages` em `supabase/functions/_shared/ai-conversation-pipeline.ts` lê só `content`; precisa ler `transcription`/`caption`/`media_filename` e aplicar o mesmo enriquecimento + máscara.
    2. Webhook gravar `media_filename` e `caption` das mensagens recebidas (`supabase/functions/_shared/evolution-webhook-messages.ts`).
    3. Transcrição automática voltar a funcionar (100% `failed`/`pending`) — item próprio de transcrição.
>>>>>>> e760b272be5 (fix(ia): analise do periodo leva transcricao, documento e legenda ao enriquecimento (IA-139))
    4. Texto extraído de PDF/documento: não existe coluna em `messages` (exige coluna e pipeline novos — decisão do dono).
- **Em andamento**: PR #3950 (trata deste item; conferir o estado antes de refazer)
=======
    1. ~~Recorte por período no servidor (IA-062)~~ - **fechado em 13/12/2026** (ver "Entrega").
    2. Webhook gravar `media_filename` e `caption` das mensagens recebidas (`supabase/functions/_shared/evolution-webhook-messages.ts`) - conferido em 13/12/2026: **nenhuma ocorrência** de `media_filename` nem `caption` no arquivo.
    3. Transcrição automática voltar a funcionar (100% `failed`/`pending`) - item próprio de transcrição.
    4. Texto extraído de PDF/documento: não existe coluna em `messages` (exige coluna e pipeline novos - decisão do dono).
>>>>>>> 1a658997acf (fix(ia): analise do periodo leva transcricao, documento e legenda ao enriquecimento (IA-139))
- **Prioridade**: P2
- **Anexo**: 02 - **Seção**: 3.1 Plano IA 200 etapas - itens pendentes

## Descrição e origem

Anexos no contexto da análise.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas - itens pendentes).

## Entrega (item 1, 13/12/2026)

**Causa raiz** - `supabase/functions/_shared/ai-conversation-pipeline.ts`, `loadPeriodMessages`: a consulta era
`select('id, sender, content, message_type, created_at')` e o turno saía de `row.content`. A tela enriquecia;
o servidor, que é quem atende o recorte por período (`ai-conversation-analysis`), não. Resultado: o usuário com contato selecionado e "últimos N dias" analisava uma conversa sem áudio transcrito, sem nome de documento e sem legenda.

**Correção**
- `conteudoDoTurno(row)` novo, exportado: mesma regra de `conteudoParaIA` (áudio transcrito até 1000 caracteres; documento com nome + legenda; legenda de imagem/vídeo quando o `content` é placeholder), com teto de 5000 por mensagem.
- A consulta passou a pedir `transcription, caption, media_filename`.
- Sem mídia gravada, o turno volta ao `content` original - nada de texto inventado.
- A máscara de PII (`redactDocumentos`) continua aplicada **depois**, sobre o texto já enriquecido.

**Verificação** - `deno test _shared/__tests__/ai-period-messages.test.ts`: **9/9** (2 casos novos: prova que a consulta lê as três colunas e que o turno chega enriquecido; prova que sem mídia volta ao original). Suíte `supabase/functions/_shared`: **883 passaram, 0 falharam**. `deno check` do arquivo: limpo.

## Camadas afetadas

functions, integrações