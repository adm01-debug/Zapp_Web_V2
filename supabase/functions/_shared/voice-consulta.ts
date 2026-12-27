/**
 * Consulta de dado REAL para o assistente de voz.
 *
 * Por que existe: `voice-copilot-action` implementa 10 leituras do sistema
 * (fila, agentes, métricas, contatos, tarefas, produtos, resumo, arquivos) com
 * autorização própria e testes — e nunca teve chamador nenhum. Enquanto isso o
 * `voice-agent` classificava pergunta de dado como `action: 'answer'` e o
 * modelo respondia o número DE CABEÇA, sem tocar o banco: o operador ouvia
 * "temos 3 filas ativas" sem que ninguém tivesse contado.
 *
 * Este módulo liga os dois: o modelo diz QUAL fonte responde a pergunta
 * (`data.consult`) e o `voice-agent` troca a frase inventada pela frase medida.
 *
 * Só entram aqui as fontes que o `voice-agent` consegue consultar sozinho —
 * leitura pura e sem contexto de conversa. `get_conversation_summary`,
 * `search_files_in_conversation`, `assign_conversation` e `create_note`
 * dependem da conversa aberta na tela (ou escrevem), então continuam fora:
 * quem precisa chamá-las é o front, com o `contactId` em mãos.
 */

/** Fontes de leitura que o `voice-agent` consegue consultar sem contexto de tela. */
export const CONSULTA_FONTES = [
  'get_queue_status',
  'list_agents',
  'get_dashboard_metrics',
  'search_contacts',
  'search_tasks',
  'search_catalog_products',
] as const;

export type ConsultaFonte = (typeof CONSULTA_FONTES)[number];

export function ehConsultaFonte(valor: unknown): valor is ConsultaFonte {
  return typeof valor === 'string' && (CONSULTA_FONTES as readonly string[]).includes(valor);
}

/** Fontes que não respondem nada sem termo de busca — sem ele, nem chama. */
const FONTES_COM_TERMO = new Set<ConsultaFonte>([
  'search_contacts',
  'search_tasks',
  'search_catalog_products',
]);

export function consultaExigeTermo(fonte: ConsultaFonte): boolean {
  return FONTES_COM_TERMO.has(fonte);
}

// ─── Frase falada a partir do dado medido ────────────────────

function linhas(resultado: unknown): Record<string, unknown>[] {
  return Array.isArray(resultado)
    ? resultado.filter((l): l is Record<string, unknown> => !!l && typeof l === 'object')
    : [];
}

function nomes(itens: Record<string, unknown>[], campo: string, teto = 3): string[] {
  return itens
    .slice(0, teto)
    .map((item) => item[campo])
    .filter((nome): nome is string => typeof nome === 'string' && nome.trim() !== '')
    .map((nome) => nome.trim());
}

/** "a", "a e b", "a, b e c" — como se fala, não como se imprime lista. */
function listar(itens: string[]): string {
  if (itens.length === 0) return '';
  if (itens.length === 1) return itens[0];
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

function contagem(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

/** Acrescenta ", começando por X" só quando há nome para dizer. */
function comExemplos(frase: string, exemplos: string[]): string {
  return exemplos.length > 0 ? `${frase}: ${listar(exemplos)}.` : `${frase}.`;
}

function inteiro(valor: unknown): number {
  return typeof valor === 'number' && Number.isFinite(valor) ? Math.trunc(valor) : 0;
}

/**
 * Traduz o resultado da fonte em UMA frase pt-BR para ser falada.
 *
 * Devolve `null` quando não há frase honesta a dizer (fonte degradada, formato
 * inesperado): nesse caso o `voice-agent` mantém a resposta do modelo, em vez
 * de afirmar um número que não mediu.
 */
export function frasearConsulta(fonte: ConsultaFonte, resultado: unknown): string | null {
  switch (fonte) {
    case 'get_queue_status': {
      // `is_active` nulo conta como ativa (mesma leitura do painel de filas).
      const ativas = linhas(resultado).filter((fila) => fila.is_active !== false);
      if (ativas.length === 0) return 'Nenhuma fila de atendimento ativa no momento.';
      return comExemplos(contagem(ativas.length, 'fila ativa', 'filas ativas'), nomes(ativas, 'name'));
    }

    case 'list_agents': {
      const agentes = linhas(resultado);
      if (agentes.length === 0) return 'Nenhum agente ativo no momento.';
      return comExemplos(
        contagem(agentes.length, 'agente disponível', 'agentes disponíveis'),
        nomes(agentes, 'name'),
      );
    }

    case 'get_dashboard_metrics': {
      if (!resultado || typeof resultado !== 'object' || Array.isArray(resultado)) return null;
      const metricas = resultado as Record<string, unknown>;
      const contatos = inteiro(metricas.totalContacts);
      const abertas = inteiro(metricas.openConversations);
      const alertas = inteiro(metricas.negativeAlerts);
      return `${contagem(contatos, 'contato', 'contatos')}, ${contagem(abertas, 'conversa aberta', 'conversas abertas')} e ${contagem(alertas, 'alerta de sentimento negativo', 'alertas de sentimento negativo')}.`;
    }

    case 'search_contacts': {
      const contatos = linhas(resultado);
      if (contatos.length === 0) return 'Nenhum contato encontrado com esse termo.';
      return comExemplos(
        contagem(contatos.length, 'contato encontrado', 'contatos encontrados'),
        nomes(contatos, 'name'),
      );
    }

    case 'search_tasks': {
      const tarefas = linhas(resultado);
      if (tarefas.length === 0) return 'Nenhuma tarefa encontrada com esse termo.';
      return comExemplos(
        contagem(tarefas.length, 'tarefa encontrada', 'tarefas encontradas'),
        nomes(tarefas, 'title'),
      );
    }

    case 'search_catalog_products': {
      if (!resultado || typeof resultado !== 'object' || Array.isArray(resultado)) return null;
      const catalogo = resultado as { products?: unknown; total?: unknown; failed?: unknown };
      // Catálogo fora do ar: não afirma "nenhum produto" — isso seria mentir
      // sobre o estoque. Devolve null e o modelo mantém a própria resposta.
      if (catalogo.failed === true) return null;
      const produtos = linhas(catalogo.products);
      const total = typeof catalogo.total === 'number' ? Math.trunc(catalogo.total) : produtos.length;
      if (total === 0) return 'Nenhum produto encontrado com esse termo.';
      return comExemplos(
        contagem(total, 'produto encontrado', 'produtos encontrados'),
        nomes(produtos, 'name'),
      );
    }
  }
}

// ─── Chamada ao motor de leitura ─────────────────────────────

export interface ConsultaOpcoes {
  supabaseUrl: string;
  /** `SUPABASE_ANON_KEY`: o header `apikey` do gateway de functions. */
  apikey: string;
  /** JWT do PRÓPRIO chamador — a authz de `voice-copilot-action` é a dele. */
  authHeader: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export type ConsultaDesfecho =
  | { ok: true; resultado: unknown }
  | { ok: false; motivo: string };

/**
 * Chama `voice-copilot-action` repassando o JWT do chamador.
 *
 * Nunca lança: a voz não pode quebrar porque uma leitura falhou. Qualquer
 * desfecho ruim volta como `{ ok: false, motivo }` e vira log, não exceção.
 */
export async function consultarCopiloto(
  fonte: ConsultaFonte,
  params: Record<string, unknown>,
  opcoes: ConsultaOpcoes,
): Promise<ConsultaDesfecho> {
  const fetcher = opcoes.fetchImpl ?? fetch;
  const controle = new AbortController();
  const prazo = setTimeout(() => controle.abort(), opcoes.timeoutMs ?? 6000);

  try {
    const resposta = await fetcher(`${opcoes.supabaseUrl}/functions/v1/voice-copilot-action`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: opcoes.authHeader,
        apikey: opcoes.apikey,
      },
      body: JSON.stringify({ action: fonte, params }),
      signal: controle.signal,
    });

    if (!resposta.ok) return { ok: false, motivo: `http_${resposta.status}` };

    const corpo = (await resposta.json().catch(() => null)) as { result?: unknown } | null;
    if (!corpo || typeof corpo !== 'object' || !('result' in corpo)) {
      return { ok: false, motivo: 'envelope_invalido' };
    }
    return { ok: true, resultado: corpo.result };
  } catch (erro) {
    const abortado = erro instanceof Error && erro.name === 'AbortError';
    return { ok: false, motivo: abortado ? 'timeout' : 'rede' };
  } finally {
    clearTimeout(prazo);
  }
}
