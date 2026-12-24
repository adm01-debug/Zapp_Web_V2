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
 */ /**
 * Ações que mudam estado/configuração da conexão, da instância, da conta, das
 * integrações do provedor, disparam automação ou apagam/editam conteúdo de
 * mensagem (trilha de auditoria do chat). Toda escrita de configuração passa a
 * exigir admin/supervisor.
 */ export const CONTROL_ACTIONS = new Set([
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
  'find-contacts',
  'find-messages',
  // E023: `find-status-messages` saiu daqui — não é mais instance-wide. O
  // handler exige `number` e prova a visibilidade do contato antes de consultar;
  // está em READ_ACTIONS.
  // configuração da instância/conexão (restauradas após o #2054: têm tela)
  'get-settings',
  'set-settings',
  'get-webhook',
  // restauradas após o #2054 (decisão do dono): conversas do aparelho (instance-wide),
  // templates da Meta (configuração comercial) e catálogo/coleções de business
  'find-chats',
  'create-template',
  'find-templates',
  'delete-template',
  'get-catalog',
  'get-collections',
  'get-media-base64',
  // perfil da conta/conexão (config) e de número arbitrário (fora da carteira)
  'fetch-profile',
  'fetch-profile-picture',
  'fetch-business-profile',
  // etiquetas
  'find-labels',
  // R2EXT-STATUS: publicar Status/Story (send-status) NÃO tem contato-alvo — o
  // status vai para toda a base da conexão. Enquanto estava em `send`, a
  // ausência de alvo fazia o gate negar não-admin por acidente, mas a ação
  // seguia com o corpo inteiro (campos livres como allContacts) e sem trilha.
  // Como control, exige admin/supervisor de forma explícita.
  'send-status'
]);
/**
 * Envios diretos com destinatário (número/JID) e mutações de estado de UMA
 * conversa (lida/não-lida, arquivo, reação). Exigem acesso ao contato/conexão —
 * a decisão de autorização/entrega canônica (`enqueue_outbound_message`) já
 * valida o contato no caminho normal do navegador; aqui a action deixa de ser
 * um bypass para disparar no provedor sem esse gate. O alvo é resolvido pelo
 * chamador a partir de `number`, `remoteJid`, `chat` ou `key.remoteJid`; sem
 * alvo resolvível a decisão é negar (fail-safe).
 */ export const SEND_ACTIONS = new Set([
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
  'archive-chat'
]);
/**
 * P1-GO-5 (auditoria Conversas 2026-11-13, decisão do dono): editar/apagar
 * mensagem. Admin/supervisor seguem com acesso total; o atendente pode editar ou
 * apagar SÓ a mensagem que ELE enviou. A autoria é verificada no servidor
 * (`messages.external_id` = id do provedor no corpo, `sender = 'agent'`,
 * `agent_id` = perfil do chamador, conexão da mensagem = instância da chamada);
 * o corpo do chamador nunca decide sozinho.
 */ export const MESSAGE_AUTHOR_ACTIONS = new Set([
  'delete-message',
  'update-message',
  'edit-message',
  'delete-for-everyone'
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
 */ export const READ_ACTIONS = new Set([
  // instância (triagem/higienizadas no handler)
  'list-instances',
  'status',
  'instance-info',
  // consultas ao provedor sem alvo de conversa e sem configuração
  'check-numbers',
  // E023: status/stories de UM contato. Deixou de ser `control` (admin-only)
  // porque o handler agora exige `number` e prova a visibilidade do contato
  // (`is_contact_visible_to_user`) antes de consultar o provedor — o recorte
  // acontece no servidor, não no navegador.
  'find-status-messages',
  // grupos (leitura) — consumidas pelas telas de grupo
  'list-groups',
  'group-info',
  'group-participants',
  'group-invite-code',
  // prévia de um convite (nome/participantes) antes de aceitar — restaurada após o #2054
  'invite-info',
  // SL-017: janela de manutenção (só { until, active } de uma única chave de
  // global_settings; não chama o provedor) — o banner avisa antes do clique.
  'maintenance-status'
]);
/**
 * Deny by default: fora dos três conjuntos, a ação é tratada como `control`
 * (exige admin/supervisor). Nada novo passa "de graça" por esquecimento de
 * classificação — e o teste de exaustividade obriga o conjunto a cobrir todos
 * os cases do handler.
 */ export function classifyEvolutionAction(action) {
  if (CONTROL_ACTIONS.has(action)) return 'control';
  if (MESSAGE_AUTHOR_ACTIONS.has(action)) return 'message';
  if (SEND_ACTIONS.has(action)) return 'send';
  if (READ_ACTIONS.has(action)) return 'read';
  return 'control';
}
/** Decisão de autorização de uma ação de CONTROLE (papel admin/supervisor). */ export function decideControlAuthz(isAdminOrSupervisor) {
  if (isAdminOrSupervisor) return {
    allowed: true
  };
  return {
    allowed: false,
    status: 403,
    message: 'Apenas administradores ou supervisores podem executar esta ação.'
  };
}
/** Decisão de autorização de um ENVIO direto (admin/supervisor OU contato visível). */ export function decideSendAuthz(opts) {
  if (opts.isAdminOrSupervisor || opts.contactVisible) return {
    allowed: true
  };
  return {
    allowed: false,
    status: 403,
    message: 'Sem permissão para enviar para este contato/conexão.'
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
 */ export function extractTargetMessageExternalId(body) {
  const key = body.key && typeof body.key === 'object' ? body.key : null;
  const presentes = [
    body.messageId,
    body.id,
    key?.id
  ].filter((v)=>v !== undefined && v !== null);
  if (presentes.length === 0) return null;
  const ids = new Set();
  for (const candidate of presentes){
    if (typeof candidate !== 'string') return null;
    const value = candidate.trim();
    if (value.length === 0 || value.length > 512 || value !== candidate) return null;
    ids.add(value);
  }
  return ids.size === 1 ? [
    ...ids
  ][0] : null;
}
/**
 * Decisão de editar/apagar mensagem: admin/supervisor sempre; atendente só a
 * própria mensagem enviada pela MESMA instância da chamada. Sem linha, sem
 * perfil, de outro autor, recebida do contato ou de outra instância: 403.
 */ export function decideMessageAuthorAuthz(opts) {
  if (opts.isAdminOrSupervisor) return {
    allowed: true
  };
  const m = opts.message;
  if (opts.callerProfileId && m && m.sender === 'agent' && m.agent_id === opts.callerProfileId && m.connection_instance !== null && m.connection_instance === opts.instance) {
    return {
      allowed: true
    };
  }
  return {
    allowed: false,
    status: 403,
    message: 'Você só pode editar ou apagar mensagens enviadas por você.'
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
 */ export const STATUS_ALLOWED_FIELDS = [
  'type',
  'content',
  'media',
  'backgroundColor'
];
/** Limite de caracteres do texto do status (mesmo teto das demais mensagens de texto). */ export const STATUS_CONTENT_MAX_LENGTH = 1024;
/** Normaliza JID/telefone para dígitos (mesma regra do handler). */ const normalizeStatusDigits = (value)=>{
  const raw = String(value ?? '');
  return (raw.includes('@') ? raw.split('@')[0] : raw).replace(/\D/g, '');
};
/**
 * Filtra o corpo de `send-status` pela allowlist e restringe `statusJidList`
 * aos contatos da empresa (`allowedJids`, já em dígitos).
 */ export function sanitizeStatusPayload(body, allowedJids) {
  const allowed = new Set(STATUS_ALLOWED_FIELDS);
  const payload = {};
  const droppedFields = [];
  for (const [key, value] of Object.entries(body)){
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
    const kept = [];
    for (const entry of rawList){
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
  return {
    payload,
    droppedFields,
    droppedJids,
    emptyTargetList
  };
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbImZpbGU6Ly8vaG9tZS9qb2FxdWltX2F0YWlkZXMvcHJvamV0b3MvX3dvcmt0cmVlcy9aYXBwX1dlYl9WMi9lMDIzLWV2b2x1dGlvbi1zY29wZS9zdXBhYmFzZS9mdW5jdGlvbnMvX3NoYXJlZC9ldm9sdXRpb24tY29udHJvbC1hdXRoei50cyJdLCJzb3VyY2VzQ29udGVudCI6WyIvKipcbiAqIE1hdHJpeiBkZSBhdXRvcml6YcOnw6NvIGRhcyBhw6fDtWVzIGRlIGNvbnRyb2xlIGRhIEV2b2x1dGlvbiAoUjItQVBJLTAwMSwgUDEpLlxuICpcbiAqIERlZmVpdG8gcXVlIGVzdGUgbcOzZHVsbyBmZWNoYTogYGV2b2x1dGlvbi1hcGlgIHRpbmhhIHVtIGdhdGUgZ2xvYmFsIHF1ZSBzw7NcbiAqIHZhbGlkYXZhIGBnZXRVc2VyYCDigJQgcXVhbHF1ZXIgdXN1w6FyaW8gYXV0ZW50aWNhZG8gKGluY2x1c2l2ZSBgYWdlbnRgIHNlbVxuICogbmVuaHVtIHBhcGVsIGRlIGdlc3TDo28pIGV4ZWN1dGF2YSBhw6fDtWVzIGRlIENPTlRST0xFIChzZXQtd2ViaG9vaywgZGlzY29ubmVjdCxcbiAqIHJlc3RhcnQtaW5zdGFuY2UsIHVwZGF0ZS1wcml2YWN5LCBhbHRlcmHDp8O1ZXMgZGUgcGVyZmlsL2dydXBvcywgaW50ZWdyYcOnw7VlcylcbiAqIGUgZW52aW9zIGRpcmV0b3MsIHNlbSBjaGVjYXIgcGFwZWwgbmVtIGVzY29wbyBkZSBjb25leMOjby5cbiAqXG4gKiBSZWdyYSBhZ29yYSAoREVOWSBCWSBERUZBVUxUKTpcbiAqICAgLSBgY29udHJvbGAg4oaSIGV4aWdlIHBhcGVsIGFkbWluL3N1cGVydmlzb3IgKGBpc19hZG1pbl9vcl9zdXBlcnZpc29yYCkuIE5vXG4gKiAgICAgbW9kZWxvIHNpbmdsZS10ZW5hbnQgKElBLTAwNCDCpzUpIGVzc2UgcGFwZWwgw6ksIHBvciBkZWZpbmnDp8OjbywgbyBlc2NvcG9cbiAqICAgICBkZSBjb25leMOjbyBnbG9iYWwgKMKnNi41OiB2ZXIvZWRpdGFyIGNvbmV4w6NvIMOpIGFkbWluL3N1cGVydmlzb3IpLCBlbnTDo28gYVxuICogICAgIGV4aWfDqm5jaWEgc2ltdWx0w6JuZWEgXCJwYXBlbCArIGVzY29wbyBkYSBjb25leMOjb1wiIMOpIHNhdGlzZmVpdGEgcG9yIHVtIHPDs1xuICogICAgIHByZWRpY2Fkby5cbiAqICAgLSBgc2VuZGAgICAg4oaSIGV4aWdlIGFkbWluL3N1cGVydmlzb3IgT1UgdmlzaWJpbGlkYWRlIGRvIGNvbnRhdG8gYWx2b1xuICogICAgIChgaXNfY29udGFjdF92aXNpYmxlX3RvX3VzZXJgKSwgcmVzb2x2aWRhIHBlbG8gY2hhbWFkb3IuIENvYnJlIHRhbWLDqW0gYXNcbiAqICAgICBhw6fDtWVzIGRlIGNvbnZlcnNhIHF1ZSBuw6NvIGVudHJlZ2FtIGNvbnRlw7pkbyBtYXMgbXV0YW0gbyBlc3RhZG8gcmVtb3RvIGRlXG4gKiAgICAgdW0gY2hhdCAobWFyay1yZWFkL3VucmVhZCwgYXJjaGl2ZS1jaGF0LCBzZW5kLXJlYWN0aW9uKTogbyBlc2NvcG8gw6kgb1xuICogICAgIGNvbnRhdG8gZGEgY29udmVyc2EsIHJlc29sdmlkbyBwb3IgYG51bWJlcmAgb3UgcGVsbyBKSUQgZG8gYWx2by5cbiAqICAgLSBgcmVhZGAgICAg4oaSIHF1YWxxdWVyIHVzdcOhcmlvIGF1dGVudGljYWRvLCBtYXMgU8OTIG8gcXVlIG7Do28gZXhww7VlIGRhZG9cbiAqICAgICBmb3JhIGRhIHZpc2liaWxpZGFkZSBkbyBhZ2VudGUgbmVtIGNvbmZpZ3VyYcOnw6NvL2NyZWRlbmNpYWwgZG8gcHJvdmVkb3I6XG4gKiAgICAgZXN0YWRvIGRhIGluc3TDom5jaWEgKGBzdGF0dXNgL2BpbnN0YW5jZS1pbmZvYC9gbGlzdC1pbnN0YW5jZXNgLCBjb20gb1xuICogICAgIGNvcnBvIGxpbXBvIGRlIHRva2VuL2FwaWtleS9oYXNoIOKAlCBSMkVYVC1BR0VOREEpLCB2ZXJpZmljYcOnw6NvIGRlIG7Dum1lcm8sXG4gKiAgICAgbGVpdHVyYSBkZSBncnVwb3MuIEEgbGVpdHVyYSBzZW5zw612ZWwgZGUgZGlhZ27Ds3N0aWNvIMOpIHRyYXRhZGFcbiAqICAgICBzZXBhcmFkYW1lbnRlIGVtIGB3ZWJob29rLWRpYWdub3N0aWNgLiBTb21lbnRlIG8gcXVlIGVzdMOhIGVtIFJFQURfQUNUSU9OUy5cbiAqICAgLSBRdWFscXVlciBhw6fDo28gZm9yYSBkb3MgdHLDqnMgY29uanVudG9zIGNhaSBlbSBgY29udHJvbGAg4oCUIGHDp8OjbyBub3ZhIG5vXG4gKiAgICAgaGFuZGxlciBuYXNjZSBmZWNoYWRhIGUgc8OzIGFicmUgcXVhbmRvIGNsYXNzaWZpY2FkYSBleHBsaWNpdGFtZW50ZVxuICogICAgIGFxdWkgKG8gdGVzdGUgZGUgZXhhdXN0aXZpZGFkZSBlbSBfX3Rlc3RzX18vZXZvbHV0aW9uLWNvbnRyb2wtYXV0aHoudGVzdC50c1xuICogICAgIGNvbXBhcmEgb3MgdHLDqnMgY29uanVudG9zIGNvbSB0b2RvcyBvcyBgYWN0aW9uID09PWAgZG8gaGFuZGxlcikuXG4gKlxuICogQSBtYXRyaXogdml2ZSBhcXVpLCBlbSBmdW7Dp8OjbyBwdXJhLCBwYXJhIHNlciB0ZXN0YWRhIHNlbSBzdWJpciBvIGhhbmRsZXIgZVxuICogcGFyYSBvIGdhdGUgZGUgY2F0w6Fsb2dvIGNvbnRpbnVhciB2ZW5kbyBvcyBsaXRlcmFpcyBkZSBSUEMgbm8gY2hhbWFkb3IuXG4gKi9cblxuZXhwb3J0IHR5cGUgRXZvbHV0aW9uQWN0aW9uS2luZCA9ICdjb250cm9sJyB8ICdzZW5kJyB8ICdyZWFkJyB8ICdtZXNzYWdlJztcblxuLyoqXG4gKiBBw6fDtWVzIHF1ZSBtdWRhbSBlc3RhZG8vY29uZmlndXJhw6fDo28gZGEgY29uZXjDo28sIGRhIGluc3TDom5jaWEsIGRhIGNvbnRhLCBkYXNcbiAqIGludGVncmHDp8O1ZXMgZG8gcHJvdmVkb3IsIGRpc3BhcmFtIGF1dG9tYcOnw6NvIG91IGFwYWdhbS9lZGl0YW0gY29udGXDumRvIGRlXG4gKiBtZW5zYWdlbSAodHJpbGhhIGRlIGF1ZGl0b3JpYSBkbyBjaGF0KS4gVG9kYSBlc2NyaXRhIGRlIGNvbmZpZ3VyYcOnw6NvIHBhc3NhIGFcbiAqIGV4aWdpciBhZG1pbi9zdXBlcnZpc29yLlxuICovXG5leHBvcnQgY29uc3QgQ09OVFJPTF9BQ1RJT05TOiBSZWFkb25seVNldDxzdHJpbmc+ID0gbmV3IFNldChbXG4gIC8vIGluc3TDom5jaWEgLyBjb25leMOjbyDigJQgJ2Nvbm5lY3QnIGdlcmEgbyBRUiBlIHBlcm1pdGUgcGFyZWFyIG91dHJvIGFwYXJlbGhvXG4gIC8vIChlIG5vIGNhbWluaG8gZGUgc2Vzc8OjbyDDs3Jmw6MgcmVjcmlhIGEgaW5zdMOibmNpYSBuYSBHTyk7ICdkaXNjb25uZWN0JyDDqSBvXG4gIC8vIGxvZ291dCBkYSBzZXNzw6NvIG5vIHByb3ZlZG9yLlxuICAnYm9vdHN0cmFwLWluc3RhbmNlLXRva2VuJyxcbiAgJ2NyZWF0ZS1pbnN0YW5jZScsXG4gICdjcmVhdGUtY29ubmVjdGlvbicsXG4gICdjb25uZWN0JyxcbiAgLy8gcGFpcmluZy1jb2RlOiBnZXJhIG8gY8OzZGlnbyBkZSBwYXJlYW1lbnRvIGRvIGFwYXJlbGhvIG5hIEV2b2x1dGlvbiBBUElcbiAgLy8gKHNlbSBRUikg4oCUIG1lc21hIGNsYXNzZSBkZSBjb25uZWN0LCBleGlnZSBhZG1pbi9zdXBlcnZpc29yLlxuICAncGFpcmluZy1jb2RlJyxcbiAgLy8gcmVwYXJvIGRhIGNyZWRlbmNpYWwgZGEgaW5zdMOibmNpYTogYnVzY2EgbyB0b2tlbiBhdHVhbCBuYSBHTyAoY2hhdmVcbiAgLy8gZ2xvYmFsLCAvaW5zdGFuY2UvYWxsKSBlIGdyYXZhIG5vIFZhdWx0IOKAlCBudW5jYSBkZXZvbHZlIG8gdG9rZW4uXG4gICdzeW5jLWluc3RhbmNlLXRva2VuJyxcbiAgJ2RlbGV0ZS1pbnN0YW5jZScsXG4gICdyZXN0YXJ0LWluc3RhbmNlJyxcbiAgJ2Rpc2Nvbm5lY3QnLFxuICAnc2V0LXdlYmhvb2snLFxuICAvLyBwZXJmaWwgZGEgY29udGFcbiAgJ3VwZGF0ZS1wcm9maWxlLW5hbWUnLFxuICAndXBkYXRlLXByb2ZpbGUtc3RhdHVzJyxcbiAgJ3VwZGF0ZS1wcm9maWxlLXBpY3R1cmUnLFxuICAncmVtb3ZlLXByb2ZpbGUtcGljdHVyZScsXG4gICd1cGRhdGUtcHJpdmFjeScsXG4gIC8vIHByZXNlbsOnYSBkYSBDT05UQSAob25saW5lL29mZmxpbmUgcGFyYSB0b2RvcyBvcyBjb250YXRvcykg4oCUIHJlc3RhdXJhZGEgYXDDs3MgbyAjMjA1NFxuICAnc2V0LXByZXNlbmNlJyxcbiAgLy8gZ3J1cG9zIChlc2NyaXRhKVxuICAnY3JlYXRlLWdyb3VwJyxcbiAgJ3VwZGF0ZS1ncm91cC1uYW1lJyxcbiAgJ3VwZGF0ZS1ncm91cC1kZXNjcmlwdGlvbicsXG4gICd1cGRhdGUtcGFydGljaXBhbnRzJyxcbiAgJ3VwZGF0ZS1ncm91cC1zZXR0aW5nJyxcbiAgJ3Jldm9rZS1pbnZpdGUtY29kZScsXG4gICdhY2NlcHQtaW52aXRlJyxcbiAgJ2xlYXZlLWdyb3VwJyxcbiAgJ3VwZGF0ZS1ncm91cC1waWN0dXJlJyxcbiAgLy8gbWVuc2FnZW5zIHRlbXBvcsOhcmlhcyBkbyBncnVwbyDigJQgcmVzdGF1cmFkYSBhcMOzcyBvICMyMDU0XG4gICd0b2dnbGUtZXBoZW1lcmFsJyxcbiAgLy8gZXRpcXVldGFzIC8gYmxvcXVlaW9cbiAgJ2hhbmRsZS1sYWJlbCcsXG4gICd1cGRhdGUtYmxvY2stc3RhdHVzJyxcbiAgLy8gbWVuc2FnZW5zOiBlZGl0YXIvYXBhZ2FyIHNhw61yYW0gZGFxdWkgcGFyYSBNRVNTQUdFX0FVVEhPUl9BQ1RJT05TIChkZWNpc8Ojb1xuICAvLyBkbyBkb25vLCAyMDI2LTExLTEzIOKAlCBvIGF1dG9yIGVkaXRhL2FwYWdhIGEgUFLDk1BSSUEgbWVuc2FnZW0pLlxuICAvLyBSMkVYVC1BR0VOREE6IGxlaXR1cmFzIGRlIGRhZG8gaW5zdGFuY2Utd2lkZSAoZm9yYSBkYSB2aXNpYmlsaWRhZGUgZG9cbiAgLy8gYWdlbnRlKSBlIGRlIGNvbmZpZ3VyYcOnw6NvL2NyZWRlbmNpYWwgZG8gcHJvdmVkb3IgcGFzc2FtIGEgZXhpZ2lyXG4gIC8vIGFkbWluL3N1cGVydmlzb3IuIChTTC0wNzUgcmVtb3ZldSBpbnRlZ3Jhw6fDtWVzIGUgcm90YXMgbGVnYWRhcyBkbyBoYW5kbGVyLilcbiAgJ2ZpbmQtY29udGFjdHMnLCAnZmluZC1tZXNzYWdlcycsXG4gIC8vIEUwMjM6IGBmaW5kLXN0YXR1cy1tZXNzYWdlc2Agc2FpdSBkYXF1aSDigJQgbsOjbyDDqSBtYWlzIGluc3RhbmNlLXdpZGUuIE9cbiAgLy8gaGFuZGxlciBleGlnZSBgbnVtYmVyYCBlIHByb3ZhIGEgdmlzaWJpbGlkYWRlIGRvIGNvbnRhdG8gYW50ZXMgZGUgY29uc3VsdGFyO1xuICAvLyBlc3TDoSBlbSBSRUFEX0FDVElPTlMuXG4gIC8vIGNvbmZpZ3VyYcOnw6NvIGRhIGluc3TDom5jaWEvY29uZXjDo28gKHJlc3RhdXJhZGFzIGFww7NzIG8gIzIwNTQ6IHTDqm0gdGVsYSlcbiAgJ2dldC1zZXR0aW5ncycsICdzZXQtc2V0dGluZ3MnLCAnZ2V0LXdlYmhvb2snLFxuICAvLyByZXN0YXVyYWRhcyBhcMOzcyBvICMyMDU0IChkZWNpc8OjbyBkbyBkb25vKTogY29udmVyc2FzIGRvIGFwYXJlbGhvIChpbnN0YW5jZS13aWRlKSxcbiAgLy8gdGVtcGxhdGVzIGRhIE1ldGEgKGNvbmZpZ3VyYcOnw6NvIGNvbWVyY2lhbCkgZSBjYXTDoWxvZ28vY29sZcOnw7VlcyBkZSBidXNpbmVzc1xuICAnZmluZC1jaGF0cycsXG4gICdjcmVhdGUtdGVtcGxhdGUnLCAnZmluZC10ZW1wbGF0ZXMnLCAnZGVsZXRlLXRlbXBsYXRlJyxcbiAgJ2dldC1jYXRhbG9nJywgJ2dldC1jb2xsZWN0aW9ucycsXG4gICdnZXQtbWVkaWEtYmFzZTY0JyxcbiAgLy8gcGVyZmlsIGRhIGNvbnRhL2NvbmV4w6NvIChjb25maWcpIGUgZGUgbsO6bWVybyBhcmJpdHLDoXJpbyAoZm9yYSBkYSBjYXJ0ZWlyYSlcbiAgJ2ZldGNoLXByb2ZpbGUnLCAnZmV0Y2gtcHJvZmlsZS1waWN0dXJlJywgJ2ZldGNoLWJ1c2luZXNzLXByb2ZpbGUnLFxuICAvLyBldGlxdWV0YXNcbiAgJ2ZpbmQtbGFiZWxzJyxcbiAgLy8gUjJFWFQtU1RBVFVTOiBwdWJsaWNhciBTdGF0dXMvU3RvcnkgKHNlbmQtc3RhdHVzKSBOw4NPIHRlbSBjb250YXRvLWFsdm8g4oCUIG9cbiAgLy8gc3RhdHVzIHZhaSBwYXJhIHRvZGEgYSBiYXNlIGRhIGNvbmV4w6NvLiBFbnF1YW50byBlc3RhdmEgZW0gYHNlbmRgLCBhXG4gIC8vIGF1c8OqbmNpYSBkZSBhbHZvIGZhemlhIG8gZ2F0ZSBuZWdhciBuw6NvLWFkbWluIHBvciBhY2lkZW50ZSwgbWFzIGEgYcOnw6NvXG4gIC8vIHNlZ3VpYSBjb20gbyBjb3JwbyBpbnRlaXJvIChjYW1wb3MgbGl2cmVzIGNvbW8gYWxsQ29udGFjdHMpIGUgc2VtIHRyaWxoYS5cbiAgLy8gQ29tbyBjb250cm9sLCBleGlnZSBhZG1pbi9zdXBlcnZpc29yIGRlIGZvcm1hIGV4cGzDrWNpdGEuXG4gICdzZW5kLXN0YXR1cycsXG5dKTtcblxuLyoqXG4gKiBFbnZpb3MgZGlyZXRvcyBjb20gZGVzdGluYXTDoXJpbyAobsO6bWVyby9KSUQpIGUgbXV0YcOnw7VlcyBkZSBlc3RhZG8gZGUgVU1BXG4gKiBjb252ZXJzYSAobGlkYS9uw6NvLWxpZGEsIGFycXVpdm8sIHJlYcOnw6NvKS4gRXhpZ2VtIGFjZXNzbyBhbyBjb250YXRvL2NvbmV4w6NvIOKAlFxuICogYSBkZWNpc8OjbyBkZSBhdXRvcml6YcOnw6NvL2VudHJlZ2EgY2Fuw7RuaWNhIChgZW5xdWV1ZV9vdXRib3VuZF9tZXNzYWdlYCkgasOhXG4gKiB2YWxpZGEgbyBjb250YXRvIG5vIGNhbWluaG8gbm9ybWFsIGRvIG5hdmVnYWRvcjsgYXF1aSBhIGFjdGlvbiBkZWl4YSBkZSBzZXJcbiAqIHVtIGJ5cGFzcyBwYXJhIGRpc3BhcmFyIG5vIHByb3ZlZG9yIHNlbSBlc3NlIGdhdGUuIE8gYWx2byDDqSByZXNvbHZpZG8gcGVsb1xuICogY2hhbWFkb3IgYSBwYXJ0aXIgZGUgYG51bWJlcmAsIGByZW1vdGVKaWRgLCBgY2hhdGAgb3UgYGtleS5yZW1vdGVKaWRgOyBzZW1cbiAqIGFsdm8gcmVzb2x2w612ZWwgYSBkZWNpc8OjbyDDqSBuZWdhciAoZmFpbC1zYWZlKS5cbiAqL1xuZXhwb3J0IGNvbnN0IFNFTkRfQUNUSU9OUzogUmVhZG9ubHlTZXQ8c3RyaW5nPiA9IG5ldyBTZXQoW1xuICAnc2VuZC10ZXh0JyxcbiAgJ3NlbmQtbWVkaWEnLFxuICAnc2VuZC1hdWRpbycsXG4gICdzZW5kLXN0aWNrZXInLFxuICAnc2VuZC1sb2NhdGlvbicsXG4gICdzZW5kLWNvbnRhY3QnLFxuICAnc2VuZC1wb2xsJyxcbiAgJ3NlbmQtbGlzdCcsXG4gICdzZW5kLWJ1dHRvbnMnLFxuICAnc2VuZC1wdHYnLFxuICAnc2VuZC1yZWFjdGlvbicsXG4gICdzZW5kLWNoYXQtcHJlc2VuY2UnLFxuICAvLyB0ZW1wbGF0ZSAoV2hhdHNBcHAgQnVzaW5lc3MpIGNvbSBkZXN0aW5hdMOhcmlvIOKAlCByZXN0YXVyYWRhIGFww7NzIG8gIzIwNTRcbiAgJ3NlbmQtdGVtcGxhdGUnLFxuICAvLyBvZmVydGEgZGUgY2hhbWFkYSBwYXJhIG8gbsO6bWVybyAodG9xdWUgbm8gYXBhcmVsaG8pIOKAlCByZXN0YXVyYWRhIGFww7NzIG8gIzIwNTRcbiAgJ29mZmVyLWNhbGwnLFxuICAvLyBtdXRhw6fDtWVzIGRlIGVzdGFkbyBkYSBjb252ZXJzYSBubyBwcm92ZWRvciAobsOjbyBlbnRyZWdhbSBjb250ZcO6ZG8sIG1hc1xuICAvLyBzZWd1ZW0gbyBtZXNtbyBlc2NvcG86IG8gY29udGF0byBkYSBjb252ZXJzYSlcbiAgJ21hcmstcmVhZCcsXG4gICdtYXJrLXVucmVhZCcsXG4gICdhcmNoaXZlLWNoYXQnLFxuXSk7XG5cbi8qKlxuICogUDEtR08tNSAoYXVkaXRvcmlhIENvbnZlcnNhcyAyMDI2LTExLTEzLCBkZWNpc8OjbyBkbyBkb25vKTogZWRpdGFyL2FwYWdhclxuICogbWVuc2FnZW0uIEFkbWluL3N1cGVydmlzb3Igc2VndWVtIGNvbSBhY2Vzc28gdG90YWw7IG8gYXRlbmRlbnRlIHBvZGUgZWRpdGFyIG91XG4gKiBhcGFnYXIgU8OTIGEgbWVuc2FnZW0gcXVlIEVMRSBlbnZpb3UuIEEgYXV0b3JpYSDDqSB2ZXJpZmljYWRhIG5vIHNlcnZpZG9yXG4gKiAoYG1lc3NhZ2VzLmV4dGVybmFsX2lkYCA9IGlkIGRvIHByb3ZlZG9yIG5vIGNvcnBvLCBgc2VuZGVyID0gJ2FnZW50J2AsXG4gKiBgYWdlbnRfaWRgID0gcGVyZmlsIGRvIGNoYW1hZG9yLCBjb25leMOjbyBkYSBtZW5zYWdlbSA9IGluc3TDom5jaWEgZGEgY2hhbWFkYSk7XG4gKiBvIGNvcnBvIGRvIGNoYW1hZG9yIG51bmNhIGRlY2lkZSBzb3ppbmhvLlxuICovXG5leHBvcnQgY29uc3QgTUVTU0FHRV9BVVRIT1JfQUNUSU9OUzogUmVhZG9ubHlTZXQ8c3RyaW5nPiA9IG5ldyBTZXQoW1xuICAnZGVsZXRlLW1lc3NhZ2UnLFxuICAndXBkYXRlLW1lc3NhZ2UnLFxuICAnZWRpdC1tZXNzYWdlJyxcbiAgJ2RlbGV0ZS1mb3ItZXZlcnlvbmUnLFxuXSk7XG5cbi8qKlxuICogTGVpdHVyYXM6IEdFVHMgZSBjb25zdWx0YXMgKFBPU1QgZGUgZmluZC9jaGVjaykgcXVlIG7Do28gYWx0ZXJhbSBlc3RhZG8gbm9cbiAqIHByb3ZlZG9yIEUgbsOjbyBlbnRyZWdhbSBkYWRvIGZvcmEgZGEgdmlzaWJpbGlkYWRlIGRvIGFnZW50ZSBuZW0gY29uZmlndXJhw6fDo29cbiAqIGRvIHByb3ZlZG9yLiBDb250aW51YW0gbGliZXJhZGFzIHBhcmEgcXVhbHF1ZXIgdXN1w6FyaW8gYXV0ZW50aWNhZG8g4oCUXG4gKiBpbmNsdXNpdmUgYHN0YXR1c2AgKHNvbmRhIG8gZXN0YWRvIGRhIGluc3TDom5jaWEgbmEgR08gZSBlc3BlbGhhIGVtXG4gKiB3aGF0c2FwcF9jb25uZWN0aW9uczsgbyB2YWxvciBncmF2YWRvIHZlbSBkYSByZXNwb3N0YSBkbyBwcm92ZWRvciwgbsOjbyBkb1xuICogY2hhbWFkb3IpIGUgYGxpc3QtaW5zdGFuY2VzYCAow7puaWNhIGHDp8OjbyByZWFsbWVudGUgZ2xvYmFsIGRvIGhhbmRsZXIpLiBPXG4gKiBjb3JwbyBkZSBgaW5zdGFuY2UtaW5mb2AvYGxpc3QtaW5zdGFuY2VzYCDDqSBoaWdpZW5pemFkbyBkZSB0b2tlbi9hcGlrZXkvaGFzaFxuICogYW50ZXMgZGUgc2FpciAoUjJFWFQtQUdFTkRBKS5cbiAqL1xuZXhwb3J0IGNvbnN0IFJFQURfQUNUSU9OUzogUmVhZG9ubHlTZXQ8c3RyaW5nPiA9IG5ldyBTZXQoW1xuICAvLyBpbnN0w6JuY2lhICh0cmlhZ2VtL2hpZ2llbml6YWRhcyBubyBoYW5kbGVyKVxuICAnbGlzdC1pbnN0YW5jZXMnLFxuICAnc3RhdHVzJyxcbiAgJ2luc3RhbmNlLWluZm8nLFxuICAvLyBjb25zdWx0YXMgYW8gcHJvdmVkb3Igc2VtIGFsdm8gZGUgY29udmVyc2EgZSBzZW0gY29uZmlndXJhw6fDo29cbiAgJ2NoZWNrLW51bWJlcnMnLFxuICAvLyBFMDIzOiBzdGF0dXMvc3RvcmllcyBkZSBVTSBjb250YXRvLiBEZWl4b3UgZGUgc2VyIGBjb250cm9sYCAoYWRtaW4tb25seSlcbiAgLy8gcG9ycXVlIG8gaGFuZGxlciBhZ29yYSBleGlnZSBgbnVtYmVyYCBlIHByb3ZhIGEgdmlzaWJpbGlkYWRlIGRvIGNvbnRhdG9cbiAgLy8gKGBpc19jb250YWN0X3Zpc2libGVfdG9fdXNlcmApIGFudGVzIGRlIGNvbnN1bHRhciBvIHByb3ZlZG9yIOKAlCBvIHJlY29ydGVcbiAgLy8gYWNvbnRlY2Ugbm8gc2Vydmlkb3IsIG7Do28gbm8gbmF2ZWdhZG9yLlxuICAnZmluZC1zdGF0dXMtbWVzc2FnZXMnLFxuICAvLyBncnVwb3MgKGxlaXR1cmEpIOKAlCBjb25zdW1pZGFzIHBlbGFzIHRlbGFzIGRlIGdydXBvXG4gICdsaXN0LWdyb3VwcycsXG4gICdncm91cC1pbmZvJyxcbiAgJ2dyb3VwLXBhcnRpY2lwYW50cycsXG4gICdncm91cC1pbnZpdGUtY29kZScsXG4gIC8vIHByw6l2aWEgZGUgdW0gY29udml0ZSAobm9tZS9wYXJ0aWNpcGFudGVzKSBhbnRlcyBkZSBhY2VpdGFyIOKAlCByZXN0YXVyYWRhIGFww7NzIG8gIzIwNTRcbiAgJ2ludml0ZS1pbmZvJyxcbiAgLy8gU0wtMDE3OiBqYW5lbGEgZGUgbWFudXRlbsOnw6NvIChzw7MgeyB1bnRpbCwgYWN0aXZlIH0gZGUgdW1hIMO6bmljYSBjaGF2ZSBkZVxuICAvLyBnbG9iYWxfc2V0dGluZ3M7IG7Do28gY2hhbWEgbyBwcm92ZWRvcikg4oCUIG8gYmFubmVyIGF2aXNhIGFudGVzIGRvIGNsaXF1ZS5cbiAgJ21haW50ZW5hbmNlLXN0YXR1cycsXG5dKTtcblxuLyoqXG4gKiBEZW55IGJ5IGRlZmF1bHQ6IGZvcmEgZG9zIHRyw6pzIGNvbmp1bnRvcywgYSBhw6fDo28gw6kgdHJhdGFkYSBjb21vIGBjb250cm9sYFxuICogKGV4aWdlIGFkbWluL3N1cGVydmlzb3IpLiBOYWRhIG5vdm8gcGFzc2EgXCJkZSBncmHDp2FcIiBwb3IgZXNxdWVjaW1lbnRvIGRlXG4gKiBjbGFzc2lmaWNhw6fDo28g4oCUIGUgbyB0ZXN0ZSBkZSBleGF1c3RpdmlkYWRlIG9icmlnYSBvIGNvbmp1bnRvIGEgY29icmlyIHRvZG9zXG4gKiBvcyBjYXNlcyBkbyBoYW5kbGVyLlxuICovXG5leHBvcnQgZnVuY3Rpb24gY2xhc3NpZnlFdm9sdXRpb25BY3Rpb24oYWN0aW9uOiBzdHJpbmcpOiBFdm9sdXRpb25BY3Rpb25LaW5kIHtcbiAgaWYgKENPTlRST0xfQUNUSU9OUy5oYXMoYWN0aW9uKSkgcmV0dXJuICdjb250cm9sJztcbiAgaWYgKE1FU1NBR0VfQVVUSE9SX0FDVElPTlMuaGFzKGFjdGlvbikpIHJldHVybiAnbWVzc2FnZSc7XG4gIGlmIChTRU5EX0FDVElPTlMuaGFzKGFjdGlvbikpIHJldHVybiAnc2VuZCc7XG4gIGlmIChSRUFEX0FDVElPTlMuaGFzKGFjdGlvbikpIHJldHVybiAncmVhZCc7XG4gIHJldHVybiAnY29udHJvbCc7XG59XG5cbmV4cG9ydCB0eXBlIEV2b2x1dGlvbkF1dGh6RGVjaXNpb24gPVxuICB8IHsgYWxsb3dlZDogdHJ1ZSB9XG4gIHwgeyBhbGxvd2VkOiBmYWxzZTsgc3RhdHVzOiA0MDM7IG1lc3NhZ2U6IHN0cmluZyB9O1xuXG4vKiogRGVjaXPDo28gZGUgYXV0b3JpemHDp8OjbyBkZSB1bWEgYcOnw6NvIGRlIENPTlRST0xFIChwYXBlbCBhZG1pbi9zdXBlcnZpc29yKS4gKi9cbmV4cG9ydCBmdW5jdGlvbiBkZWNpZGVDb250cm9sQXV0aHooaXNBZG1pbk9yU3VwZXJ2aXNvcjogYm9vbGVhbik6IEV2b2x1dGlvbkF1dGh6RGVjaXNpb24ge1xuICBpZiAoaXNBZG1pbk9yU3VwZXJ2aXNvcikgcmV0dXJuIHsgYWxsb3dlZDogdHJ1ZSB9O1xuICByZXR1cm4ge1xuICAgIGFsbG93ZWQ6IGZhbHNlLFxuICAgIHN0YXR1czogNDAzLFxuICAgIG1lc3NhZ2U6ICdBcGVuYXMgYWRtaW5pc3RyYWRvcmVzIG91IHN1cGVydmlzb3JlcyBwb2RlbSBleGVjdXRhciBlc3RhIGHDp8Ojby4nLFxuICB9O1xufVxuXG4vKiogRGVjaXPDo28gZGUgYXV0b3JpemHDp8OjbyBkZSB1bSBFTlZJTyBkaXJldG8gKGFkbWluL3N1cGVydmlzb3IgT1UgY29udGF0byB2aXPDrXZlbCkuICovXG5leHBvcnQgZnVuY3Rpb24gZGVjaWRlU2VuZEF1dGh6KG9wdHM6IHtcbiAgaXNBZG1pbk9yU3VwZXJ2aXNvcjogYm9vbGVhbjtcbiAgY29udGFjdFZpc2libGU6IGJvb2xlYW47XG59KTogRXZvbHV0aW9uQXV0aHpEZWNpc2lvbiB7XG4gIGlmIChvcHRzLmlzQWRtaW5PclN1cGVydmlzb3IgfHwgb3B0cy5jb250YWN0VmlzaWJsZSkgcmV0dXJuIHsgYWxsb3dlZDogdHJ1ZSB9O1xuICByZXR1cm4ge1xuICAgIGFsbG93ZWQ6IGZhbHNlLFxuICAgIHN0YXR1czogNDAzLFxuICAgIG1lc3NhZ2U6ICdTZW0gcGVybWlzc8OjbyBwYXJhIGVudmlhciBwYXJhIGVzdGUgY29udGF0by9jb25leMOjby4nLFxuICB9O1xufVxuXG4vKipcbiAqIElkIGRvIHByb3ZlZG9yIChXaGF0c0FwcCkgZGEgbWVuc2FnZW0tYWx2byBkZSBlZGl0YXIvYXBhZ2FyLlxuICpcbiAqIENhZGEgYcOnw6NvIHJlcGFzc2EgYW8gcHJvdmVkb3IgdW0gY2FtcG8gRElGRVJFTlRFIChkZWxldGUtbWVzc2FnZSBtYW5kYSBgaWRgO1xuICogdXBkYXRlLW1lc3NhZ2UgbWFuZGEgYGtleS5pZGA7IGVkaXQtbWVzc2FnZSBlIGRlbGV0ZS1mb3ItZXZlcnlvbmUgcmVwYXNzYW0gb1xuICogY29ycG8gaW50ZWlybywgZSBvIHRyYWR1dG9yIEdPIGzDqiBgaWRgLCBga2V5LmlkYCBvdSBgbWVzc2FnZUlkYCkuIFBvciBpc3NvIGFcbiAqIGF1dG9yaWEgTsODTyBwb2RlIHNlciBjaGVjYWRhIG51bSBjYW1wbyBlIG8gZW52aW8gc2FpciBwb3Igb3V0cm86IGFxdWkgVE9ET1Mgb3NcbiAqIGNhbXBvcyBkZSBpZCBwcmVzZW50ZXMgKGBtZXNzYWdlSWRgLCBgaWRgLCBga2V5LmlkYCkgcHJlY2lzYW0gc2VyIHN0cmluZyBuw6NvXG4gKiB2YXppYSAoYXTDqSA1MTIpIGUgSUdVQUlTIGVudHJlIHNpLiBTZSBhbGd1bSB2aWVyIGNvbSBvdXRybyB0aXBvLCBvdSBzZSBkb2lzXG4gKiBkaXZlcmdpcmVtIChleC46IGB7bWVzc2FnZUlkOiBcIk1JTkhBXCIsIGlkOiBcIkRFX09VVFJPXCJ9YCksIGRldm9sdmUgbnVsbCBlIG8gZ2F0ZVxuICogbmVnYSBjb20gNDAzIOKAlCBvIGlkIGNoZWNhZG8gw6kgZXhhdGFtZW50ZSBvIGlkIHF1ZSBjaGVnYSBhbyBwcm92ZWRvci5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGV4dHJhY3RUYXJnZXRNZXNzYWdlRXh0ZXJuYWxJZChib2R5OiBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPik6IHN0cmluZyB8IG51bGwge1xuICBjb25zdCBrZXkgPSBib2R5LmtleSAmJiB0eXBlb2YgYm9keS5rZXkgPT09ICdvYmplY3QnID8gYm9keS5rZXkgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj4gOiBudWxsO1xuICBjb25zdCBwcmVzZW50ZXMgPSBbYm9keS5tZXNzYWdlSWQsIGJvZHkuaWQsIGtleT8uaWRdLmZpbHRlcigodikgPT4gdiAhPT0gdW5kZWZpbmVkICYmIHYgIT09IG51bGwpO1xuICBpZiAocHJlc2VudGVzLmxlbmd0aCA9PT0gMCkgcmV0dXJuIG51bGw7XG4gIGNvbnN0IGlkcyA9IG5ldyBTZXQ8c3RyaW5nPigpO1xuICBmb3IgKGNvbnN0IGNhbmRpZGF0ZSBvZiBwcmVzZW50ZXMpIHtcbiAgICBpZiAodHlwZW9mIGNhbmRpZGF0ZSAhPT0gJ3N0cmluZycpIHJldHVybiBudWxsO1xuICAgIGNvbnN0IHZhbHVlID0gY2FuZGlkYXRlLnRyaW0oKTtcbiAgICBpZiAodmFsdWUubGVuZ3RoID09PSAwIHx8IHZhbHVlLmxlbmd0aCA+IDUxMiB8fCB2YWx1ZSAhPT0gY2FuZGlkYXRlKSByZXR1cm4gbnVsbDtcbiAgICBpZHMuYWRkKHZhbHVlKTtcbiAgfVxuICByZXR1cm4gaWRzLnNpemUgPT09IDEgPyBbLi4uaWRzXVswXSA6IG51bGw7XG59XG5cbi8qKiBMaW5oYSBkZSBgbWVzc2FnZXNgIHJlbGV2YW50ZSBwYXJhIGRlY2lkaXIgYXV0b3JpYSAobGlkYSBjb20gc2VydmljZSByb2xlKS4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgTWVzc2FnZUF1dGhvclJvdyB7XG4gIHNlbmRlcjogc3RyaW5nIHwgbnVsbDtcbiAgYWdlbnRfaWQ6IHN0cmluZyB8IG51bGw7XG4gIC8qKiBpbnN0YW5jZV9pZCBkYSBjb25leMOjbyBncmF2YWRhIG5hIG1lbnNhZ2VtIChudWxsIHNlIGEgbWVuc2FnZW0gbsOjbyB0ZW0gY29uZXjDo28pLiAqL1xuICBjb25uZWN0aW9uX2luc3RhbmNlOiBzdHJpbmcgfCBudWxsO1xufVxuXG4vKipcbiAqIERlY2lzw6NvIGRlIGVkaXRhci9hcGFnYXIgbWVuc2FnZW06IGFkbWluL3N1cGVydmlzb3Igc2VtcHJlOyBhdGVuZGVudGUgc8OzIGFcbiAqIHByw7NwcmlhIG1lbnNhZ2VtIGVudmlhZGEgcGVsYSBNRVNNQSBpbnN0w6JuY2lhIGRhIGNoYW1hZGEuIFNlbSBsaW5oYSwgc2VtXG4gKiBwZXJmaWwsIGRlIG91dHJvIGF1dG9yLCByZWNlYmlkYSBkbyBjb250YXRvIG91IGRlIG91dHJhIGluc3TDom5jaWE6IDQwMy5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGRlY2lkZU1lc3NhZ2VBdXRob3JBdXRoeihvcHRzOiB7XG4gIGlzQWRtaW5PclN1cGVydmlzb3I6IGJvb2xlYW47XG4gIGNhbGxlclByb2ZpbGVJZDogc3RyaW5nIHwgbnVsbDtcbiAgaW5zdGFuY2U6IHN0cmluZztcbiAgbWVzc2FnZTogTWVzc2FnZUF1dGhvclJvdyB8IG51bGw7XG59KTogRXZvbHV0aW9uQXV0aHpEZWNpc2lvbiB7XG4gIGlmIChvcHRzLmlzQWRtaW5PclN1cGVydmlzb3IpIHJldHVybiB7IGFsbG93ZWQ6IHRydWUgfTtcbiAgY29uc3QgbSA9IG9wdHMubWVzc2FnZTtcbiAgaWYgKFxuICAgIG9wdHMuY2FsbGVyUHJvZmlsZUlkXG4gICAgJiYgbVxuICAgICYmIG0uc2VuZGVyID09PSAnYWdlbnQnXG4gICAgJiYgbS5hZ2VudF9pZCA9PT0gb3B0cy5jYWxsZXJQcm9maWxlSWRcbiAgICAmJiBtLmNvbm5lY3Rpb25faW5zdGFuY2UgIT09IG51bGxcbiAgICAmJiBtLmNvbm5lY3Rpb25faW5zdGFuY2UgPT09IG9wdHMuaW5zdGFuY2VcbiAgKSB7XG4gICAgcmV0dXJuIHsgYWxsb3dlZDogdHJ1ZSB9O1xuICB9XG4gIHJldHVybiB7XG4gICAgYWxsb3dlZDogZmFsc2UsXG4gICAgc3RhdHVzOiA0MDMsXG4gICAgbWVzc2FnZTogJ1ZvY8OqIHPDsyBwb2RlIGVkaXRhciBvdSBhcGFnYXIgbWVuc2FnZW5zIGVudmlhZGFzIHBvciB2b2PDqi4nLFxuICB9O1xufVxuXG4vKipcbiAqIFIyRVhULVNUQVRVUzogYWxsb3dsaXN0IGRvIGNvcnBvIGRlIGBzZW5kLXN0YXR1c2AuXG4gKlxuICogTyBjb3JwbyBpYSBpbnRlaXJvIHBhcmEgYC9tZXNzYWdlL3NlbmRTdGF0dXMvPGluc3TDom5jaWE+YC4gQ29tbyBhIGHDp8OjbyBuw6NvXG4gKiB0ZW0gY29udGF0by1hbHZvLCBvIGNoYW1hZG9yIHBvZGlhIGVtcHVycmFyIGNhbXBvcyBsaXZyZXMgKGV4LjogYGFsbENvbnRhY3RzYCxcbiAqIGBzdGF0dXNKaWRMaXN0YCBjb20gbsO6bWVyb3MgZGUgZm9yYSBkYSBlbXByZXNhKSBkaXJldG8gcGFyYSBvIHByb3ZlZG9yLiBBcXVpXG4gKiBzw7Mgc29icmV2aXZlbSBvcyBjYW1wb3MgcXVlIG8gcHJvZHV0byB1c2EsIGNvbSBsaW1pdGUgZGUgdGFtYW5obywgZSBhIGxpc3RhXG4gKiBkZSBkZXN0aW5hdMOhcmlvcyDDqSByZWR1emlkYSBhb3MgY29udGF0b3MgY29uaGVjaWRvcyBkYSBjb25leMOjby5cbiAqL1xuZXhwb3J0IGNvbnN0IFNUQVRVU19BTExPV0VEX0ZJRUxEUyA9IFsndHlwZScsICdjb250ZW50JywgJ21lZGlhJywgJ2JhY2tncm91bmRDb2xvciddIGFzIGNvbnN0O1xuXG4vKiogTGltaXRlIGRlIGNhcmFjdGVyZXMgZG8gdGV4dG8gZG8gc3RhdHVzIChtZXNtbyB0ZXRvIGRhcyBkZW1haXMgbWVuc2FnZW5zIGRlIHRleHRvKS4gKi9cbmV4cG9ydCBjb25zdCBTVEFUVVNfQ09OVEVOVF9NQVhfTEVOR1RIID0gMTAyNDtcblxuZXhwb3J0IGludGVyZmFjZSBTdGF0dXNQYXlsb2FkU2FuaXRpemVSZXN1bHQge1xuICAvKiogQ29ycG8gasOhIGZpbHRyYWRvLCBwcm9udG8gcGFyYSBvIHByb3ZlZG9yLiAqL1xuICBwYXlsb2FkOiBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPjtcbiAgLyoqIENhbXBvcyBkbyBjaGFtYWRvciBkZXNjYXJ0YWRvcyBwb3IgbsOjbyBlc3RhcmVtIG5hIGFsbG93bGlzdC4gKi9cbiAgZHJvcHBlZEZpZWxkczogc3RyaW5nW107XG4gIC8qKiBRdWFudGlkYWRlIGRlIEpJRHMgZGUgYHN0YXR1c0ppZExpc3RgIGRlc2NhcnRhZG9zIHBvciBuw6NvIHNlcmVtIGRhIGVtcHJlc2EuICovXG4gIGRyb3BwZWRKaWRzOiBudW1iZXI7XG4gIC8qKlxuICAgKiBgc3RhdHVzSmlkTGlzdGAgdmVpbyBwcmVlbmNoaWRvIG1hcyBORU5IVU0gSklEIHNvYnJldml2ZXU6IHB1YmxpY2FyIGFzc2ltXG4gICAqIGNhaXJpYSBubyBicm9hZGNhc3QgcGFyYSB0b2RhIGEgYmFzZSAoZmFpbC1vcGVuKSDigJQgbyBjaGFtYWRvciBkZXZlIG5lZ2FyLlxuICAgKi9cbiAgZW1wdHlUYXJnZXRMaXN0OiBib29sZWFuO1xufVxuXG4vKiogTm9ybWFsaXphIEpJRC90ZWxlZm9uZSBwYXJhIGTDrWdpdG9zIChtZXNtYSByZWdyYSBkbyBoYW5kbGVyKS4gKi9cbmNvbnN0IG5vcm1hbGl6ZVN0YXR1c0RpZ2l0cyA9ICh2YWx1ZTogdW5rbm93bik6IHN0cmluZyA9PiB7XG4gIGNvbnN0IHJhdyA9IFN0cmluZyh2YWx1ZSA/PyAnJyk7XG4gIHJldHVybiAocmF3LmluY2x1ZGVzKCdAJykgPyByYXcuc3BsaXQoJ0AnKVswXSA6IHJhdykucmVwbGFjZSgvXFxEL2csICcnKTtcbn07XG5cbi8qKlxuICogRmlsdHJhIG8gY29ycG8gZGUgYHNlbmQtc3RhdHVzYCBwZWxhIGFsbG93bGlzdCBlIHJlc3RyaW5nZSBgc3RhdHVzSmlkTGlzdGBcbiAqIGFvcyBjb250YXRvcyBkYSBlbXByZXNhIChgYWxsb3dlZEppZHNgLCBqw6EgZW0gZMOtZ2l0b3MpLlxuICovXG5leHBvcnQgZnVuY3Rpb24gc2FuaXRpemVTdGF0dXNQYXlsb2FkKFxuICBib2R5OiBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPixcbiAgYWxsb3dlZEppZHM6IFJlYWRvbmx5U2V0PHN0cmluZz4sXG4pOiBTdGF0dXNQYXlsb2FkU2FuaXRpemVSZXN1bHQge1xuICBjb25zdCBhbGxvd2VkID0gbmV3IFNldDxzdHJpbmc+KFNUQVRVU19BTExPV0VEX0ZJRUxEUyk7XG4gIGNvbnN0IHBheWxvYWQ6IFJlY29yZDxzdHJpbmcsIHVua25vd24+ID0ge307XG4gIGNvbnN0IGRyb3BwZWRGaWVsZHM6IHN0cmluZ1tdID0gW107XG5cbiAgZm9yIChjb25zdCBba2V5LCB2YWx1ZV0gb2YgT2JqZWN0LmVudHJpZXMoYm9keSkpIHtcbiAgICAvLyBNZXRhZGFkb3MgZG8gY29udHJhdG8gRTQ1OiBuw6NvIGZhemVtIHBhcnRlIGRvIGNvcnBvIGRvIHByb3ZlZG9yLlxuICAgIGlmIChrZXkgPT09ICdhY3Rpb24nIHx8IGtleSA9PT0gJ2luc3RhbmNlJyB8fCBrZXkgPT09ICdpbnN0YW5jZU5hbWUnKSBjb250aW51ZTtcbiAgICBpZiAoa2V5ID09PSAnc3RhdHVzSmlkTGlzdCcpIGNvbnRpbnVlOyAvLyB0cmF0YWRvIGFiYWl4b1xuICAgIGlmICghYWxsb3dlZC5oYXMoa2V5KSkge1xuICAgICAgZHJvcHBlZEZpZWxkcy5wdXNoKGtleSk7XG4gICAgICBjb250aW51ZTtcbiAgICB9XG4gICAgaWYgKGtleSA9PT0gJ2NvbnRlbnQnKSB7XG4gICAgICBpZiAodHlwZW9mIHZhbHVlICE9PSAnc3RyaW5nJykge1xuICAgICAgICBkcm9wcGVkRmllbGRzLnB1c2goa2V5KTtcbiAgICAgICAgY29udGludWU7XG4gICAgICB9XG4gICAgICBwYXlsb2FkLmNvbnRlbnQgPSB2YWx1ZS5zbGljZSgwLCBTVEFUVVNfQ09OVEVOVF9NQVhfTEVOR1RIKTtcbiAgICAgIGNvbnRpbnVlO1xuICAgIH1cbiAgICBpZiAodHlwZW9mIHZhbHVlID09PSAnc3RyaW5nJykge1xuICAgICAgcGF5bG9hZFtrZXldID0gdmFsdWU7XG4gICAgICBjb250aW51ZTtcbiAgICB9XG4gICAgZHJvcHBlZEZpZWxkcy5wdXNoKGtleSk7XG4gIH1cblxuICBsZXQgZHJvcHBlZEppZHMgPSAwO1xuICBsZXQgZW1wdHlUYXJnZXRMaXN0ID0gZmFsc2U7XG4gIGNvbnN0IHJhd0xpc3QgPSBib2R5LnN0YXR1c0ppZExpc3Q7XG4gIGlmIChBcnJheS5pc0FycmF5KHJhd0xpc3QpKSB7XG4gICAgY29uc3Qga2VwdDogc3RyaW5nW10gPSBbXTtcbiAgICBmb3IgKGNvbnN0IGVudHJ5IG9mIHJhd0xpc3QpIHtcbiAgICAgIGNvbnN0IGppZCA9IFN0cmluZyhlbnRyeSA/PyAnJykudHJpbSgpO1xuICAgICAgY29uc3QgZGlnaXRzID0gbm9ybWFsaXplU3RhdHVzRGlnaXRzKGppZCk7XG4gICAgICBpZiAoamlkICYmIGRpZ2l0cyAmJiBhbGxvd2VkSmlkcy5oYXMoZGlnaXRzKSkga2VwdC5wdXNoKGppZCk7XG4gICAgICBlbHNlIGRyb3BwZWRKaWRzICs9IDE7XG4gICAgfVxuICAgIGlmIChrZXB0Lmxlbmd0aCA+IDApIHBheWxvYWQuc3RhdHVzSmlkTGlzdCA9IGtlcHQ7XG4gICAgZWxzZSBpZiAocmF3TGlzdC5sZW5ndGggPiAwKSBlbXB0eVRhcmdldExpc3QgPSB0cnVlO1xuICB9IGVsc2UgaWYgKHJhd0xpc3QgIT09IHVuZGVmaW5lZCkge1xuICAgIGRyb3BwZWRGaWVsZHMucHVzaCgnc3RhdHVzSmlkTGlzdCcpO1xuICB9XG5cbiAgcmV0dXJuIHsgcGF5bG9hZCwgZHJvcHBlZEZpZWxkcywgZHJvcHBlZEppZHMsIGVtcHR5VGFyZ2V0TGlzdCB9O1xufVxuIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiJBQUFBOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Q0FpQ0MsR0FJRDs7Ozs7Q0FLQyxHQUNELE9BQU8sTUFBTSxrQkFBdUMsSUFBSSxJQUFJO0VBQzFELDRFQUE0RTtFQUM1RSwyRUFBMkU7RUFDM0UsZ0NBQWdDO0VBQ2hDO0VBQ0E7RUFDQTtFQUNBO0VBQ0EseUVBQXlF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
// denoCacheMetadata=2212561858407076709,340461275049993843