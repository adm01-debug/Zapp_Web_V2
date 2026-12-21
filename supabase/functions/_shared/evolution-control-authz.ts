/**
 * Matriz de autorização das ações de controle da Evolution (R2-API-001, P1).
 *
 * Defeito que este módulo fecha: `evolution-api` tinha um gate global que só
 * validava `getUser` — qualquer usuário autenticado (inclusive `agent` sem
 * nenhum papel de gestão) executava ações de CONTROLE (set-webhook, disconnect,
 * restart-instance, update-privacy, alterações de perfil/grupos, integrações)
 * e envios diretos, sem checar papel nem escopo de conexão.
 *
 * Regra agora (DENY BY DEFAULT):
 *   - `control` → exige papel admin/supervisor (`is_admin_or_supervisor`). No
 *     modelo single-tenant (IA-004 §5) esse papel é, por definição, o escopo
 *     de conexão global (§6.5: ver/editar conexão é admin/supervisor), então a
 *     exigência simultânea "papel + escopo da conexão" é satisfeita por um só
 *     predicado.
 *   - `send`    → exige admin/supervisor OU visibilidade do contato alvo
 *     (`is_contact_visible_to_user`), resolvida pelo chamador. Cobre também as
 *     ações de conversa que não entregam conteúdo mas mutam o estado remoto de
 *     um chat (mark-read/unread, archive-chat, send-reaction): o escopo é o
 *     contato da conversa, resolvido por `number` ou pelo JID do alvo.
 *   - `read`    → qualquer usuário autenticado, mas SÓ o que não expõe dado
 *     fora da visibilidade do agente nem configuração/credencial do provedor:
 *     estado da instância (`status`/`instance-info`/`list-instances`, com o
 *     corpo limpo de token/apikey/hash — R2EXT-AGENDA), verificação de número,
 *     leitura de grupos. A leitura sensível de diagnóstico é tratada
 *     separadamente em `webhook-diagnostic`. Somente o que está em READ_ACTIONS.
 *   - Qualquer ação fora dos três conjuntos cai em `control` — ação nova no
 *     handler nasce fechada e só abre quando classificada explicitamente
 *     aqui (o teste de exaustividade em __tests__/evolution-control-authz.test.ts
 *     compara os três conjuntos com todos os `action ===` do handler).
 *
 * A matriz vive aqui, em função pura, para ser testada sem subir o handler e
 * para o gate de catálogo continuar vendo os literais de RPC no chamador.
 */

export type EvolutionActionKind = 'control' | 'send' | 'read' | 'message';

/**
 * Ações que mudam estado/configuração da conexão, da instância, da conta, das
 * integrações do provedor, disparam automação ou apagam/editam conteúdo de
 * mensagem (trilha de auditoria do chat). Toda escrita de configuração passa a
 * exigir admin/supervisor.
 */
export const CONTROL_ACTIONS: ReadonlySet<string> = new Set([
  // instância / conexão — 'connect' gera o QR e permite parear outro aparelho
  // (e no caminho de sessão órfã recria a instância na GO); 'disconnect' é o
  // logout da sessão no provedor.
  'bootstrap-instance-token',
  'create-instance',
  'create-connection',
  'connect',
  // pairing-code: gera o código de pareamento do aparelho na Evolution API
  // (sem QR) — mesma classe de connect, exige admin/supervisor.
  'pairing-code',
  // reparo da credencial da instância: busca o token atual na GO (chave
  // global, /instance/all) e grava no Vault — nunca devolve o token.
  'sync-instance-token',
  'delete-instance',
  'restart-instance',
  'disconnect',
  'set-webhook',
  // perfil da conta
  'update-profile-name',
  'update-profile-status',
  'update-profile-picture',
  'remove-profile-picture',
  'update-privacy',
  // presença da CONTA (online/offline para todos os contatos) — restaurada após o #2054
  'set-presence',
  // grupos (escrita)
  'create-group',
  'update-group-name',
  'update-group-description',
  'update-participants',
  'update-group-setting',
  'revoke-invite-code',
  'accept-invite',
  'leave-group',
  'update-group-picture',
  // mensagens temporárias do grupo — restaurada após o #2054
  'toggle-ephemeral',
  // etiquetas / bloqueio
  'handle-label',
  'update-block-status',
  // mensagens: editar/apagar saíram daqui para MESSAGE_AUTHOR_ACTIONS (decisão
  // do dono, 2026-11-13 — o autor edita/apaga a PRÓPRIA mensagem).
  // R2EXT-AGENDA: leituras de dado instance-wide (fora da visibilidade do
  // agente) e de configuração/credencial do provedor passam a exigir
  // admin/supervisor. (SL-075 removeu integrações e rotas legadas do handler.)
  'find-contacts', 'find-messages',
  // Status/Stories lidos de `status@broadcast`: instance-wide (de toda a base),
  // mesma regra de find-messages — admin/supervisor.
  'find-status-messages',
  // configuração da instância/conexão (restauradas após o #2054: têm tela)
  'get-settings', 'set-settings', 'get-webhook',
  // restauradas após o #2054 (decisão do dono): conversas do aparelho (instance-wide),
  // templates da Meta (configuração comercial) e catálogo/coleções de business
  'find-chats',
  'create-template', 'find-templates', 'delete-template',
  'get-catalog', 'get-collections',
  'get-media-base64',
  // perfil da conta/conexão (config) e de número arbitrário (fora da carteira)
  'fetch-profile', 'fetch-profile-picture', 'fetch-business-profile',
  // etiquetas
  'find-labels',
  // R2EXT-STATUS: publicar Status/Story (send-status) NÃO tem contato-alvo — o
  // status vai para toda a base da conexão. Enquanto estava em `send`, a
  // ausência de alvo fazia o gate negar não-admin por acidente, mas a ação
  // seguia com o corpo inteiro (campos livres como allContacts) e sem trilha.
  // Como control, exige admin/supervisor de forma explícita.
  'send-status',
]);

/**
 * Envios diretos com destinatário (número/JID) e mutações de estado de UMA
 * conversa (lida/não-lida, arquivo, reação). Exigem acesso ao contato/conexão —
 * a decisão de autorização/entrega canônica (`enqueue_outbound_message`) já
 * valida o contato no caminho normal do navegador; aqui a action deixa de ser
 * um bypass para disparar no provedor sem esse gate. O alvo é resolvido pelo
 * chamador a partir de `number`, `remoteJid`, `chat` ou `key.remoteJid`; sem
 * alvo resolvível a decisão é negar (fail-safe).
 */
export const SEND_ACTIONS: ReadonlySet<string> = new Set([
  'send-text',
  'send-media',
  'send-audio',
  'send-sticker',
  'send-location',
  'send-contact',
  'send-poll',
  'send-list',
  'send-buttons',
  'send-ptv',
  'send-reaction',
  'send-chat-presence',
  // template (WhatsApp Business) com destinatário — restaurada após o #2054
  'send-template',
  // oferta de chamada para o número (toque no aparelho) — restaurada após o #2054
  'offer-call',
  // mutações de estado da conversa no provedor (não entregam conteúdo, mas
  // seguem o mesmo escopo: o contato da conversa)
  'mark-read',
  'mark-unread',
  'archive-chat',
  // GO-10: fixar/silenciar a conversa no aparelho (só a Evolution GO atende;
  // na v2 a edge responde notSupported). Mesmo escopo das de cima — o handler
  // exige `chat`/`number`, então a autorização é a do contato da conversa
  // (supabase/functions/evolution-api/index.ts:1578).
  'pin-chat',
  'unpin-chat',
  'mute-chat',
  'unmute-chat',
]);

/**
 * P1-GO-5 (auditoria Conversas 2026-11-13, decisão do dono): editar/apagar
 * mensagem. Admin/supervisor seguem com acesso total; o atendente pode editar ou
 * apagar SÓ a mensagem que ELE enviou. A autoria é verificada no servidor
 * (`messages.external_id` = id do provedor no corpo, `sender = 'agent'`,
 * `agent_id` = perfil do chamador, conexão da mensagem = instância da chamada);
 * o corpo do chamador nunca decide sozinho.
 */
export const MESSAGE_AUTHOR_ACTIONS: ReadonlySet<string> = new Set([
  'delete-message',
  'update-message',
  'edit-message',
  'delete-for-everyone',
]);

/**
 * Leituras: GETs e consultas (POST de find/check) que não alteram estado no
 * provedor E não entregam dado fora da visibilidade do agente nem configuração
 * do provedor. Continuam liberadas para qualquer usuário autenticado —
 * inclusive `status` (sonda o estado da instância na GO e espelha em
 * whatsapp_connections; o valor gravado vem da resposta do provedor, não do
 * chamador) e `list-instances` (única ação realmente global do handler). O
 * corpo de `instance-info`/`list-instances` é higienizado de token/apikey/hash
 * antes de sair (R2EXT-AGENDA).
 */
export const READ_ACTIONS: ReadonlySet<string> = new Set([
  // instância (triagem/higienizadas no handler)
  'list-instances',
  'status',
  'instance-info',
  // consultas ao provedor sem alvo de conversa e sem configuração
  'check-numbers',
  // grupos (leitura) — consumidas pelas telas de grupo
  'list-groups',
  'group-info',
  'group-participants',
  'group-invite-code',
  // prévia de um convite (nome/participantes) antes de aceitar — restaurada após o #2054
  'invite-info',
  // SL-017: janela de manutenção (só { until, active } de uma única chave de
  // global_settings; não chama o provedor) — o banner avisa antes do clique.
  'maintenance-status',
]);

/**
 * Deny by default: fora dos três conjuntos, a ação é tratada como `control`
 * (exige admin/supervisor). Nada novo passa "de graça" por esquecimento de
 * classificação — e o teste de exaustividade obriga o conjunto a cobrir todos
 * os cases do handler.
 */
export function classifyEvolutionAction(action: string): EvolutionActionKind {
  if (CONTROL_ACTIONS.has(action)) return 'control';
  if (MESSAGE_AUTHOR_ACTIONS.has(action)) return 'message';
  if (SEND_ACTIONS.has(action)) return 'send';
  if (READ_ACTIONS.has(action)) return 'read';
  return 'control';
}

export type EvolutionAuthzDecision =
  | { allowed: true }
  | { allowed: false; status: 403; message: string };

/** Decisão de autorização de uma ação de CONTROLE (papel admin/supervisor). */
export function decideControlAuthz(isAdminOrSupervisor: boolean): EvolutionAuthzDecision {
  if (isAdminOrSupervisor) return { allowed: true };
  return {
    allowed: false,
    status: 403,
    message: 'Apenas administradores ou supervisores podem executar esta ação.',
  };
}

/** Decisão de autorização de um ENVIO direto (admin/supervisor OU contato visível). */
export function decideSendAuthz(opts: {
  isAdminOrSupervisor: boolean;
  contactVisible: boolean;
}): EvolutionAuthzDecision {
  if (opts.isAdminOrSupervisor || opts.contactVisible) return { allowed: true };
  return {
    allowed: false,
    status: 403,
    message: 'Sem permissão para enviar para este contato/conexão.',
  };
}

/**
 * Id do provedor (WhatsApp) da mensagem-alvo de editar/apagar.
 *
 * Cada ação repassa ao provedor um campo DIFERENTE (delete-message manda `id`;
 * update-message manda `key.id`; edit-message e delete-for-everyone repassam o
 * corpo inteiro, e o tradutor GO lê `id`, `key.id` ou `messageId`). Por isso a
 * autoria NÃO pode ser checada num campo e o envio sair por outro: aqui TODOS os
 * campos de id presentes (`messageId`, `id`, `key.id`) precisam ser string não
 * vazia (até 512) e IGUAIS entre si. Se algum vier com outro tipo, ou se dois
 * divergirem (ex.: `{messageId: "MINHA", id: "DE_OUTRO"}`), devolve null e o gate
 * nega com 403 — o id checado é exatamente o id que chega ao provedor.
 */
export function extractTargetMessageExternalId(body: Record<string, unknown>): string | null {
  const key = body.key && typeof body.key === 'object' ? body.key as Record<string, unknown> : null;
  const presentes = [body.messageId, body.id, key?.id].filter((v) => v !== undefined && v !== null);
  if (presentes.length === 0) return null;
  const ids = new Set<string>();
  for (const candidate of presentes) {
    if (typeof candidate !== 'string') return null;
    const value = candidate.trim();
    if (value.length === 0 || value.length > 512 || value !== candidate) return null;
    ids.add(value);
  }
  return ids.size === 1 ? [...ids][0] : null;
}

/** Linha de `messages` relevante para decidir autoria (lida com service role). */
export interface MessageAuthorRow {
  sender: string | null;
  agent_id: string | null;
  /** instance_id da conexão gravada na mensagem (null se a mensagem não tem conexão). */
  connection_instance: string | null;
}

/**
 * Decisão de editar/apagar mensagem: admin/supervisor sempre; atendente só a
 * própria mensagem enviada pela MESMA instância da chamada. Sem linha, sem
 * perfil, de outro autor, recebida do contato ou de outra instância: 403.
 */
export function decideMessageAuthorAuthz(opts: {
  isAdminOrSupervisor: boolean;
  callerProfileId: string | null;
  instance: string;
  message: MessageAuthorRow | null;
}): EvolutionAuthzDecision {
  if (opts.isAdminOrSupervisor) return { allowed: true };
  const m = opts.message;
  if (
    opts.callerProfileId
    && m
    && m.sender === 'agent'
    && m.agent_id === opts.callerProfileId
    && m.connection_instance !== null
    && m.connection_instance === opts.instance
  ) {
    return { allowed: true };
  }
  return {
    allowed: false,
    status: 403,
    message: 'Você só pode editar ou apagar mensagens enviadas por você.',
  };
}

/**
 * R2EXT-STATUS: allowlist do corpo de `send-status`.
 *
 * O corpo ia inteiro para `/message/sendStatus/<instância>`. Como a ação não
 * tem contato-alvo, o chamador podia empurrar campos livres (ex.: `allContacts`,
 * `statusJidList` com números de fora da empresa) direto para o provedor. Aqui
 * só sobrevivem os campos que o produto usa, com limite de tamanho, e a lista
 * de destinatários é reduzida aos contatos conhecidos da conexão.
 */
export const STATUS_ALLOWED_FIELDS = ['type', 'content', 'media', 'backgroundColor'] as const;

/** Limite de caracteres do texto do status (mesmo teto das demais mensagens de texto). */
export const STATUS_CONTENT_MAX_LENGTH = 1024;

export interface StatusPayloadSanitizeResult {
  /** Corpo já filtrado, pronto para o provedor. */
  payload: Record<string, unknown>;
  /** Campos do chamador descartados por não estarem na allowlist. */
  droppedFields: string[];
  /** Quantidade de JIDs de `statusJidList` descartados por não serem da empresa. */
  droppedJids: number;
  /**
   * `statusJidList` veio preenchido mas NENHUM JID sobreviveu: publicar assim
   * cairia no broadcast para toda a base (fail-open) — o chamador deve negar.
   */
  emptyTargetList: boolean;
}

/** Normaliza JID/telefone para dígitos (mesma regra do handler). */
const normalizeStatusDigits = (value: unknown): string => {
  const raw = String(value ?? '');
  return (raw.includes('@') ? raw.split('@')[0] : raw).replace(/\D/g, '');
};

/**
 * Filtra o corpo de `send-status` pela allowlist e restringe `statusJidList`
 * aos contatos da empresa (`allowedJids`, já em dígitos).
 */
export function sanitizeStatusPayload(
  body: Record<string, unknown>,
  allowedJids: ReadonlySet<string>,
): StatusPayloadSanitizeResult {
  const allowed = new Set<string>(STATUS_ALLOWED_FIELDS);
  const payload: Record<string, unknown> = {};
  const droppedFields: string[] = [];

  for (const [key, value] of Object.entries(body)) {
    // Metadados do contrato E45: não fazem parte do corpo do provedor.
    if (key === 'action' || key === 'instance' || key === 'instanceName') continue;
    if (key === 'statusJidList') continue; // tratado abaixo
    if (!allowed.has(key)) {
      droppedFields.push(key);
      continue;
    }
    if (key === 'content') {
      if (typeof value !== 'string') {
        droppedFields.push(key);
        continue;
      }
      payload.content = value.slice(0, STATUS_CONTENT_MAX_LENGTH);
      continue;
    }
    if (typeof value === 'string') {
      payload[key] = value;
      continue;
    }
    droppedFields.push(key);
  }

  let droppedJids = 0;
  let emptyTargetList = false;
  const rawList = body.statusJidList;
  if (Array.isArray(rawList)) {
    const kept: string[] = [];
    for (const entry of rawList) {
      const jid = String(entry ?? '').trim();
      const digits = normalizeStatusDigits(jid);
      if (jid && digits && allowedJids.has(digits)) kept.push(jid);
      else droppedJids += 1;
    }
    if (kept.length > 0) payload.statusJidList = kept;
    else if (rawList.length > 0) emptyTargetList = true;
  } else if (rawList !== undefined) {
    droppedFields.push('statusJidList');
  }

  return { payload, droppedFields, droppedJids, emptyTargetList };
}
