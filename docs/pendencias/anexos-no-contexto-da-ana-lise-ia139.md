# IA-139 — Anexos no contexto da análise

- **Estado**: PARCIAL (01/12/2026) — PR #3501. O código de enriquecimento existe, mas hoje quase não muda o que a IA recebe.
  - Feito: quando a TELA manda as mensagens (filtro "qualquer data" ou sem contato), a análise de conversa (Visão) recebe a transcrição do áudio ("Áudio transcrito: …", até 1000 caracteres), o nome/legenda do documento e a legenda de imagem/vídeo, mascarados por `mascararParaIA` (`src/components/inbox/ai-tools/conteudoParaIA.ts`, ligado em `AIConversationAssistant.tsx` e `ChatToolPanels.tsx`). Orçamento agregado de 110000 caracteres: acima disso as mensagens enriquecidas voltam ao texto original, das mais antigas para as mais novas, para nenhuma conversa que hoje analisa receber 422.
  - Por que não muda nada hoje (consulta somente leitura em `messages`, 01/12/2026): áudio com `transcription` = 0/4400 (4078 `failed`, 322 `pending`); documento com `media_filename` = 0/867; `caption` = 3 imagens no banco todo. Nenhuma edge de entrada (webhook Evolution) grava `media_filename` nem `caption` — só `message-delivery` os lê, no envio.
  - Falta, em ordem:
    1. Recorte por período no servidor (IA-062, padrão "7 dias" com contato): `loadPeriodMessages` em `supabase/functions/_shared/ai-conversation-pipeline.ts` lê só `content`; precisa ler `transcription`/`caption`/`media_filename` e aplicar o mesmo enriquecimento + máscara.
    2. Webhook gravar `media_filename` e `caption` das mensagens recebidas (`supabase/functions/_shared/evolution-webhook-messages.ts`).
    3. Transcrição automática voltar a funcionar (100% `failed`/`pending`) — item próprio de transcrição.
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