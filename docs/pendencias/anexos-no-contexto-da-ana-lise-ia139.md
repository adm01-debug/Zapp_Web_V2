# IA-139 - Anexos no contexto da análise

- **Estado**: PARCIAL (13/12/2026) - itens 1 (recorte do período no servidor) e 2 (webhook grava
  `media_filename`/`caption`) **entregues** nesta rodada.
  - Feito (tela, 01/12/2026): quando a TELA manda as mensagens, a análise recebe transcrição de áudio, nome do documento e legenda de imagem/vídeo, mascarados por `mascararParaIA` (`src/components/inbox/ai-tools/conteudoParaIA.ts`, ligado em `AIConversationAssistant.tsx` e `ChatToolPanels.tsx`). Orçamento agregado de 110000 caracteres.
  - **Feito (servidor, 13/12/2026)**: `loadPeriodMessages` lia só `content`, então a análise do período (padrão "7 dias" com contato) perdia toda a mídia. Agora lê `transcription`, `caption` e `media_filename` e aplica o mesmo enriquecimento por `conteudoDoTurno` antes do truncamento e da máscara de PII.
  - **Feito (webhook, 13/12/2026)**: mensagem recebida de mídia passa a gravar `media_filename` e `caption`;
    documento sem nome de arquivo deixa de cair em `'[Documento]'` e usa a legenda.
  - Falta, em ordem:
    1. ~~Recorte por período no servidor (IA-062)~~ - **fechado em 13/12/2026** (ver "Entrega").
    2. ~~Webhook gravar `media_filename` e `caption` das mensagens recebidas~~ - **fechado em 13/12/2026** (ver "Entrega item 2").
    3. Transcrição automática voltar a funcionar (100% `failed`/`pending`) - item próprio de transcrição.
    4. Texto extraído de PDF/documento: não existe coluna em `messages` (exige coluna e pipeline novos - decisão do dono).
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

## Entrega (item 2, 13/12/2026)

**Causa raiz** - dupla, e a segunda era pior que "campo faltando":
- `parseMessageContent` (`supabase/functions/_shared/evolution-media.ts`) devolvia só `content/messageType/mediaUrl`.
  Em `documentMessage`, `content` é o **nome do arquivo** - a legenda do cliente nunca existiu em lugar nenhum.
- A RPC `ingest_inbound_message` grava `content/message_type/media_url` e **não tem parâmetro** para
  `media_filename`/`caption`, então o webhook não tinha onde gravar mesmo que parseasse.
- Bônus encontrado no caminho: `documentMessage` sem `fileName` caía em `'[Documento]'` e descartava a
  legenda; `documentWithCaptionMessage` (o irmão) já fazia `fileName || caption`. Era divergência entre os
  dois ramos do mesmo parser.

**Correção**
- `ParsedMessage` ganhou `caption?` e `mediaFilename?` (opcionais - o retorno dos textos não muda).
  Preenchidos em `imageMessage`, `videoMessage`, `documentMessage` e `documentWithCaptionMessage`.
- `documentMessage`: `content = fileName || caption || '[Documento]'`, mesma regra do
  `documentWithCaptionMessage`.
- `evolution-webhook-messages.ts`, caminho de mensagem **recebida**: depois do ingest (mensagem já gravada),
  um `update` de melhor esforço grava `media_filename` e `caption` por `message_id`, só quando algum dos dois
  existe. Falha ali é logada e não desfaz a mensagem - a RPC é a fonte da verdade do ingest.

**Por que update e não parâmetro na RPC** - ampliar `ingest_inbound_message` é DDL em produção: vira migration,
que é decisão do dono (regra 8). O efeito no produto é o mesmo e o custo é um round-trip apenas em mensagem de
mídia.

**Verificação** - `deno test _shared/__tests__/evolution-media.media-metadata.test.ts _shared/__tests__/evolution-media.interactive-reply.test.ts`:
**14/14**. Suíte `supabase/functions/_shared`: **888 passaram, 0 falharam, 2 ignorados**. `deno check` dos dois
arquivos alterados: limpo.

## Camadas afetadas

functions, integrações