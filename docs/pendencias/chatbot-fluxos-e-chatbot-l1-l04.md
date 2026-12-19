# L-04 — Chatbot / fluxos e Chatbot L1

- **Estado**: ✅ ENTREGUE (reverificado em 05/12/2026)
- **Em andamento**: PR #3781 + PR #3880 + PR #3952 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P1
- **Anexo**: 08 · **Seção**: 3.2 Automação, chatbot e atendimento automático

## Descrição e origem

Chatbot / fluxos e Chatbot L1.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.2 Automação, chatbot e atendimento automático).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: FORGOTTEN #2, CSF 36: triggers keyword/first_message/menu/webhook/schedule
- **Existe hoje** (evidência da auditoria): CRUD + editor (src/hooks/integrations/useChatbotFlows.ts:87,108); Edge chatbot-l1 lê fluxo ai_l1 (supabase/functions/chatbot-l1/index.ts:87-94) mas só é chamada pelo botão "testar conexão" (src/components/settings/ChatbotL1Config.tsx:234); evolution-webhook não aciona chatbot (grep 0)
- **Falta**: ligar o recebimento de mensagem ao motor de fluxos/L1 e gravar chatbot_executions
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, integrações, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Atendimento automático (triagem/FAQ fora do horário) não acontece

## Dependências

pode existir chamada via n8n — não verificável

## Critério de aceite

- FORGOTTEN #2, CSF 36: triggers keyword/first_message/menu/webhook/schedule
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Veredicto (05/12/2026)

A lacuna descrita pela auditoria **não existe mais**. O que ela reportou como ausente foi
entregue depois da data do anúncio:

| Exigência da auditoria | Evidência no código |
|---|---|
| webhook aciona o chatbot L1 | `supabase/functions/_shared/evolution-webhook-messages.ts:607` — *"O webhook é o Único chamador da edge `chatbot-l1`"*; funções `chatbotL1Endpoint` (:641) e `chatbotReplyClientMessageId` (:652) |
| respeita a flag da capacidade | `evolution-webhook-messages.ts:687-696` — lê `ai.capability.chatbot_l1` do `feature_flags`, **falha fechada e ausência = desligado** |
| só dispara sem atendente | `evolution-webhook-messages.ts:869` — aciona quando não há atendente e o fluxo `ai_l1` está ativo |
| resposta sai pelo pipeline oficial | `evolution-webhook-messages.ts:906-913` — entrega pelo mesmo caminho da mensagem de ausência, com `client_message_id` determinístico |
| teste de contrato | `supabase/functions/_shared/__tests__/evolution-webhook-messages.chatbot-l1.test.ts` (309 linhas: HMAC assinado, 1 POST por mensagem, flag desligada não chama) |

Não sobrou camada a ligar: o cadastro/editor já existia, o webhook chama, a edge responde e o
envio passa pelo pipeline oficial. **Paridade confirmada com o banco**: a tabela
`chatbot_executions` tem as 8 colunas no OpenAPI de produção.

Nenhuma alteração de código foi necessária neste item.

## L-04 - motor de fluxos do Chatbot (14/12/2026)

O buraco descrito acima ("evolution-webhook nao aciona chatbot", "falta ligar o recebimento de
mensagem ao motor de fluxos") foi fechado com o motor de fluxos L-04, que estava pronto no disco
e nunca tinha chegado a `main`:

- `supabase/functions/_shared/chatbot-engine.ts` + `chatbot-engine-runtime.ts` executam o grafo
  salvo em `chatbot_flows.nodes/edges`; `evolution-webhook-messages.ts` chama o motor antes do
  `chatbot-l1`, e quando o fluxo responde o L1 nao fala (dois bots na mesma conversa).
- `chatbot_executions` passa a ter escritor: conexao, prazo de retomada, passos e avisos.
- `execution_count`/`last_executed_at` sao incrementados por `bump_chatbot_flow_execution`.
- Cron `chatbot-engine-resume` (minuto a minuto) retoma execucao parada num no Aguardar pela edge
  `chatbot-engine`; ela tambem aceita POST `{flowId, contactId, message?}` para gatilho `webhook`
  vindo de outro sistema.

**Coberto**: palavra-chave, primeira mensagem, menu e webhook.
**Continua sem executor**: gatilho **Agendado** - precisa de lista de destinatarios por disparo, e
o cadastro do fluxo nao tem esse campo. O aviso da tela (`ChatbotHonestNotice`) diz exatamente isso.
