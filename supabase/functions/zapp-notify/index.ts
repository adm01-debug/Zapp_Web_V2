// zapp-notify — porta ÚNICA de envio de mensagem de máquina para colaborador da Promo.
//
// Por que existe: depois da decisão de descomissionar o Bitrix24 como canal de recado
// (28/11/2026), os sistemas que avisavam colaborador por lá (timeline de deal, feed,
// im.notify) não tinham para onde mandar. Esta edge é o contrato estável desse envio:
// o emissor manda { to, text } e não precisa conhecer Evolution, instância, token nem
// Vault. Vale para recado no contato individual E para o grupo de trabalho (JID @g.us).
//
// Contrato: zapp-notify@v1
//   POST  { to: string, text: string, dry_run?: boolean }
//     to   — telefone (com ou sem +55, pontuação livre) OU JID de grupo `...@g.us`
//     text — texto puro, 1..4000 caracteres
//   Auth — header `x-zapp-notify-secret` igual ao segredo `ZAPP_NOTIFY_SECRET`
//          (comparação em tempo constante). Fail-closed: segredo ausente no ambiente
//          NÃO autoriza ninguém — a edge nunca vira relay público.
//   200  { ok: true, canal: 'contato'|'grupo', provider_message_id? }
//   400  destino/texto inválido · 401 sem credencial · 405 método · 502 provedor falhou
//
// Instância: a PADRÃO (EVOLUTION_INSTANCE_NAME) via token de instância do Vault
// (get_instance_token), com o mesmo fallback de transição da csat-dispatch. Nunca a
// key global numa rota de instância — ver _shared/evolution-send.ts.
//
// Quem chama: sistemas FORA deste repositório (Lalamove V2, Promo Gifts,
// automacoes n8n) - por isso nao ha chamador aqui dentro. O consumidor do Zapp
// (`integration-messages`) tem o proprio token de integracao e responde a
// terceiros com idempotencia; esta porta e o recado operacional de maquina para
// maquina, com segredo unico e sem escrita na inbox.
//
// O QUE ESTA EDGE NÃO FAZ: gravar em `messages`. Ela não tem conversa/contato na inbox
// do Zapp — é recado operacional (aviso, resumo, alerta), não atendimento. Gravar
// mensagem sem conversa criaria contato fantasma e poluiria os indicadores de SLA.
import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { errorResponse, jsonResponse, requireEnv } from "../_shared/validation.ts";
import { bootEdge, type EdgeInjected } from "../_shared/edge-boot.ts";
import { timingSafeStringEqual } from "../_shared/cron-secret-auth.ts";
import { evoFetch, extractMessageId } from "../_shared/evolution-send.ts";
import { resolveInstanceToken, type InstanceTokenClient } from "../_shared/evolution-instance-token.ts";
import { isGroupJid, normalizePhone } from "../_shared/evolution-helpers.ts";

/** Limite do WhatsApp para corpo de texto (com folga para o emoji de sistema). */
export const MAX_TEXTO = 4_000;
export const SEND_TIMEOUT_MS = 15_000;

/** Destino já normalizado para o que a Evolution entende. */
export interface Destino {
  /** `number` que vai no corpo da chamada: dígitos para contato, JID para grupo. */
  para: string;
  canal: "contato" | "grupo";
}

/**
 * Traduz o `to` do emissor. Contato sai só com dígitos (a Evolution normaliza); grupo
 * sai com o JID inteiro, porque é o único formato que ela aceita para @g.us.
 * Devolve null quando o valor não é nem telefone nem JID de grupo — nunca "chuta"
 * destino, para um erro de digitação do emissor não virar mensagem para estranho.
 */
export function resolverDestino(to: unknown): Destino | null {
  if (typeof to !== "string") return null;
  const bruto = to.trim();
  if (bruto === "") return null;

  if (isGroupJid(bruto)) {
    const jid = bruto.replace(/\s/g, "");
    const local = jid.slice(0, -"@g.us".length);
    // Grupo do WhatsApp: id numérico, opcionalmente com o sufixo `-<timestamp>`.
    return /^\d{6,25}(-\d{6,25})?$/.test(local) ? { para: jid, canal: "grupo" } : null;
  }

  // Qualquer outro `@` (e-mail, @lid, @broadcast) não é destino de recado.
  if (bruto.includes("@")) return null;

  const digitos = normalizePhone(bruto);
  // normalizePhone devolve o texto original quando não sobra nenhum dígito
  // (`"abc"` → `"abc"`): sem esta trava, um erro de digitação do emissor viraria
  // tentativa de envio em vez de 400.
  return digitos && /^\d{8,15}$/.test(digitos) ? { para: digitos, canal: "contato" } : null;
}

function segredoDoAmbiente(): string {
  return Deno.env.get("ZAPP_NOTIFY_SECRET") ?? "";
}

/**
 * Autoriza a chamada. Só o segredo dedicado libera: esta edge é chamada por OUTRO
 * sistema (service-to-service), então Bearer de usuário não faz sentido, e aceitar a
 * service key do projeto transformaria qualquer vazamento da chave em relay de
 * mensagem. Segredo vazio = ninguém entra (fail-closed).
 */
export function autorizado(req: Request, segredo: string): boolean {
  const enviado = req.headers.get("x-zapp-notify-secret");
  if (!enviado || segredo === "") return false;
  return timingSafeStringEqual(enviado, segredo);
}

export interface ZappNotifyInjected extends EdgeInjected<InstanceTokenClient> {
  /** Espião do teste: substitui a chamada real à Evolution. */
  fetcher?: typeof fetch;
  /** Segredo injetado no teste (em produção vem de ZAPP_NOTIFY_SECRET). */
  segredo?: string;
}

export async function handleZappNotify(
  req: Request,
  injected?: ZappNotifyInjected,
): Promise<Response> {
  const { cors, log, supabase } = bootEdge<InstanceTokenClient>(req, {
    fnName: "zapp-notify",
    injected,
    makeClient: () =>
      createClient(requireEnv("SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY")) as unknown as InstanceTokenClient,
  });
  if (cors) return cors;
  if (req.method !== "POST") return errorResponse("Method not allowed", 405, req);
  if (!autorizado(req, injected?.segredo ?? segredoDoAmbiente())) {
    return errorResponse("Unauthorized", 401, req);
  }

  let corpo: unknown;
  try {
    corpo = await req.json();
  } catch {
    return errorResponse("JSON inválido", 400, req);
  }
  if (!corpo || typeof corpo !== "object") return errorResponse("Corpo inválido", 400, req);
  const { to, text, dry_run } = corpo as { to?: unknown; text?: unknown; dry_run?: unknown };

  const destino = resolverDestino(to);
  if (!destino) return errorResponse("Destino inválido: use telefone ou JID de grupo (@g.us)", 400, req);

  const mensagem = typeof text === "string" ? text.trim() : "";
  if (mensagem === "") return errorResponse("Texto vazio", 400, req);
  if (mensagem.length > MAX_TEXTO) return errorResponse(`Texto acima de ${MAX_TEXTO} caracteres`, 400, req);

  if (dry_run === true) {
    return jsonResponse({ ok: true, canal: destino.canal, dry_run: true }, 200, req);
  }

  let evolutionUrl: string;
  try {
    evolutionUrl = requireEnv("EVOLUTION_API_URL");
  } catch {
    log.error("EVOLUTION_API_URL ausente");
    return errorResponse("Evolution não configurada", 500, req);
  }
  const evolutionKey = Deno.env.get("EVOLUTION_API_KEY") ?? "";
  const instancia = Deno.env.get("EVOLUTION_INSTANCE_NAME") ?? "";
  if (instancia === "") {
    log.error("EVOLUTION_INSTANCE_NAME ausente");
    return errorResponse("Instância padrão não configurada", 500, req);
  }

  const instanceToken = await resolveInstanceToken(supabase, instancia);
  if (!instanceToken) {
    // Sem token seguro o envio cairia na key global — que seleciona OUTRA conexão na
    // Evolution GO. Falha explícita, nunca mensagem saindo pelo WhatsApp errado.
    log.error("Sem token de instância para a instância padrão", { instancia });
    return errorResponse("Instância sem credencial", 500, req);
  }

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), SEND_TIMEOUT_MS);
  try {
    const resposta = await evoFetch(
      evolutionUrl,
      evolutionKey,
      `/message/sendText/${instancia}`,
      { number: destino.para, text: mensagem },
      injected?.fetcher,
      undefined,
      abort.signal,
      instanceToken,
    );
    if (!resposta.ok) {
      await resposta.body?.cancel().catch(() => {});
      log.warn("Provedor recusou o envio", { status: resposta.status, canal: destino.canal });
      return errorResponse(`Provedor respondeu ${resposta.status}`, 502, req);
    }
    const providerMessageId = extractMessageId(await resposta.json().catch(() => null));
    log.info("Recado entregue à Evolution", { canal: destino.canal, providerMessageId });
    return jsonResponse({ ok: true, canal: destino.canal, provider_message_id: providerMessageId }, 200, req);
  } catch (erro) {
    const motivo = erro instanceof Error ? erro.message : String(erro);
    log.error("Falha ao chamar a Evolution", { motivo });
    return errorResponse("Falha ao enviar", 502, req);
  } finally {
    clearTimeout(timer);
  }
}

if (import.meta.main) {
  Deno.serve((req) => handleZappNotify(req));
}
