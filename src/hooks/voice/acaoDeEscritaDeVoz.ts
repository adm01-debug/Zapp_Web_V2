/**
 * Ações de voz que ESCREVEM — só executam depois de confirmação na tela.
 *
 * Por que não seguem o caminho das leituras: `assign_conversation` reatribui o
 * contato para outro agente e `create_note` grava nota no contato. Um erro de
 * reconhecimento de fala ("transfere pra Ana" virando outro nome) mexeria no
 * atendimento de alguém sem ninguém ter mandado. Por isso o assistente **não
 * executa**: ele monta a intenção, pergunta, e só grava no "confirmar".
 *
 * As outras 8 ações de `voice-copilot-action` são leitura e saem direto —
 * 6 resolvidas no servidor (`_shared/voice-consulta.ts`) e 2 no front
 * (`consultaDeConversa.ts`).
 */

import { getConversaEmFoco } from '@/lib/conversaEmFoco';

export const ACOES_DE_ESCRITA = ['assign_conversation', 'create_note'] as const;

export type AcaoDeEscrita = (typeof ACOES_DE_ESCRITA)[number];

export function ehAcaoDeEscrita(valor: unknown): valor is AcaoDeEscrita {
  return typeof valor === 'string' && (ACOES_DE_ESCRITA as readonly string[]).includes(valor);
}

export interface EscritaPendente {
  fonte: AcaoDeEscrita;
  contactId: string;
  /** Nome da conversa, quando conhecido — só para a pergunta ficar legível. */
  nomeDaConversa: string | null;
  /** Agente de destino (`assign_conversation`) ou texto da nota (`create_note`). */
  alvo: string;
}

/** Teto do texto da nota: o mesmo de uma nota digitada na tela de contato. */
const MAX_NOTA = 2000;
/** Nome de agente é nome, não frase: corta ditado longo antes de buscar. */
const MAX_NOME_AGENTE = 120;

/**
 * Monta a intenção a confirmar, ou devolve a razão pela qual não dá para
 * seguir. Nunca grava nada.
 */
export function montarEscritaPendente(
  fonte: AcaoDeEscrita,
  alvo: string,
  conversa?: { contactId: string; nome: string | null } | null,
): { ok: true; pendente: EscritaPendente } | { ok: false; motivo: string } {
  const emFoco = conversa === undefined ? getConversaEmFoco() : conversa;
  if (!emFoco) {
    return { ok: false, motivo: 'Abra a conversa primeiro: não há conversa selecionada na tela.' };
  }

  const limpo = alvo.trim();
  if (limpo === '') {
    return {
      ok: false,
      motivo: fonte === 'assign_conversation'
        ? 'Não entendi para qual agente transferir. Repita dizendo o nome.'
        : 'Não entendi o texto da nota. Repita ditando o conteúdo.',
    };
  }

  const teto = fonte === 'create_note' ? MAX_NOTA : MAX_NOME_AGENTE;
  return {
    ok: true,
    pendente: {
      fonte,
      contactId: emFoco.contactId,
      nomeDaConversa: emFoco.nome,
      alvo: limpo.slice(0, teto),
    },
  };
}

/** A pergunta que vai para a tela e para a voz. Diz o que vai acontecer. */
export function descreverEscrita(pendente: EscritaPendente): string {
  const conversa = pendente.nomeDaConversa ? ` de ${pendente.nomeDaConversa}` : '';
  if (pendente.fonte === 'assign_conversation') {
    return `Transferir a conversa${conversa} para ${pendente.alvo}?`;
  }
  return `Gravar esta nota na conversa${conversa}: "${pendente.alvo}"?`;
}

export interface ExecucaoOpcoes {
  supabaseUrl: string;
  /** Token do PRÓPRIO usuário: a authz de `voice-copilot-action` é a dele. */
  authToken: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface ExecucaoDesfecho {
  ok: boolean;
  /** Mensagem pt-BR para a tela — vem da edge quando ela a fornece. */
  mensagem: string;
}

/**
 * Executa a escrita JÁ CONFIRMADA. Nunca lança: falha vira desfecho com
 * mensagem, para a tela dizer que não gravou em vez de fingir sucesso.
 */
export async function executarEscrita(
  pendente: EscritaPendente,
  opcoes: ExecucaoOpcoes,
): Promise<ExecucaoDesfecho> {
  const fetcher = opcoes.fetchImpl ?? fetch;
  const controle = new AbortController();
  const prazo = setTimeout(() => controle.abort(), opcoes.timeoutMs ?? 10000);

  const params = pendente.fonte === 'assign_conversation'
    ? { contactId: pendente.contactId, agentName: pendente.alvo }
    : { contactId: pendente.contactId, content: pendente.alvo };

  try {
    const resposta = await fetcher(`${opcoes.supabaseUrl}/functions/v1/voice-copilot-action`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: opcoes.authToken,
        Authorization: `Bearer ${opcoes.authToken}`,
      },
      body: JSON.stringify({ action: pendente.fonte, params }),
      signal: controle.signal,
    });

    if (!resposta.ok) {
      return { ok: false, mensagem: 'Não consegui gravar: o servidor recusou a operação.' };
    }

    const corpo = (await resposta.json().catch(() => null)) as { result?: unknown } | null;
    const resultado = corpo && typeof corpo === 'object' ? corpo.result : null;
    if (!resultado || typeof resultado !== 'object') {
      // Envelope estranho: NÃO conta como sucesso. Dizer "gravado" sem prova
      // é pior que dizer que falhou.
      return { ok: false, mensagem: 'Não consegui confirmar se gravou. Verifique na conversa.' };
    }

    const { success, message } = resultado as { success?: unknown; message?: unknown };
    const texto = typeof message === 'string' && message.trim() !== '' ? message.trim() : null;
    if (success === true) {
      return { ok: true, mensagem: texto ?? 'Pronto.' };
    }
    return { ok: false, mensagem: texto ?? 'Não consegui gravar.' };
  } catch (erro) {
    const abortado = erro instanceof Error && erro.name === 'AbortError';
    return {
      ok: false,
      mensagem: abortado ? 'Demorou demais e eu cancelei. Nada foi gravado.' : 'Falha de rede. Nada foi gravado.',
    };
  } finally {
    clearTimeout(prazo);
  }
}
