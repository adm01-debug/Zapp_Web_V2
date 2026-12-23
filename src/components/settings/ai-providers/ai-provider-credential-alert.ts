/**
 * Regras puras do alerta de credencial RECUSADA por provedor de IA.
 *
 * Ficam fora do componente por duas razões medidas pelo ratchet de lint:
 * exportar funções de um arquivo que também exporta componente quebra o
 * Fast Refresh (`react-refresh/only-export-components`), e o componente não
 * deve conhecer o client do Supabase (`no-restricted-imports`).
 */

export const DIAS_DA_JANELA = 30;

export interface LinhaDeUso {
  function_name: string | null;
  error_message: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface CredencialRecusada {
  chave: string;
  rotulo: string;
  chamadas: number;
  funcoes: string[];
  statusHttp: number[];
  primeiroEm: string;
  ultimoEm: string;
}

/** `http_status` gravado pelo ledger como número ou string; ausente quando o
 *  provedor recusou antes de responder HTTP. */
function statusHttpDa(linha: LinhaDeUso): number | null {
  const bruto = linha.metadata?.['http_status'];
  const numero = typeof bruto === 'number' ? bruto : Number(bruto);
  return Number.isFinite(numero) && numero > 0 ? numero : null;
}

/**
 * Credencial recusada = 401/403, no `http_status` do ledger OU no
 * `error_message` (as funções antigas gravam só o texto, ex.: "HTTP 401").
 * Qualquer outro erro (timeout, 429, 500) é falha operacional e NÃO entra aqui:
 * misturar os dois faria o alerta pedir troca de chave para um problema de rede.
 */
export function ehCredencialRecusada(linha: LinhaDeUso): boolean {
  const status = statusHttpDa(linha);
  if (status === 401 || status === 403) return true;
  return /(^|\D)40[13](\D|$)/.test(linha.error_message ?? '');
}

/**
 * Agrupa por PROVEDOR (não por função): a chave é do provedor, e uma chave
 * recusada derruba todas as funções que a usam de uma vez. Sem `provider` no
 * metadata, o grupo é a própria função — melhor um rótulo impreciso do que
 * esconder a linha.
 */
export function agruparCredenciaisRecusadas(linhas: LinhaDeUso[]): CredencialRecusada[] {
  const grupos = new Map<string, CredencialRecusada>();
  for (const linha of linhas) {
    if (!ehCredencialRecusada(linha)) continue;
    const provedor = typeof linha.metadata?.['provider'] === 'string'
      ? (linha.metadata['provider'] as string)
      : null;
    const chave = provedor ?? linha.function_name ?? 'desconhecido';
    const grupo = grupos.get(chave) ?? {
      chave,
      rotulo: provedor ?? `função ${linha.function_name ?? 'desconhecida'}`,
      chamadas: 0,
      funcoes: [],
      statusHttp: [],
      primeiroEm: linha.created_at,
      ultimoEm: linha.created_at,
    };
    grupo.chamadas += 1;
    if (linha.function_name && !grupo.funcoes.includes(linha.function_name)) {
      grupo.funcoes.push(linha.function_name);
    }
    const status = statusHttpDa(linha);
    if (status !== null && !grupo.statusHttp.includes(status)) grupo.statusHttp.push(status);
    if (linha.created_at < grupo.primeiroEm) grupo.primeiroEm = linha.created_at;
    if (linha.created_at > grupo.ultimoEm) grupo.ultimoEm = linha.created_at;
    grupos.set(chave, grupo);
  }
  return [...grupos.values()].sort((a, b) => b.chamadas - a.chamadas);
}