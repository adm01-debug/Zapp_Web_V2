import { assertEquals, assert } from "https://deno.land/std@0.168.0/testing/asserts.ts";
import { classifyEvolutionAction, decideControlAuthz, decideSendAuthz, decideMessageAuthorAuthz, extractTargetMessageExternalId, CONTROL_ACTIONS, MESSAGE_AUTHOR_ACTIONS, SEND_ACTIONS, READ_ACTIONS } from "../evolution-control-authz.ts";
// R2-API-001 (P1): a matriz de autorização das ações de controle Evolution.
// Antes da correção, `set-webhook`/`disconnect`/`update-privacy` etc. eram
// classificados como leitura (nenhum gate além do JWT global) — um `agent`
// autenticado disparava I/O no provedor sem papel nem escopo de conexão.
// A matriz é DENY BY DEFAULT: ação fora dos três conjuntos ⇒ 'control'.
Deno.test("classifyEvolutionAction - ações de controle exigem papel (RED→GREEN)", ()=>{
  // Cada ação citada no aceite do R2-API-001 é de controle.
  for (const action of [
    "set-webhook",
    "disconnect",
    "restart-instance",
    "update-privacy"
  ]){
    assertEquals(classifyEvolutionAction(action), "control", `${action} deve ser control`);
  }
  // Alterações de perfil/grupos também são controle.
  for (const action of [
    "update-profile-name",
    "update-profile-picture",
    "remove-profile-picture",
    "create-group",
    "update-participants",
    "leave-group"
  ]){
    assertEquals(classifyEvolutionAction(action), "control", `${action} deve ser control`);
  }
});
Deno.test("classifyEvolutionAction - pareamento e logout são control", ()=>{
  // 'connect' emite o QR (permite parear outro aparelho na instância) e, no
  // caminho de sessão órfã, recria a instância na GO — nunca livre para agente.
  // 'disconnect' é o logout da sessão.
  for (const action of [
    "connect",
    "disconnect"
  ]){
    assertEquals(classifyEvolutionAction(action), "control", `${action} deve ser control`);
    assert(CONTROL_ACTIONS.has(action), `${action} deve estar em CONTROL_ACTIONS`);
  }
});
Deno.test("P1-GO-5: editar/apagar mensagem é 'message' (autor ou admin/supervisor), não control", ()=>{
  for (const action of [
    "delete-message",
    "update-message",
    "edit-message",
    "delete-for-everyone"
  ]){
    assertEquals(classifyEvolutionAction(action), "message", `${action} deve ser message`);
    assert(MESSAGE_AUTHOR_ACTIONS.has(action));
    assert(!CONTROL_ACTIONS.has(action), `${action} saiu de CONTROL_ACTIONS`);
  }
});
Deno.test("P1-GO-5: extractTargetMessageExternalId lê messageId, id e key.id; rejeita lixo", ()=>{
  assertEquals(extractTargetMessageExternalId({
    messageId: "ABC"
  }), "ABC");
  assertEquals(extractTargetMessageExternalId({
    id: "XYZ"
  }), "XYZ");
  assertEquals(extractTargetMessageExternalId({
    key: {
      id: "K1",
      remoteJid: "x@s.whatsapp.net"
    }
  }), "K1");
  assertEquals(extractTargetMessageExternalId({
    messageId: "A",
    id: "A",
    key: {
      id: "A"
    }
  }), "A");
  assertEquals(extractTargetMessageExternalId({
    messageId: "",
    id: 123,
    key: {
      id: null
    }
  }), null);
  assertEquals(extractTargetMessageExternalId({
    id: " XYZ "
  }), null, "espaço vira id diferente no provedor: nega");
  assertEquals(extractTargetMessageExternalId({
    id: "x".repeat(513)
  }), null);
  assertEquals(extractTargetMessageExternalId({}), null);
});
Deno.test("P1-GO-5 (revisão): ids divergentes entre campos são negados — o id checado é o que sai", ()=>{
  // PoC do revisor: autoria checada em `messageId` e provedor recebendo `id`/`key.id`.
  assertEquals(extractTargetMessageExternalId({
    messageId: "OWN",
    id: "VICTIM"
  }), null);
  assertEquals(extractTargetMessageExternalId({
    messageId: "OWN",
    key: {
      id: "VICTIM"
    }
  }), null);
  assertEquals(extractTargetMessageExternalId({
    id: "OWN",
    key: {
      id: "VICTIM"
    }
  }), null);
  assertEquals(extractTargetMessageExternalId({
    messageId: "OWN",
    key: {
      id: "VICTIM"
    },
    id: "VICTIM"
  }), null);
  assertEquals(extractTargetMessageExternalId({
    messageId: "OWN",
    id: {
      $ne: null
    }
  }), null);
});
Deno.test("P1-GO-5: decideMessageAuthorAuthz — autor edita/apaga a própria; o resto é 403", ()=>{
  const own = {
    sender: "agent",
    agent_id: "p1",
    connection_instance: "main"
  };
  assert(decideMessageAuthorAuthz({
    isAdminOrSupervisor: false,
    callerProfileId: "p1",
    instance: "main",
    message: own
  }).allowed);
  // admin/supervisor mantém acesso total, mesmo sem linha
  assert(decideMessageAuthorAuthz({
    isAdminOrSupervisor: true,
    callerProfileId: null,
    instance: "main",
    message: null
  }).allowed);
  const negados = [
    {
      callerProfileId: "p2",
      instance: "main",
      message: own
    },
    {
      callerProfileId: "p1",
      instance: "main",
      message: {
        ...own,
        sender: "contact"
      }
    },
    {
      callerProfileId: "p1",
      instance: "outra",
      message: own
    },
    {
      callerProfileId: "p1",
      instance: "main",
      message: {
        ...own,
        connection_instance: null
      }
    },
    {
      callerProfileId: "p1",
      instance: "main",
      message: null
    },
    {
      callerProfileId: null,
      instance: "main",
      message: own
    }
  ];
  for (const caso of negados){
    const d = decideMessageAuthorAuthz({
      isAdminOrSupervisor: false,
      ...caso
    });
    assert(!d.allowed, JSON.stringify(caso));
    assertEquals(d.status, 403);
  }
});
Deno.test("classifyEvolutionAction - ação desconhecida cai em control (deny by default)", ()=>{
  // Qualquer ação fora dos três conjuntos — inclusive uma ação NOVA adicionada
  // ao handler e ainda não classificada — exige admin/supervisor.
  for (const action of [
    "acao-que-nao-existe",
    "delete-everything",
    "",
    "GET"
  ]){
    assertEquals(classifyEvolutionAction(action), "control", `${action} deve cair em control`);
  }
});
Deno.test("classifyEvolutionAction - envios diretos e mutações de conversa são send", ()=>{
  for (const action of [
    "send-text",
    "send-media",
    "send-audio",
    "send-ptv",
    "send-reaction",
    "send-chat-presence",
    "mark-read",
    "archive-chat"
  ]){
    assertEquals(classifyEvolutionAction(action), "send", `${action} deve ser send`);
  }
  assert(SEND_ACTIONS.has("send-text"));
  assert(SEND_ACTIONS.has("send-ptv"));
  assert(SEND_ACTIONS.has("mark-unread"), "mark-unread: mutação de UMA conversa, mesmo escopo do mark-read");
  assert(SEND_ACTIONS.has("send-template"), "send-template: envio com destinatário (gate de contato)");
  assert(SEND_ACTIONS.has("offer-call"), "offer-call: toque para um número (gate de contato)");
  assert(READ_ACTIONS.has("invite-info"), "invite-info: prévia de convite, leitura sem configuração");
});
Deno.test("R2EXT-STATUS: send-status é controle (não tem contato-alvo para gate por visibilidade)", ()=>{
  // O status vai para toda a base da conexão: não há contato-alvo. Enquanto
  // estava em `send`, o envio de não-admin era negado por falta de alvo (efeito
  // colateral) — como control, a exigência de admin/supervisor é explícita.
  assertEquals(classifyEvolutionAction("send-status"), "control");
  assert(CONTROL_ACTIONS.has("send-status"));
  assert(!SEND_ACTIONS.has("send-status"));
});
Deno.test("classifyEvolutionAction - leituras não sensíveis seguem liberadas a autenticados", ()=>{
  for (const action of [
    "status",
    "list-instances",
    "instance-info",
    "check-numbers",
    "list-groups",
    "group-info",
    "group-participants",
    "group-invite-code"
  ]){
    assertEquals(classifyEvolutionAction(action), "read", `${action} deve ser read`);
    assert(READ_ACTIONS.has(action), `${action} deve estar em READ_ACTIONS`);
  }
});
Deno.test("E023: find-status-messages é read e exige número + contato visível", ()=>{
  // Deixou de ser control: o handler agora exige `number` e recorta a carteira
  // do usuário (contacts + is_contact_visible_to_user), então agente vê o
  // status só dos próprios contatos em vez de 403 para todo mundo.
  assertEquals(classifyEvolutionAction("find-status-messages"), "read");
  assert(READ_ACTIONS.has("find-status-messages"));
  assert(!CONTROL_ACTIONS.has("find-status-messages"));
});
Deno.test("R2EXT-AGENDA: leitura instance-wide e configuração do provedor exigem control", ()=>{
  // find-contacts/find-messages devolvem a instância inteira (sem alvo de
  // conversa para gate por visibilidade) e as demais expõem configuração ou
  // credencial do provedor: todas restritas a admin/supervisor.
  // (SL-075 removeu integrações e rotas legadas do handler.)
  const movedToControl = [
    "find-contacts",
    "find-messages",
    "get-settings",
    "set-settings",
    "get-webhook",
    "set-presence",
    "toggle-ephemeral",
    "find-chats",
    "create-template",
    "find-templates",
    "delete-template",
    "get-catalog",
    "get-collections",
    "get-media-base64",
    "fetch-profile",
    "fetch-profile-picture",
    "fetch-business-profile",
    "find-labels"
  ];
  for (const action of movedToControl){
    assertEquals(classifyEvolutionAction(action), "control", `${action} deve ser control`);
    assert(CONTROL_ACTIONS.has(action), `${action} deve estar em CONTROL_ACTIONS`);
    assert(!READ_ACTIONS.has(action), `${action} não pode continuar em READ_ACTIONS`);
  }
});
Deno.test("decideControlAuthz - admin/supervisor conserva a operação", ()=>{
  const d = decideControlAuthz(true);
  assert(d.allowed, "admin/supervisor deve passar");
});
Deno.test("decideControlAuthz - agente sem papel recebe 403", ()=>{
  const d = decideControlAuthz(false);
  assert(!d.allowed);
  assertEquals(d.status, 403);
  assertEquals(typeof d.message, "string");
});
Deno.test("decideSendAuthz - admin passa; agente exige contato visível", ()=>{
  assert(decideSendAuthz({
    isAdminOrSupervisor: true,
    contactVisible: false
  }).allowed);
  assert(decideSendAuthz({
    isAdminOrSupervisor: false,
    contactVisible: true
  }).allowed);
  const denied = decideSendAuthz({
    isAdminOrSupervisor: false,
    contactVisible: false
  });
  assert(!denied.allowed);
  assertEquals(denied.status, 403);
});
Deno.test("matriz é exaustiva: toda ação do handler está em exatamente um conjunto", async ()=>{
  // Extrai todos os `if (action === '...')` do handler real — a matriz deve ser
  // uma bijecção com esse conjunto: nenhuma ação sem classificação (cairia em
  // control por padrão, mas a classificação explícita é o contrato) e nenhum
  // item morto nos conjuntos.
  const handlerSource = await Deno.readTextFile(new URL("../../evolution-api/index.ts", import.meta.url));
  const handlerActions = new Set([
    ...handlerSource.matchAll(/action === '([^']+)'/g)
  ].map((m)=>m[1]));
  assert(handlerActions.size > 50, `sanidade: handler deve ter >50 ações (achou ${handlerActions.size})`);
  const sets = {
    CONTROL_ACTIONS,
    MESSAGE_AUTHOR_ACTIONS,
    SEND_ACTIONS,
    READ_ACTIONS
  };
  for (const [name, set] of Object.entries(sets)){
    for (const action of set){
      assert(handlerActions.has(action), `${name} contém '${action}' que não existe no handler`);
    }
  }
  for (const action of handlerActions){
    const membership = Object.values(sets).filter((s)=>s.has(action)).length;
    assertEquals(membership, 1, `'${action}' deve estar em exatamente um dos quatro conjuntos`);
  }
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbImZpbGU6Ly8vaG9tZS9qb2FxdWltX2F0YWlkZXMvcHJvamV0b3MvX3dvcmt0cmVlcy9aYXBwX1dlYl9WMi9lMDIzLWV2b2x1dGlvbi1zY29wZS9zdXBhYmFzZS9mdW5jdGlvbnMvX3NoYXJlZC9fX3Rlc3RzX18vZXZvbHV0aW9uLWNvbnRyb2wtYXV0aHoudGVzdC50cyJdLCJzb3VyY2VzQ29udGVudCI6WyJpbXBvcnQgeyBhc3NlcnRFcXVhbHMsIGFzc2VydCB9IGZyb20gXCJodHRwczovL2Rlbm8ubGFuZC9zdGRAMC4xNjguMC90ZXN0aW5nL2Fzc2VydHMudHNcIjtcbmltcG9ydCB7XG4gIGNsYXNzaWZ5RXZvbHV0aW9uQWN0aW9uLFxuICBkZWNpZGVDb250cm9sQXV0aHosXG4gIGRlY2lkZVNlbmRBdXRoeixcbiAgZGVjaWRlTWVzc2FnZUF1dGhvckF1dGh6LFxuICBleHRyYWN0VGFyZ2V0TWVzc2FnZUV4dGVybmFsSWQsXG4gIENPTlRST0xfQUNUSU9OUyxcbiAgTUVTU0FHRV9BVVRIT1JfQUNUSU9OUyxcbiAgU0VORF9BQ1RJT05TLFxuICBSRUFEX0FDVElPTlMsXG59IGZyb20gXCIuLi9ldm9sdXRpb24tY29udHJvbC1hdXRoei50c1wiO1xuXG4vLyBSMi1BUEktMDAxIChQMSk6IGEgbWF0cml6IGRlIGF1dG9yaXphw6fDo28gZGFzIGHDp8O1ZXMgZGUgY29udHJvbGUgRXZvbHV0aW9uLlxuLy8gQW50ZXMgZGEgY29ycmXDp8OjbywgYHNldC13ZWJob29rYC9gZGlzY29ubmVjdGAvYHVwZGF0ZS1wcml2YWN5YCBldGMuIGVyYW1cbi8vIGNsYXNzaWZpY2Fkb3MgY29tbyBsZWl0dXJhIChuZW5odW0gZ2F0ZSBhbMOpbSBkbyBKV1QgZ2xvYmFsKSDigJQgdW0gYGFnZW50YFxuLy8gYXV0ZW50aWNhZG8gZGlzcGFyYXZhIEkvTyBubyBwcm92ZWRvciBzZW0gcGFwZWwgbmVtIGVzY29wbyBkZSBjb25leMOjby5cbi8vIEEgbWF0cml6IMOpIERFTlkgQlkgREVGQVVMVDogYcOnw6NvIGZvcmEgZG9zIHRyw6pzIGNvbmp1bnRvcyDih5IgJ2NvbnRyb2wnLlxuXG5EZW5vLnRlc3QoXCJjbGFzc2lmeUV2b2x1dGlvbkFjdGlvbiAtIGHDp8O1ZXMgZGUgY29udHJvbGUgZXhpZ2VtIHBhcGVsIChSRUTihpJHUkVFTilcIiwgKCkgPT4ge1xuICAvLyBDYWRhIGHDp8OjbyBjaXRhZGEgbm8gYWNlaXRlIGRvIFIyLUFQSS0wMDEgw6kgZGUgY29udHJvbGUuXG4gIGZvciAoY29uc3QgYWN0aW9uIG9mIFtcInNldC13ZWJob29rXCIsIFwiZGlzY29ubmVjdFwiLCBcInJlc3RhcnQtaW5zdGFuY2VcIiwgXCJ1cGRhdGUtcHJpdmFjeVwiXSkge1xuICAgIGFzc2VydEVxdWFscyhjbGFzc2lmeUV2b2x1dGlvbkFjdGlvbihhY3Rpb24pLCBcImNvbnRyb2xcIiwgYCR7YWN0aW9ufSBkZXZlIHNlciBjb250cm9sYCk7XG4gIH1cbiAgLy8gQWx0ZXJhw6fDtWVzIGRlIHBlcmZpbC9ncnVwb3MgdGFtYsOpbSBzw6NvIGNvbnRyb2xlLlxuICBmb3IgKGNvbnN0IGFjdGlvbiBvZiBbXG4gICAgXCJ1cGRhdGUtcHJvZmlsZS1uYW1lXCIsIFwidXBkYXRlLXByb2ZpbGUtcGljdHVyZVwiLCBcInJlbW92ZS1wcm9maWxlLXBpY3R1cmVcIixcbiAgICBcImNyZWF0ZS1ncm91cFwiLCBcInVwZGF0ZS1wYXJ0aWNpcGFudHNcIiwgXCJsZWF2ZS1ncm91cFwiLFxuICBdKSB7XG4gICAgYXNzZXJ0RXF1YWxzKGNsYXNzaWZ5RXZvbHV0aW9uQWN0aW9uKGFjdGlvbiksIFwiY29udHJvbFwiLCBgJHthY3Rpb259IGRldmUgc2VyIGNvbnRyb2xgKTtcbiAgfVxufSk7XG5cbkRlbm8udGVzdChcImNsYXNzaWZ5RXZvbHV0aW9uQWN0aW9uIC0gcGFyZWFtZW50byBlIGxvZ291dCBzw6NvIGNvbnRyb2xcIiwgKCkgPT4ge1xuICAvLyAnY29ubmVjdCcgZW1pdGUgbyBRUiAocGVybWl0ZSBwYXJlYXIgb3V0cm8gYXBhcmVsaG8gbmEgaW5zdMOibmNpYSkgZSwgbm9cbiAgLy8gY2FtaW5obyBkZSBzZXNzw6NvIMOzcmbDoywgcmVjcmlhIGEgaW5zdMOibmNpYSBuYSBHTyDigJQgbnVuY2EgbGl2cmUgcGFyYSBhZ2VudGUuXG4gIC8vICdkaXNjb25uZWN0JyDDqSBvIGxvZ291dCBkYSBzZXNzw6NvLlxuICBmb3IgKGNvbnN0IGFjdGlvbiBvZiBbXCJjb25uZWN0XCIsIFwiZGlzY29ubmVjdFwiXSkge1xuICAgIGFzc2VydEVxdWFscyhjbGFzc2lmeUV2b2x1dGlvbkFjdGlvbihhY3Rpb24pLCBcImNvbnRyb2xcIiwgYCR7YWN0aW9ufSBkZXZlIHNlciBjb250cm9sYCk7XG4gICAgYXNzZXJ0KENPTlRST0xfQUNUSU9OUy5oYXMoYWN0aW9uKSwgYCR7YWN0aW9ufSBkZXZlIGVzdGFyIGVtIENPTlRST0xfQUNUSU9OU2ApO1xuICB9XG59KTtcblxuRGVuby50ZXN0KFwiUDEtR08tNTogZWRpdGFyL2FwYWdhciBtZW5zYWdlbSDDqSAnbWVzc2FnZScgKGF1dG9yIG91IGFkbWluL3N1cGVydmlzb3IpLCBuw6NvIGNvbnRyb2xcIiwgKCkgPT4ge1xuICBmb3IgKGNvbnN0IGFjdGlvbiBvZiBbXCJkZWxldGUtbWVzc2FnZVwiLCBcInVwZGF0ZS1tZXNzYWdlXCIsIFwiZWRpdC1tZXNzYWdlXCIsIFwiZGVsZXRlLWZvci1ldmVyeW9uZVwiXSkge1xuICAgIGFzc2VydEVxdWFscyhjbGFzc2lmeUV2b2x1dGlvbkFjdGlvbihhY3Rpb24pLCBcIm1lc3NhZ2VcIiwgYCR7YWN0aW9ufSBkZXZlIHNlciBtZXNzYWdlYCk7XG4gICAgYXNzZXJ0KE1FU1NBR0VfQVVUSE9SX0FDVElPTlMuaGFzKGFjdGlvbikpO1xuICAgIGFzc2VydCghQ09OVFJPTF9BQ1RJT05TLmhhcyhhY3Rpb24pLCBgJHthY3Rpb259IHNhaXUgZGUgQ09OVFJPTF9BQ1RJT05TYCk7XG4gIH1cbn0pO1xuXG5EZW5vLnRlc3QoXCJQMS1HTy01OiBleHRyYWN0VGFyZ2V0TWVzc2FnZUV4dGVybmFsSWQgbMOqIG1lc3NhZ2VJZCwgaWQgZSBrZXkuaWQ7IHJlamVpdGEgbGl4b1wiLCAoKSA9PiB7XG4gIGFzc2VydEVxdWFscyhleHRyYWN0VGFyZ2V0TWVzc2FnZUV4dGVybmFsSWQoeyBtZXNzYWdlSWQ6IFwiQUJDXCIgfSksIFwiQUJDXCIpO1xuICBhc3NlcnRFcXVhbHMoZXh0cmFjdFRhcmdldE1lc3NhZ2VFeHRlcm5hbElkKHsgaWQ6IFwiWFlaXCIgfSksIFwiWFlaXCIpO1xuICBhc3NlcnRFcXVhbHMoZXh0cmFjdFRhcmdldE1lc3NhZ2VFeHRlcm5hbElkKHsga2V5OiB7IGlkOiBcIksxXCIsIHJlbW90ZUppZDogXCJ4QHMud2hhdHNhcHAubmV0XCIgfSB9KSwgXCJLMVwiKTtcbiAgYXNzZXJ0RXF1YWxzKGV4dHJhY3RUYXJnZXRNZXNzYWdlRXh0ZXJuYWxJZCh7IG1lc3NhZ2VJZDogXCJBXCIsIGlkOiBcIkFcIiwga2V5OiB7IGlkOiBcIkFcIiB9IH0pLCBcIkFcIik7XG4gIGFzc2VydEVxdWFscyhleHRyYWN0VGFyZ2V0TWVzc2FnZUV4dGVybmFsSWQoeyBtZXNzYWdlSWQ6IFwiXCIsIGlkOiAxMjMsIGtleTogeyBpZDogbnVsbCB9IH0pLCBudWxsKTtcbiAgYXNzZXJ0RXF1YWxzKGV4dHJhY3RUYXJnZXRNZXNzYWdlRXh0ZXJuYWxJZCh7IGlkOiBcIiBYWVogXCIgfSksIG51bGwsIFwiZXNwYcOnbyB2aXJhIGlkIGRpZmVyZW50ZSBubyBwcm92ZWRvcjogbmVnYVwiKTtcbiAgYXNzZXJ0RXF1YWxzKGV4dHJhY3RUYXJnZXRNZXNzYWdlRXh0ZXJuYWxJZCh7IGlkOiBcInhcIi5yZXBlYXQoNTEzKSB9KSwgbnVsbCk7XG4gIGFzc2VydEVxdWFscyhleHRyYWN0VGFyZ2V0TWVzc2FnZUV4dGVybmFsSWQoe30pLCBudWxsKTtcbn0pO1xuXG5EZW5vLnRlc3QoXCJQMS1HTy01IChyZXZpc8Ojbyk6IGlkcyBkaXZlcmdlbnRlcyBlbnRyZSBjYW1wb3Mgc8OjbyBuZWdhZG9zIOKAlCBvIGlkIGNoZWNhZG8gw6kgbyBxdWUgc2FpXCIsICgpID0+IHtcbiAgLy8gUG9DIGRvIHJldmlzb3I6IGF1dG9yaWEgY2hlY2FkYSBlbSBgbWVzc2FnZUlkYCBlIHByb3ZlZG9yIHJlY2ViZW5kbyBgaWRgL2BrZXkuaWRgLlxuICBhc3NlcnRFcXVhbHMoZXh0cmFjdFRhcmdldE1lc3NhZ2VFeHRlcm5hbElkKHsgbWVzc2FnZUlkOiBcIk9XTlwiLCBpZDogXCJWSUNUSU1cIiB9KSwgbnVsbCk7XG4gIGFzc2VydEVxdWFscyhleHRyYWN0VGFyZ2V0TWVzc2FnZUV4dGVybmFsSWQoeyBtZXNzYWdlSWQ6IFwiT1dOXCIsIGtleTogeyBpZDogXCJWSUNUSU1cIiB9IH0pLCBudWxsKTtcbiAgYXNzZXJ0RXF1YWxzKGV4dHJhY3RUYXJnZXRNZXNzYWdlRXh0ZXJuYWxJZCh7IGlkOiBcIk9XTlwiLCBrZXk6IHsgaWQ6IFwiVklDVElNXCIgfSB9KSwgbnVsbCk7XG4gIGFzc2VydEVxdWFscyhleHRyYWN0VGFyZ2V0TWVzc2FnZUV4dGVybmFsSWQoeyBtZXNzYWdlSWQ6IFwiT1dOXCIsIGtleTogeyBpZDogXCJWSUNUSU1cIiB9LCBpZDogXCJWSUNUSU1cIiB9KSwgbnVsbCk7XG4gIGFzc2VydEVxdWFscyhleHRyYWN0VGFyZ2V0TWVzc2FnZUV4dGVybmFsSWQoeyBtZXNzYWdlSWQ6IFwiT1dOXCIsIGlkOiB7ICRuZTogbnVsbCB9IH0pLCBudWxsKTtcbn0pO1xuXG5EZW5vLnRlc3QoXCJQMS1HTy01OiBkZWNpZGVNZXNzYWdlQXV0aG9yQXV0aHog4oCUIGF1dG9yIGVkaXRhL2FwYWdhIGEgcHLDs3ByaWE7IG8gcmVzdG8gw6kgNDAzXCIsICgpID0+IHtcbiAgY29uc3Qgb3duID0geyBzZW5kZXI6IFwiYWdlbnRcIiwgYWdlbnRfaWQ6IFwicDFcIiwgY29ubmVjdGlvbl9pbnN0YW5jZTogXCJtYWluXCIgfTtcbiAgYXNzZXJ0KGRlY2lkZU1lc3NhZ2VBdXRob3JBdXRoeih7IGlzQWRtaW5PclN1cGVydmlzb3I6IGZhbHNlLCBjYWxsZXJQcm9maWxlSWQ6IFwicDFcIiwgaW5zdGFuY2U6IFwibWFpblwiLCBtZXNzYWdlOiBvd24gfSkuYWxsb3dlZCk7XG4gIC8vIGFkbWluL3N1cGVydmlzb3IgbWFudMOpbSBhY2Vzc28gdG90YWwsIG1lc21vIHNlbSBsaW5oYVxuICBhc3NlcnQoZGVjaWRlTWVzc2FnZUF1dGhvckF1dGh6KHsgaXNBZG1pbk9yU3VwZXJ2aXNvcjogdHJ1ZSwgY2FsbGVyUHJvZmlsZUlkOiBudWxsLCBpbnN0YW5jZTogXCJtYWluXCIsIG1lc3NhZ2U6IG51bGwgfSkuYWxsb3dlZCk7XG4gIGNvbnN0IG5lZ2Fkb3MgPSBbXG4gICAgeyBjYWxsZXJQcm9maWxlSWQ6IFwicDJcIiwgaW5zdGFuY2U6IFwibWFpblwiLCBtZXNzYWdlOiBvd24gfSwgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIC8vIG91dHJvIGF1dG9yXG4gICAgeyBjYWxsZXJQcm9maWxlSWQ6IFwicDFcIiwgaW5zdGFuY2U6IFwibWFpblwiLCBtZXNzYWdlOiB7IC4uLm93biwgc2VuZGVyOiBcImNvbnRhY3RcIiB9IH0sICAgICAgICAgLy8gbWVuc2FnZW0gZG8gY2xpZW50ZVxuICAgIHsgY2FsbGVyUHJvZmlsZUlkOiBcInAxXCIsIGluc3RhbmNlOiBcIm91dHJhXCIsIG1lc3NhZ2U6IG93biB9LCAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAvLyBvdXRyYSBpbnN0w6JuY2lhXG4gICAgeyBjYWxsZXJQcm9maWxlSWQ6IFwicDFcIiwgaW5zdGFuY2U6IFwibWFpblwiLCBtZXNzYWdlOiB7IC4uLm93biwgY29ubmVjdGlvbl9pbnN0YW5jZTogbnVsbCB9IH0sICAvLyBzZW0gY29uZXjDo29cbiAgICB7IGNhbGxlclByb2ZpbGVJZDogXCJwMVwiLCBpbnN0YW5jZTogXCJtYWluXCIsIG1lc3NhZ2U6IG51bGwgfSwgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgLy8gaWQgaW5leGlzdGVudGVcbiAgICB7IGNhbGxlclByb2ZpbGVJZDogbnVsbCwgaW5zdGFuY2U6IFwibWFpblwiLCBtZXNzYWdlOiBvd24gfSwgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIC8vIHNlbSBwZXJmaWxcbiAgXTtcbiAgZm9yIChjb25zdCBjYXNvIG9mIG5lZ2Fkb3MpIHtcbiAgICBjb25zdCBkID0gZGVjaWRlTWVzc2FnZUF1dGhvckF1dGh6KHsgaXNBZG1pbk9yU3VwZXJ2aXNvcjogZmFsc2UsIC4uLmNhc28gfSk7XG4gICAgYXNzZXJ0KCFkLmFsbG93ZWQsIEpTT04uc3RyaW5naWZ5KGNhc28pKTtcbiAgICBhc3NlcnRFcXVhbHMoZC5zdGF0dXMsIDQwMyk7XG4gIH1cbn0pO1xuXG5EZW5vLnRlc3QoXCJjbGFzc2lmeUV2b2x1dGlvbkFjdGlvbiAtIGHDp8OjbyBkZXNjb25oZWNpZGEgY2FpIGVtIGNvbnRyb2wgKGRlbnkgYnkgZGVmYXVsdClcIiwgKCkgPT4ge1xuICAvLyBRdWFscXVlciBhw6fDo28gZm9yYSBkb3MgdHLDqnMgY29uanVudG9zIOKAlCBpbmNsdXNpdmUgdW1hIGHDp8OjbyBOT1ZBIGFkaWNpb25hZGFcbiAgLy8gYW8gaGFuZGxlciBlIGFpbmRhIG7Do28gY2xhc3NpZmljYWRhIOKAlCBleGlnZSBhZG1pbi9zdXBlcnZpc29yLlxuICBmb3IgKGNvbnN0IGFjdGlvbiBvZiBbXCJhY2FvLXF1ZS1uYW8tZXhpc3RlXCIsIFwiZGVsZXRlLWV2ZXJ5dGhpbmdcIiwgXCJcIiwgXCJHRVRcIl0pIHtcbiAgICBhc3NlcnRFcXVhbHMoY2xhc3NpZnlFdm9sdXRpb25BY3Rpb24oYWN0aW9uKSwgXCJjb250cm9sXCIsIGAke2FjdGlvbn0gZGV2ZSBjYWlyIGVtIGNvbnRyb2xgKTtcbiAgfVxufSk7XG5cbkRlbm8udGVzdChcImNsYXNzaWZ5RXZvbHV0aW9uQWN0aW9uIC0gZW52aW9zIGRpcmV0b3MgZSBtdXRhw6fDtWVzIGRlIGNvbnZlcnNhIHPDo28gc2VuZFwiLCAoKSA9PiB7XG4gIGZvciAoY29uc3QgYWN0aW9uIG9mIFtcbiAgICBcInNlbmQtdGV4dFwiLCBcInNlbmQtbWVkaWFcIiwgXCJzZW5kLWF1ZGlvXCIsIFwic2VuZC1wdHZcIixcbiAgICBcInNlbmQtcmVhY3Rpb25cIiwgXCJzZW5kLWNoYXQtcHJlc2VuY2VcIixcbiAgICBcIm1hcmstcmVhZFwiLCBcImFyY2hpdmUtY2hhdFwiLFxuICBdKSB7XG4gICAgYXNzZXJ0RXF1YWxzKGNsYXNzaWZ5RXZvbHV0aW9uQWN0aW9uKGFjdGlvbiksIFwic2VuZFwiLCBgJHthY3Rpb259IGRldmUgc2VyIHNlbmRgKTtcbiAgfVxuICBhc3NlcnQoU0VORF9BQ1RJT05TLmhhcyhcInNlbmQtdGV4dFwiKSk7XG4gIGFzc2VydChTRU5EX0FDVElPTlMuaGFzKFwic2VuZC1wdHZcIikpO1xuICBhc3NlcnQoU0VORF9BQ1RJT05TLmhhcyhcIm1hcmstdW5yZWFkXCIpLCBcIm1hcmstdW5yZWFkOiBtdXRhw6fDo28gZGUgVU1BIGNvbnZlcnNhLCBtZXNtbyBlc2NvcG8gZG8gbWFyay1yZWFkXCIpO1xuICBhc3NlcnQoU0VORF9BQ1RJT05TLmhhcyhcInNlbmQtdGVtcGxhdGVcIiksIFwic2VuZC10ZW1wbGF0ZTogZW52aW8gY29tIGRlc3RpbmF0w6FyaW8gKGdhdGUgZGUgY29udGF0bylcIik7XG4gIGFzc2VydChTRU5EX0FDVElPTlMuaGFzKFwib2ZmZXItY2FsbFwiKSwgXCJvZmZlci1jYWxsOiB0b3F1ZSBwYXJhIHVtIG7Dum1lcm8gKGdhdGUgZGUgY29udGF0bylcIik7XG4gIGFzc2VydChSRUFEX0FDVElPTlMuaGFzKFwiaW52aXRlLWluZm9cIiksIFwiaW52aXRlLWluZm86IHByw6l2aWEgZGUgY29udml0ZSwgbGVpdHVyYSBzZW0gY29uZmlndXJhw6fDo29cIik7XG59KTtcblxuRGVuby50ZXN0KFwiUjJFWFQtU1RBVFVTOiBzZW5kLXN0YXR1cyDDqSBjb250cm9sZSAobsOjbyB0ZW0gY29udGF0by1hbHZvIHBhcmEgZ2F0ZSBwb3IgdmlzaWJpbGlkYWRlKVwiLCAoKSA9PiB7XG4gIC8vIE8gc3RhdHVzIHZhaSBwYXJhIHRvZGEgYSBiYXNlIGRhIGNvbmV4w6NvOiBuw6NvIGjDoSBjb250YXRvLWFsdm8uIEVucXVhbnRvXG4gIC8vIGVzdGF2YSBlbSBgc2VuZGAsIG8gZW52aW8gZGUgbsOjby1hZG1pbiBlcmEgbmVnYWRvIHBvciBmYWx0YSBkZSBhbHZvIChlZmVpdG9cbiAgLy8gY29sYXRlcmFsKSDigJQgY29tbyBjb250cm9sLCBhIGV4aWfDqm5jaWEgZGUgYWRtaW4vc3VwZXJ2aXNvciDDqSBleHBsw61jaXRhLlxuICBhc3NlcnRFcXVhbHMoY2xhc3NpZnlFdm9sdXRpb25BY3Rpb24oXCJzZW5kLXN0YXR1c1wiKSwgXCJjb250cm9sXCIpO1xuICBhc3NlcnQoQ09OVFJPTF9BQ1RJT05TLmhhcyhcInNlbmQtc3RhdHVzXCIpKTtcbiAgYXNzZXJ0KCFTRU5EX0FDVElPTlMuaGFzKFwic2VuZC1zdGF0dXNcIikpO1xufSk7XG5cbkRlbm8udGVzdChcImNsYXNzaWZ5RXZvbHV0aW9uQWN0aW9uIC0gbGVpdHVyYXMgbsOjbyBzZW5zw612ZWlzIHNlZ3VlbSBsaWJlcmFkYXMgYSBhdXRlbnRpY2Fkb3NcIiwgKCkgPT4ge1xuICBmb3IgKGNvbnN0IGFjdGlvbiBvZiBbXG4gICAgXCJzdGF0dXNcIiwgXCJsaXN0LWluc3RhbmNlc1wiLCBcImluc3RhbmNlLWluZm9cIixcbiAgICBcImNoZWNrLW51bWJlcnNcIixcbiAgICBcImxpc3QtZ3JvdXBzXCIsIFwiZ3JvdXAtaW5mb1wiLCBcImdyb3VwLXBhcnRpY2lwYW50c1wiLCBcImdyb3VwLWludml0ZS1jb2RlXCIsXG4gIF0pIHtcbiAgICBhc3NlcnRFcXVhbHMoY2xhc3NpZnlFdm9sdXRpb25BY3Rpb24oYWN0aW9uKSwgXCJyZWFkXCIsIGAke2FjdGlvbn0gZGV2ZSBzZXIgcmVhZGApO1xuICAgIGFzc2VydChSRUFEX0FDVElPTlMuaGFzKGFjdGlvbiksIGAke2FjdGlvbn0gZGV2ZSBlc3RhciBlbSBSRUFEX0FDVElPTlNgKTtcbiAgfVxufSk7XG5cbkRlbm8udGVzdChcIkUwMjM6IGZpbmQtc3RhdHVzLW1lc3NhZ2VzIMOpIHJlYWQgZSBleGlnZSBuw7ptZXJvICsgY29udGF0byB2aXPDrXZlbFwiLCAoKSA9PiB7XG4gIC8vIERlaXhvdSBkZSBzZXIgY29udHJvbDogbyBoYW5kbGVyIGFnb3JhIGV4aWdlIGBudW1iZXJgIGUgcmVjb3J0YSBhIGNhcnRlaXJhXG4gIC8vIGRvIHVzdcOhcmlvIChjb250YWN0cyArIGlzX2NvbnRhY3RfdmlzaWJsZV90b191c2VyKSwgZW50w6NvIGFnZW50ZSB2w6ogb1xuICAvLyBzdGF0dXMgc8OzIGRvcyBwcsOzcHJpb3MgY29udGF0b3MgZW0gdmV6IGRlIDQwMyBwYXJhIHRvZG8gbXVuZG8uXG4gIGFzc2VydEVxdWFscyhjbGFzc2lmeUV2b2x1dGlvbkFjdGlvbihcImZpbmQtc3RhdHVzLW1lc3NhZ2VzXCIpLCBcInJlYWRcIik7XG4gIGFzc2VydChSRUFEX0FDVElPTlMuaGFzKFwiZmluZC1zdGF0dXMtbWVzc2FnZXNcIikpO1xuICBhc3NlcnQoIUNPTlRST0xfQUNUSU9OUy5oYXMoXCJmaW5kLXN0YXR1cy1tZXNzYWdlc1wiKSk7XG59KTtcblxuRGVuby50ZXN0KFwiUjJFWFQtQUdFTkRBOiBsZWl0dXJhIGluc3RhbmNlLXdpZGUgZSBjb25maWd1cmHDp8OjbyBkbyBwcm92ZWRvciBleGlnZW0gY29udHJvbFwiLCAoKSA9PiB7XG4gIC8vIGZpbmQtY29udGFjdHMvZmluZC1tZXNzYWdlcyBkZXZvbHZlbSBhIGluc3TDom5jaWEgaW50ZWlyYSAoc2VtIGFsdm8gZGVcbiAgLy8gY29udmVyc2EgcGFyYSBnYXRlIHBvciB2aXNpYmlsaWRhZGUpIGUgYXMgZGVtYWlzIGV4cMO1ZW0gY29uZmlndXJhw6fDo28gb3VcbiAgLy8gY3JlZGVuY2lhbCBkbyBwcm92ZWRvcjogdG9kYXMgcmVzdHJpdGFzIGEgYWRtaW4vc3VwZXJ2aXNvci5cbiAgLy8gKFNMLTA3NSByZW1vdmV1IGludGVncmHDp8O1ZXMgZSByb3RhcyBsZWdhZGFzIGRvIGhhbmRsZXIuKVxuICBjb25zdCBtb3ZlZFRvQ29udHJvbCA9IFtcbiAgICBcImZpbmQtY29udGFjdHNcIiwgXCJmaW5kLW1lc3NhZ2VzXCIsXG4gICAgXCJnZXQtc2V0dGluZ3NcIiwgXCJzZXQtc2V0dGluZ3NcIiwgXCJnZXQtd2ViaG9va1wiLCBcInNldC1wcmVzZW5jZVwiLCBcInRvZ2dsZS1lcGhlbWVyYWxcIixcbiAgICBcImZpbmQtY2hhdHNcIiwgXCJjcmVhdGUtdGVtcGxhdGVcIiwgXCJmaW5kLXRlbXBsYXRlc1wiLCBcImRlbGV0ZS10ZW1wbGF0ZVwiLCBcImdldC1jYXRhbG9nXCIsIFwiZ2V0LWNvbGxlY3Rpb25zXCIsXG4gICAgXCJnZXQtbWVkaWEtYmFzZTY0XCIsXG4gICAgXCJmZXRjaC1wcm9maWxlXCIsIFwiZmV0Y2gtcHJvZmlsZS1waWN0dXJlXCIsIFwiZmV0Y2gtYnVzaW5lc3MtcHJvZmlsZVwiLFxuICAgIFwiZmluZC1sYWJlbHNcIixcbiAgXTtcbiAgZm9yIChjb25zdCBhY3Rpb24gb2YgbW92ZWRUb0NvbnRyb2wpIHtcbiAgICBhc3NlcnRFcXVhbHMoY2xhc3NpZnlFdm9sdXRpb25BY3Rpb24oYWN0aW9uKSwgXCJjb250cm9sXCIsIGAke2FjdGlvbn0gZGV2ZSBzZXIgY29udHJvbGApO1xuICAgIGFzc2VydChDT05UUk9MX0FDVElPTlMuaGFzKGFjdGlvbiksIGAke2FjdGlvbn0gZGV2ZSBlc3RhciBlbSBDT05UUk9MX0FDVElPTlNgKTtcbiAgICBhc3NlcnQoIVJFQURfQUNUSU9OUy5oYXMoYWN0aW9uKSwgYCR7YWN0aW9ufSBuw6NvIHBvZGUgY29udGludWFyIGVtIFJFQURfQUNUSU9OU2ApO1xuICB9XG59KTtcblxuRGVuby50ZXN0KFwiZGVjaWRlQ29udHJvbEF1dGh6IC0gYWRtaW4vc3VwZXJ2aXNvciBjb25zZXJ2YSBhIG9wZXJhw6fDo29cIiwgKCkgPT4ge1xuICBjb25zdCBkID0gZGVjaWRlQ29udHJvbEF1dGh6KHRydWUpO1xuICBhc3NlcnQoZC5hbGxvd2VkLCBcImFkbWluL3N1cGVydmlzb3IgZGV2ZSBwYXNzYXJcIik7XG59KTtcblxuRGVuby50ZXN0KFwiZGVjaWRlQ29udHJvbEF1dGh6IC0gYWdlbnRlIHNlbSBwYXBlbCByZWNlYmUgNDAzXCIsICgpID0+IHtcbiAgY29uc3QgZCA9IGRlY2lkZUNvbnRyb2xBdXRoeihmYWxzZSk7XG4gIGFzc2VydCghZC5hbGxvd2VkKTtcbiAgYXNzZXJ0RXF1YWxzKGQuc3RhdHVzLCA0MDMpO1xuICBhc3NlcnRFcXVhbHModHlwZW9mIGQubWVzc2FnZSwgXCJzdHJpbmdcIik7XG59KTtcblxuRGVuby50ZXN0KFwiZGVjaWRlU2VuZEF1dGh6IC0gYWRtaW4gcGFzc2E7IGFnZW50ZSBleGlnZSBjb250YXRvIHZpc8OtdmVsXCIsICgpID0+IHtcbiAgYXNzZXJ0KGRlY2lkZVNlbmRBdXRoeih7IGlzQWRtaW5PclN1cGVydmlzb3I6IHRydWUsIGNvbnRhY3RWaXNpYmxlOiBmYWxzZSB9KS5hbGxvd2VkKTtcbiAgYXNzZXJ0KGRlY2lkZVNlbmRBdXRoeih7IGlzQWRtaW5PclN1cGVydmlzb3I6IGZhbHNlLCBjb250YWN0VmlzaWJsZTogdHJ1ZSB9KS5hbGxvd2VkKTtcbiAgY29uc3QgZGVuaWVkID0gZGVjaWRlU2VuZEF1dGh6KHsgaXNBZG1pbk9yU3VwZXJ2aXNvcjogZmFsc2UsIGNvbnRhY3RWaXNpYmxlOiBmYWxzZSB9KTtcbiAgYXNzZXJ0KCFkZW5pZWQuYWxsb3dlZCk7XG4gIGFzc2VydEVxdWFscyhkZW5pZWQuc3RhdHVzLCA0MDMpO1xufSk7XG5cbkRlbm8udGVzdChcIm1hdHJpeiDDqSBleGF1c3RpdmE6IHRvZGEgYcOnw6NvIGRvIGhhbmRsZXIgZXN0w6EgZW0gZXhhdGFtZW50ZSB1bSBjb25qdW50b1wiLCBhc3luYyAoKSA9PiB7XG4gIC8vIEV4dHJhaSB0b2RvcyBvcyBgaWYgKGFjdGlvbiA9PT0gJy4uLicpYCBkbyBoYW5kbGVyIHJlYWwg4oCUIGEgbWF0cml6IGRldmUgc2VyXG4gIC8vIHVtYSBiaWplY8Onw6NvIGNvbSBlc3NlIGNvbmp1bnRvOiBuZW5odW1hIGHDp8OjbyBzZW0gY2xhc3NpZmljYcOnw6NvIChjYWlyaWEgZW1cbiAgLy8gY29udHJvbCBwb3IgcGFkcsOjbywgbWFzIGEgY2xhc3NpZmljYcOnw6NvIGV4cGzDrWNpdGEgw6kgbyBjb250cmF0bykgZSBuZW5odW1cbiAgLy8gaXRlbSBtb3J0byBub3MgY29uanVudG9zLlxuICBjb25zdCBoYW5kbGVyU291cmNlID0gYXdhaXQgRGVuby5yZWFkVGV4dEZpbGUoXG4gICAgbmV3IFVSTChcIi4uLy4uL2V2b2x1dGlvbi1hcGkvaW5kZXgudHNcIiwgaW1wb3J0Lm1ldGEudXJsKSxcbiAgKTtcbiAgY29uc3QgaGFuZGxlckFjdGlvbnMgPSBuZXcgU2V0KFxuICAgIFsuLi5oYW5kbGVyU291cmNlLm1hdGNoQWxsKC9hY3Rpb24gPT09ICcoW14nXSspJy9nKV0ubWFwKChtKSA9PiBtWzFdKSxcbiAgKTtcbiAgYXNzZXJ0KGhhbmRsZXJBY3Rpb25zLnNpemUgPiA1MCwgYHNhbmlkYWRlOiBoYW5kbGVyIGRldmUgdGVyID41MCBhw6fDtWVzIChhY2hvdSAke2hhbmRsZXJBY3Rpb25zLnNpemV9KWApO1xuXG4gIGNvbnN0IHNldHMgPSB7IENPTlRST0xfQUNUSU9OUywgTUVTU0FHRV9BVVRIT1JfQUNUSU9OUywgU0VORF9BQ1RJT05TLCBSRUFEX0FDVElPTlMgfTtcbiAgZm9yIChjb25zdCBbbmFtZSwgc2V0XSBvZiBPYmplY3QuZW50cmllcyhzZXRzKSkge1xuICAgIGZvciAoY29uc3QgYWN0aW9uIG9mIHNldCkge1xuICAgICAgYXNzZXJ0KGhhbmRsZXJBY3Rpb25zLmhhcyhhY3Rpb24pLCBgJHtuYW1lfSBjb250w6ltICcke2FjdGlvbn0nIHF1ZSBuw6NvIGV4aXN0ZSBubyBoYW5kbGVyYCk7XG4gICAgfVxuICB9XG4gIGZvciAoY29uc3QgYWN0aW9uIG9mIGhhbmRsZXJBY3Rpb25zKSB7XG4gICAgY29uc3QgbWVtYmVyc2hpcCA9IE9iamVjdC52YWx1ZXMoc2V0cykuZmlsdGVyKChzKSA9PiBzLmhhcyhhY3Rpb24pKS5sZW5ndGg7XG4gICAgYXNzZXJ0RXF1YWxzKG1lbWJlcnNoaXAsIDEsIGAnJHthY3Rpb259JyBkZXZlIGVzdGFyIGVtIGV4YXRhbWVudGUgdW0gZG9zIHF1YXRybyBjb25qdW50b3NgKTtcbiAgfVxufSk7XG4iXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IkFBQUEsU0FBUyxZQUFZLEVBQUUsTUFBTSxRQUFRLG1EQUFtRDtBQUN4RixTQUNFLHVCQUF1QixFQUN2QixrQkFBa0IsRUFDbEIsZUFBZSxFQUNmLHdCQUF3QixFQUN4Qiw4QkFBOEIsRUFDOUIsZUFBZSxFQUNmLHNCQUFzQixFQUN0QixZQUFZLEVBQ1osWUFBWSxRQUNQLGdDQUFnQztBQUV2Qyw0RUFBNEU7QUFDNUUsMkVBQTJFO0FBQzNFLDJFQUEyRTtBQUMzRSx5RUFBeUU7QUFDekUsd0VBQXdFO0FBRXhFLEtBQUssSUFBSSxDQUFDLHdFQUF3RTtFQUNoRiwwREFBMEQ7RUFDMUQsS0FBSyxNQUFNLFVBQVU7SUFBQztJQUFlO0lBQWM7SUFBb0I7R0FBaUIsQ0FBRTtJQUN4RixhQUFhLHdCQUF3QixTQUFTLFdBQVcsR0FBRyxPQUFPLGlCQUFpQixDQUFDO0VBQ3ZGO0VBQ0EsbURBQW1EO0VBQ25ELEtBQUssTUFBTSxVQUFVO0lBQ25CO0lBQXVCO0lBQTBCO0lBQ2pEO0lBQWdCO0lBQXVCO0dBQ3hDLENBQUU7SUFDRCxhQUFhLHdCQUF3QixTQUFTLFdBQVcsR0FBRyxPQUFPLGlCQUFpQixDQUFDO0VBQ3ZGO0FBQ0Y7QUFFQSxLQUFLLElBQUksQ0FBQyw2REFBNkQ7RUFDckUsMEVBQTBFO0VBQzFFLDhFQUE4RTtFQUM5RSxxQ0FBcUM7RUFDckMsS0FBSyxNQUFNLFVBQVU7SUFBQztJQUFXO0dBQWEsQ0FBRTtJQUM5QyxhQUFhLHdCQUF3QixTQUFTLFdBQVcsR0FBRyxPQUFPLGlCQUFpQixDQUFDO0lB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
// denoCacheMetadata=15248718274150824451,9995888153719537226