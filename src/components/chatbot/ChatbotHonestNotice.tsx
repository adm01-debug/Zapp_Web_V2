import { Info } from 'lucide-react';

/**
 * Aviso de honestidade dos fluxos visuais do chatbot.
 *
 * O motor existe desde L-04 (`supabase/functions/_shared/chatbot-engine.ts`): o
 * webhook executa o grafo `chatbot_flows.nodes/edges` quando chega mensagem, grava
 * `chatbot_executions`, incrementa `execution_count` e o cron `chatbot-engine-resume`
 * retoma um nó Aguardar vencido. Gatilhos cobertos: palavra-chave, primeira
 * mensagem, menu e webhook (este pela edge `chatbot-engine`).
 *
 * O que continua sem executor é só o AGENDADO: um fluxo `schedule` precisa de uma
 * lista de destinatários por disparo, e o cadastro do fluxo não tem esse campo —
 * agendar sem público não tem para quem enviar. A faixa continua na tela para
 * essa lacuna não virar promessa silenciosa.
 */
export function ChatbotHonestNotice() {
  return (
    <div
      role="note"
      aria-label="Como os fluxos são executados"
      className="rounded-lg border border-info/30 bg-info/10 p-4 flex items-start gap-3"
    >
      <Info className="w-5 h-5 text-info shrink-0 mt-0.5" aria-hidden="true" />
      <div className="text-sm space-y-1">
        <p className="font-medium text-foreground">Fluxos ativos respondem por palavra-chave, primeira mensagem, menu e webhook</p>
        <p className="text-muted-foreground">
          Ao salvar e ativar, o motor executa os nós na ordem das conexões: mensagens numeradas de
          pergunta aceitam o número ou o texto da opção, o nó Aguardar retoma sozinho no prazo, e a
          transferência devolve a conversa para a fila. Cada execução aparece em Execuções e soma no
          contador do fluxo. O gatilho <span className="font-medium text-foreground">Agendado</span> ainda
          não dispara: ele precisa de uma lista de destinatários por execução, que o cadastro do fluxo
          não tem — use palavra-chave ou webhook enquanto isso.
        </p>
      </div>
    </div>
  );
}
