/**
 * Consultas de voz que dependem da conversa ABERTA na tela.
 *
 * A edge `voice-copilot-action` tem 10 leituras. Seis o próprio `voice-agent`
 * resolve no servidor (`_shared/voice-consulta.ts`). Estas duas não: precisam do
 * `contactId` da conversa em foco, que só o front conhece — por isso são
 * resolvidas aqui, ANTES de a resposta aparecer e ser falada.
 *
 * As outras duas da edge (`assign_conversation`, `create_note`) escrevem e
 * continuam fora: ação destrutiva não sai de classificação de fala sem
 * confirmação explícita na tela.
 */

import { getConversaEmFoco } from '@/lib/conversaEmFoco';

/** Fontes de `voice-copilot-action` que exigem a conversa em foco. */
export const CONSULTAS_DE_CONVERSA = [
  'get_conversation_summary',
  'search_files_in_conversation',
] as const;

export type ConsultaDeConversa = (typeof CONSULTAS_DE_CONVERSA)[number];

export function ehConsultaDeConversa(valor: unknown): valor is ConsultaDeConversa {
  return typeof valor === 'string' && (CONSULTAS_DE_CONVERSA as readonly string[]).includes(valor);
}

// ─── Frase falada ────────────────────────────────────────────

function linhas(valor: unknown): Record<string, unknown>[] {
  return Array.isArray(valor)
    ? valor.filter((l): l is Record<string, unknown> => !!l && typeof l === 'object')
    : [];
}

function listar(itens: string[]): string {
  if (itens.length === 0) return '';
  if (itens.length === 1) return itens[0];
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

function contagem(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

/**
 * Traduz o resultado em UMA frase pt-BR para ser mostrada e falada.
 *
 * `null` = não há frase honesta a dizer; nesse caso quem chama mantém a
 * resposta do modelo em vez de afirmar algo que não leu.
 */
export function frasearConsultaDeConversa(
  fonte: ConsultaDeConversa,
  resultado: unknown,
): string | null {
  if (fonte === 'get_conversation_summary') {
    if (!resultado || typeof resultado !== 'object' || Array.isArray(resultado)) return null;
    const dados = resultado as Record<string, unknown>;
    const resumo = typeof dados.summary === 'string' ? dados.summary.trim() : '';
    // Sem resumo gravado a edge devolve o registro vazio: dizer que "não há
    // análise ainda" é a verdade; inventar um resumo seria mentir.
    if (resumo === '') return 'Esta conversa ainda não tem resumo gerado pela IA.';
    const sentimento = typeof dados.sentiment === 'string' && dados.sentiment.trim() !== ''
      ? ` Sentimento: ${dados.sentiment.trim()}.`
      : '';
    return `${resumo}${sentimento}`;
  }

  const arquivos = linhas(resultado);
  if (arquivos.length === 0) return 'Nenhum arquivo nesta conversa.';
  const nomes = arquivos
    .slice(0, 3)
    .map((arquivo) => arquivo.filename)
    .filter((nome): nome is string => typeof nome === 'string' && nome.trim() !== '')
    .map((nome) => nome.trim());
  const frase = contagem(arquivos.length, 'arquivo nesta conversa', 'arquivos nesta conversa');
  return nomes.length > 0 ? `${frase}: ${listar(nomes)}.` : `${frase}.`;
}

// ─── Resolução contra a edge ─────────────────────────────────

export interface ResolucaoOpcoes {
  supabaseUrl: string;
  /** Token do PRÓPRIO usuário: a authz de `voice-copilot-action` é a dele. */
  authToken: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  /** Conversa em foco; o padrão lê o módulo publicado pelo inbox. */
  conversa?: { contactId: string; nome: string | null } | null;
}

/**
 * Resolve a consulta e devolve a frase pronta, ou `null` quando não há o que
 * dizer com honestidade (sem conversa aberta, falha de rede, timeout, formato
 * inesperado). Nunca lança: a voz não pode quebrar por causa de uma leitura.
 */
export async function resolverConsultaDeConversa(
  fonte: ConsultaDeConversa,
  termo: string,
  opcoes: ResolucaoOpcoes,
): Promise<string | null> {
  const conversa = opcoes.conversa === undefined ? getConversaEmFoco() : opcoes.conversa;
  if (!conversa) {
    // Sem conversa aberta a pergunta não tem sujeito. Responder isso é melhor
    // que resumir uma conversa aleatória.
    return 'Abra a conversa primeiro: não há conversa selecionada na tela.';
  }

  const fetcher = opcoes.fetchImpl ?? fetch;
  const controle = new AbortController();
  const prazo = setTimeout(() => controle.abort(), opcoes.timeoutMs ?? 8000);

  try {
    const resposta = await fetcher(`${opcoes.supabaseUrl}/functions/v1/voice-copilot-action`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: opcoes.authToken,
        Authorization: `Bearer ${opcoes.authToken}`,
      },
      body: JSON.stringify({
        action: fonte,
        params: termo.trim() === ''
          ? { contactId: conversa.contactId }
          : { contactId: conversa.contactId, query: termo.trim() },
      }),
      signal: controle.signal,
    });

    if (!resposta.ok) return null;

    const corpo = (await resposta.json().catch(() => null)) as { result?: unknown } | null;
    if (!corpo || typeof corpo !== 'object' || !('result' in corpo)) return null;

    return frasearConsultaDeConversa(fonte, corpo.result);
  } catch {
    return null;
  } finally {
    clearTimeout(prazo);
  }
}
