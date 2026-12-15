# IA-139 - Anexos no contexto da análise

- **Estado**: PARCIAL (13/12/2026) - itens 1 (recorte do período no servidor) e 2 (webhook grava
  `media_filename`/`caption`) **entregues** nesta rodada.
  - Feito (tela, 01/12/2026): quando a TELA manda as mensagens, a análise recebe transcrição de áudio, nome do documento e legenda de imagem/vídeo, mascarados por `mascararParaIA` (`src/components/inbox/ai-tools/conteudoParaIA.ts`, ligado em `AIConversationAssistant.tsx` e `ChatToolPanels.tsx`). Orçamento agregado de 110000 caracteres.
  - **Feito (servidor, 13/12/2026)**: `loadPeriodMessages` lia só `content`, então a análise do período (padrão "7 dias" com contato) perdia toda a mídia. Agora lê `transcription`, `caption` e `media_filename` e aplica o mesmo enriquecimento por `conteudoDoTurno` antes do truncamento e da máscara de PII.
  - **Feito (webhook, 13/12/2026)**: mensagem recebida de mídia passa a gravar `media_filename` e `caption`;
    documento sem nome de arquivo deixa de cair em `'[Documento]'` e usa a legenda.
  - Falta, em ordem:
<<<<<<< HEAD
    1. Recorte por período no servidor (IA-062, padrão "7 dias" com contato): `loadPeriodMessages` em `supabase/functions/_shared/ai-conversation-pipeline.ts` lê só `content`; precisa ler `transcription`/`caption`/`media_filename` e aplicar o mesmo enriquecimento + máscara.
    2. Webhook gravar `media_filename` e `caption` das mensagens recebidas (`supabase/functions/_shared/evolution-webhook-messages.ts`).
    3. Transcrição automática voltar a funcionar (100% `failed`/`pending`) — item próprio de transcrição.
    4. Texto extraído de PDF/documento: não existe coluna em `messages` (exige coluna e pipeline novos — decisão do dono).
- **Em andamento**: PR #3950 (trata deste item; conferir o estado antes de refazer)
=======
    1. ~~Recorte por período no servidor (IA-062)~~ - **fechado em 13/12/2026** (ver "Entrega").
    2. ~~Webhook gravar `media_filename` e `caption` das mensagens recebidas~~ - **fechado em 13/12/2026** (ver "Entrega item 2").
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

<!-- Linhas da main preservadas na consolidacao (resgate 2026-12-19): -->
# IA-139 — Anexos no contexto da análise
- **Estado**: PARCIAL (01/12/2026) — PR #3501. O código de enriquecimento existe, mas hoje quase não muda o que a IA recebe.
  - Feito: quando a TELA manda as mensagens (filtro "qualquer data" ou sem contato), a análise de conversa (Visão) recebe a transcrição do áudio ("Áudio transcrito: …", até 1000 caracteres), o nome/legenda do documento e a legenda de imagem/vídeo, mascarados por `mascararParaIA` (`src/components/inbox/ai-tools/conteudoParaIA.ts`, ligado em `AIConversationAssistant.tsx` e `ChatToolPanels.tsx`). Orçamento agregado de 110000 caracteres: acima disso as mensagens enriquecidas voltam ao texto original, das mais antigas para as mais novas, para nenhuma conversa que hoje analisa receber 422.
  - Por que não muda nada hoje (consulta somente leitura em `messages`, 01/12/2026): áudio com `transcription` = 0/4400 (4078 `failed`, 322 `pending`); documento com `media_filename` = 0/867; `caption` = 3 imagens no banco todo. Nenhuma edge de entrada (webhook Evolution) grava `media_filename` nem `caption` — só `message-delivery` os lê, no envio.
    1. Recorte por período no servidor (IA-062, padrão "7 dias" com contato): `loadPeriodMessages` em `supabase/functions/_shared/ai-conversation-pipeline.ts` lê só `content`; precisa ler `transcription`/`caption`/`media_filename` e aplicar o mesmo enriquecimento + máscara.
    2. Webhook gravar `media_filename` e `caption` das mensagens recebidas (`supabase/functions/_shared/evolution-webhook-messages.ts`).
    3. Transcrição automática voltar a funcionar (100% `failed`/`pending`) — item próprio de transcrição.
    4. Texto extraído de PDF/documento: não existe coluna em `messages` (exige coluna e pipeline novos — decisão do dono).
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes
> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).
## Estado real conferido
- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Incluir transcrições/extrações
- **Existe hoje** (evidência da auditoria): MessageSchema preserva type/mediaUrl
- **Falta**: Conteúdo extraído no contexto (reverificado 10/12/2026 — gap real confirmado em produção (SELECT ao vivo: 5365 áudios, 0 com transcrição; 1048 documentos, 0 com media_filename; 3 com caption — praticamente idêntico a 01/12/2026). PR #3613 (fechada sem merge, nunca revisada) já tentou a parte do webhook/transcrição. Decisão do dono: (a) extração de PDF exige coluna/pipeline novos (item 4 do próprio doc) e (b) sequenciar entre corrigir a transcrição automática (100% failed/pending) e o webhook de entrada da Evolution (caminho crítico de toda mensagem recebida) — nenhum dos dois isolado muda algo observável hoje.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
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
