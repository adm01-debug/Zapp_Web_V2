/**
 * Quando cada tabela foi gravada por esta aba, visto na saída dos pedidos à Supabase.
 *
 * Serve às leituras compartilhadas (`fichaDaConversa`): valor guardado antes de uma gravação
 * nunca responde uma leitura feita depois dela. Fica no transporte porque é o único lugar por
 * onde TODA gravação passa — depender de cada tela avisar deixaria uma de fora.
 */
const porTabela = new Map<string, number>();
let porRpc = 0;

/** RPCs que só leem. Nome fora da lista conta como gravação em qualquer tabela. */
const RPC_SO_LEITURA = new Set([
  'app_bootstrap', 'conversation_owner', 'current_profile_id', 'delivery_stats', 'evaluate_feature_flags',
  'get_conversation_tab_counts', 'get_inbox_contact_summaries', 'get_team_inbox', 'get_team_profiles',
  'inbox_unread_total', 'inbox_wait_summary', 'is_admin_or_supervisor', 'list_message_attempts',
  'log_audit_event', 'my_network_status', 'rpc_queue_goal_metrics', 'talk_me_list_queues',
  'talkx_contact_attributes_batch', 'user_has_permission',
]);

/** Edge functions chamadas ao abrir a tela que não mudam as tabelas da conversa. As demais contam como gravação. */
const FUNCAO_SO_LEITURA = new Set([
  'automation-suggest-reply', 'crm-integration', 'detect-new-device', 'evolution-api/find-status-messages',
  'evolution-api/maintenance-status', 'external-db-proxy', 'get-mapbox-token', 'get-sip-password',
]);

/** Marca a gravação na saída e na volta: o banco muda em algum ponto entre as duas. */
function anotar(url: string, metodo: string): void {
  if (metodo === 'GET' || metodo === 'HEAD') return;
  const funcao = /\/functions\/v1\/([^?#]+)/.exec(url)?.[1];
  if (funcao && !FUNCAO_SO_LEITURA.has(funcao)) porRpc = Date.now();
  const alvo = /\/rest\/v1\/(rpc\/)?([a-z0-9_]+)/i.exec(url);
  if (!alvo) return;
  if (!alvo[1]) porTabela.set(alvo[2], Date.now());
  else if (!RPC_SO_LEITURA.has(alvo[2])) porRpc = Date.now();
}

/** `fetch` do cliente Supabase: igual ao do navegador, só anota as gravações. */
export const fetchQueAnotaGravacoes: typeof fetch = async (entrada, opcoes) => {
  const url = typeof entrada === 'string' ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
  const metodo = (opcoes?.method ?? (entrada instanceof Request ? entrada.method : 'GET')).toUpperCase();
  anotar(url, metodo);
  try {
    return await fetch(entrada, opcoes);
  } finally {
    anotar(url, metodo);
  }
};

/** Alguma destas tabelas (ou uma RPC que grava) mudou nesta aba desde `instante`? */
export function gravouDesde(instante: number, tabelas: readonly string[]): boolean {
  return porRpc >= instante || tabelas.some((tabela) => (porTabela.get(tabela) ?? 0) >= instante);
}
