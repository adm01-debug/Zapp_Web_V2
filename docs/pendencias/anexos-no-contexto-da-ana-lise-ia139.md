# IA-139 - Anexos no contexto da análise

- **Estado**: PARCIAL (13/12/2026) - item 1 (recorte do período no servidor) **entregue** nesta rodada.
  - Feito (tela, 01/12/2026): quando a TELA manda as mensagens, a análise recebe transcrição de áudio, nome do documento e legenda de imagem/vídeo, mascarados por `mascararParaIA` (`src/components/inbox/ai-tools/conteudoParaIA.ts`, ligado em `AIConversationAssistant.tsx` e `ChatToolPanels.tsx`). Orçamento agregado de 110000 caracteres.
  - **Feito (servidor, 13/12/2026)**: `loadPeriodMessages` lia só `content`, então a análise do período (padrão "7 dias" com contato) perdia toda a mídia. Agora lê `transcription`, `caption` e `media_filename` e aplica o mesmo enriquecimento por `conteudoDoTurno` antes do truncamento e da máscara de PII.
  - Falta, em ordem:
<<<<<<< HEAD
    1. Recorte por período no servidor (IA-062, padrão "7 dias" com contato): `loadPeriodMessages` em `supabase/functions/_shared/ai-conversation-pipeline.ts` lê só `content`; precisa ler `transcription`/`caption`/`media_filename` e aplicar o mesmo enriquecimento + máscara.
    2. Webhook gravar `media_filename` e `caption` das mensagens recebidas (`supabase/functions/_shared/evolution-webhook-messages.ts`).
    3. Transcrição automática voltar a funcionar (100% `failed`/`pending`) — item próprio de transcrição.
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