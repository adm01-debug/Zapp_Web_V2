/**
 * Shared AI Usage Logger for Edge Functions.
 * Logs token consumption per user to ai_usage_logs table.
 */ import { createClient } from "npm:@supabase/supabase-js@2.87.1";
import { MODALITIES } from "./ai-capabilities.ts";
import { verifyHmacSignature } from "./hmac-validation.ts";
/** Extract token counts from OpenAI-compatible response */ export function extractTokenUsage(data) {
  const usage = data?.usage;
  return {
    inputTokens: Number(usage?.prompt_tokens ?? 0),
    outputTokens: Number(usage?.completion_tokens ?? 0),
    model: data?.model || null
  };
}
/**
 * IA-051 — normaliza um identificador de correlação.
 *
 * Regra única: só uuid v4/v1 canônico passa; qualquer outra coisa vira `null`.
 * Isso é o enforcement de "sem dado pessoal como identificador de log": um
 * e-mail (`fulano@x.com`), um telefone (`5511999998888`) ou o `contactId` da
 * identidade do IA-048 não casam com o formato e são descartados — o campo
 * nunca vira depósito de PII por descuido de um chamador futuro.
 */ export function normalizeCorrelationId(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)) {
    return null;
  }
  return trimmed.toLowerCase();
}
/**
 * IA-051 — normaliza o número da tentativa.
 *
 * `ai_jobs.attempt_count` é um contador inteiro e pequeno; a coluna é
 * `smallint`. Valores fora de faixa ou fracionários são descartados em vez de
 * derrubar o insert do log (registrar consumo não pode falhar por metadado).
 */ export function normalizeAttempt(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 32767) return null;
  return parsed;
}
/** Texto limpo ou `null` — nunca string vazia nem sobra de espaço no log. */ function textOrNull(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}
/**
 * IA-052 — modalidade validada contra a lista canônica de `ai-capabilities.ts`.
 *
 * Mesma fonte de verdade que o roteador usa para escolher o provedor: se a
 * modalidade não está lá, ela não existe — e gravar um valor livre abriria a
 * porta para o log virar depósito de string arbitrária. Desconhecida vira
 * `null` (ausência declarada), nunca um palpite.
 */ export function normalizeModality(value) {
  if (typeof value !== "string") return null;
  const candidato = value.trim().toLowerCase();
  return MODALITIES.includes(candidato) ? candidato : null;
}
/**
 * IA-052 — monta o `metadata` do log com a ROTA EFETIVA anexada.
 *
 * Por que a rota vive aqui e não em colunas próprias: promover coluna obrigaria
 * a regenerar `types.ts`, catálogo e manifesto de schema, e neste projeto essa
 * regeneração depende de credencial que os chats não têm — foi justamente uma
 * migration aplicada sem os derivados no repo que deixou o DB Live Guard
 * vermelho na main. A rota é dado novo de auditoria: entra agora, sem travar o
 * pipeline, e a promoção a coluna (com índice para os relatórios da IA-055/056)
 * fica registrada como pendência declarada.
 *
 * Precedência: a rota MEDIDA pelo servidor vence chave homônima do chamador —
 * um chamador não pode "inventar" o provedor que atendeu. As demais chaves que
 * o chamador mandou são preservadas.
 */ function buildUsageMetadata(entry) {
  const rota = {
    fallback_used: entry.fallbackUsed === true
  };
  // IA-053 — consumo não medido é DECLARADO, não silenciado: quem lê a linha
  // sabe que o número não existe (em vez de supor que foi zero).
  if (entry.usageUnknown === true) {
    rota.usage_unknown = true;
  }
  const medidas = {
    provider_id: normalizeCorrelationId(entry.providerId),
    provider_type: textOrNull(entry.providerType),
    provider_name: textOrNull(entry.providerName),
    purpose: textOrNull(entry.purpose),
    modality: normalizeModality(entry.modality),
    model_requested: textOrNull(entry.modelRequested)
  };
  for (const [chave, valor] of Object.entries(medidas)){
    // Nulo NÃO sobrescreve: o chamador pode saber algo que o registrador não.
    if (valor !== null) rota[chave] = valor;
  }
  return {
    ...entry.metadata ?? {},
    ...rota
  };
}
/** IA-051 — header em que o cliente manda o id opaco da operação de IA. */ export const AI_REQUEST_ID_HEADER = "x-ai-request-id";
/** IA-051 — lê o id de correlação enviado pelo cliente (uuid ou nada). */ export function extractAiRequestId(req) {
  return normalizeCorrelationId(req.headers.get(AI_REQUEST_ID_HEADER));
}
/** Extract user ID from Authorization header (JWT) */ export function extractUserIdFromRequest(req) {
  try {
    const authHeader = req.headers.get('authorization');
    if (!authHeader) return null;
    const token = authHeader.replace('Bearer ', '');
    // Decode JWT payload (no verification needed, just extraction)
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.sub || null;
  } catch  {
    return null;
  }
}
/** Resolve profile_id from user_id via profiles table */ // deno-lint-ignore no-explicit-any
async function resolveProfileId(supabase, userId) {
  if (!userId) return null;
  try {
    const { data } = await supabase.from('profiles').select('id').eq('user_id', userId).limit(1).maybeSingle();
    return data?.id || null;
  } catch  {
    return null;
  }
}
/**
 * Log AI usage WITHOUT blocking the response and WITHOUT losing the record.
 *
 * `logAiUsage` continua sendo AGUARDADA pelo chamador. Esta variante existe para
 * os pontos em que a resposta ao usuário não pode esperar o insert (ex.: o
 * `ai-proxy`). Em vez de descartar a promessa com `void` — o que transforma o
 * consumo PAGO em registro perdido se a função encerrar antes do insert —
 * registramos a promessa em `EdgeRuntime.waitUntil` quando o runtime o oferece,
 * para que a função só encerre após o insert concluir. Quando `waitUntil` NÃO
 * existe (Deno local/teste), caímos no `await`, garantindo a gravação de forma
 * síncrona ao chamador. A promessa NUNCA é descartada: é exatamente esse
 * vazamento que esta função corrige.
 */ export async function logAiUsageDetached(entry) {
  const promise = logAiUsage(entry);
  if (typeof EdgeRuntime !== "undefined" && typeof EdgeRuntime.waitUntil === "function") {
    EdgeRuntime.waitUntil(promise);
    return;
  }
  await promise;
}
/**
 * R2-API-032 — consumo REAL do diagnóstico de provedor do `ai-proxy` (`test: true`).
 *
 * O diagnóstico chama o provedor DE VERDADE (chamada paga) só para verificar
 * conectividade; por isso o consumo tem de ser registrado mesmo ficando fora da
 * cota diária do guard. A linha leva finalidade PRÓPRIA (`provider_test`) e o
 * `provider_id` efetivamente testado — nunca se confunde com geração
 * operacional. `usageUnknown` preserva o tri-estado da IA-053: quando o stream
 * ou a falha impedem a medição, os tokens vão NULL, nunca zero.
 */ export async function registrarConsumoDeDiagnostico(diag) {
  await logAiUsageDetached({
    functionName: 'ai-proxy',
    userId: diag.userId ?? null,
    providerId: diag.providerId ?? null,
    providerType: diag.providerType ?? null,
    providerName: diag.providerName ?? null,
    purpose: 'provider_test',
    modality: 'text',
    modelRequested: null,
    model: diag.model ?? null,
    inputTokens: diag.inputTokens ?? undefined,
    outputTokens: diag.outputTokens ?? undefined,
    usageUnknown: diag.usageUnknown,
    durationMs: diag.durationMs,
    status: diag.ok ? 'success' : 'error',
    errorMessage: diag.ok ? null : diag.code ?? null,
    requestId: diag.requestId ?? null,
    metadata: {
      provider_test: true,
      test_code: diag.code ?? null
    }
  });
}
// ---------------------------------------------------------------------------
// IA-TIMEOUT-001 — log essencial durável com pendência na outbox
// ---------------------------------------------------------------------------
// Mantém a base de 3abda0372: chave estável e retentativa só do transitório.
// A diferença é a garantia exigida pelo schema pai: toda falha remanescente vai
// para `ai_usage_outbox`, e o reprocessamento lê a própria fila e só dá baixa
// depois de confirmar a entrega em `ai_usage_logs`.
/** Teto de tentativas do insert do log essencial (1 + reenvios). */ const MAX_TENTATIVAS_LOG = 3;
/**
 * Teto de reprocessamentos de uma pendência da outbox. Acima dele a pendência
 * recebe BAIXA EXPLÍCITA (`motivo` + `processed_at`): uma linha venenosa não
 * pode ficar para sempre na frente da fila bloqueando pendências válidas.
 */ const MAX_TENTATIVAS_REPROCESSO = 5;
/**
 * Chave de idempotência da linha de log: SHA-256 hex dos campos estáveis.
 * O próprio `metadata.log_key` não entra no cálculo.
 */ export async function chaveDeLog(linha) {
  const metadata = linha.metadata ?? {};
  const provider = {};
  for (const chave of Object.keys(metadata).filter((k)=>k.startsWith("provider_")).sort()){
    provider[chave] = metadata[chave];
  }
  const estavel = {
    function_name: linha.function_name ?? null,
    user_id: linha.user_id ?? null,
    model: linha.model ?? null,
    input_tokens: linha.input_tokens ?? null,
    output_tokens: linha.output_tokens ?? null,
    duration_ms: linha.duration_ms ?? null,
    status: linha.status ?? null,
    error_message: linha.error_message ?? null,
    request_id: linha.request_id ?? null,
    job_id: linha.job_id ?? null,
    attempt: linha.attempt ?? null,
    provider
  };
  const resumo = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(estavel)));
  return [
    ...new Uint8Array(resumo)
  ].map((b)=>b.toString(16).padStart(2, "0")).join("");
}
function cabecalhosRest(serviceRoleKey) {
  return {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    "Content-Type": "application/json"
  };
}
const CODIGOS_TRANSITORIOS_DE_LOG = new Set([
  "08000",
  "08003",
  "08006",
  "53300",
  "57014",
  "57P01",
  "57P02",
  "57P03",
  "58000",
  "58030"
]);
export function classificarStatusDoErroDeLog(error) {
  const statusBruto = error.status;
  const status = typeof statusBruto === "number" ? statusBruto : Number(statusBruto);
  if (Number.isInteger(status) && status >= 100 && status <= 599) return status;
  const code = typeof error.code === "string" ? error.code.trim().toUpperCase() : "";
  if (CODIGOS_TRANSITORIOS_DE_LOG.has(code)) return 503;
  if (/^PGRST\d+$/u.test(code) || /^[0-9A-Z]{5}$/u.test(code)) return 400;
  // Sem status/código reconhecido, permanece transitório: melhor retentar e
  // enfileirar na outbox do que classificar como perda permanente sem evidência.
  return 503;
}
async function inserirLinhaDeLog(url, chave, linha) {
  const supabase = createClient(url, chave);
  const { error } = await supabase.from("ai_usage_logs").insert(linha);
  if (!error) return {
    ok: true,
    status: 201
  };
  return {
    ok: false,
    status: classificarStatusDoErroDeLog(error)
  };
}
/** Há linha com esta `log_key`? Lança quando a própria checagem falha. */ async function existeLinhaDeLog(url, chave, logKey) {
  const resposta = await fetch(`${url}/rest/v1/ai_usage_logs?select=id&metadata-%3E%3Elog_key=eq.${encodeURIComponent(logKey)}&limit=1`, {
    headers: cabecalhosRest(chave)
  });
  const corpo = await resposta.text();
  if (!resposta.ok) throw new Error(`checagem de log_key falhou: HTTP ${resposta.status}`);
  const linhas = JSON.parse(corpo);
  return Array.isArray(linhas) && linhas.length > 0;
}
function statusTransitorioDeLog(status) {
  return status === 429 || status >= 500 && status <= 599;
}
async function gravarLogEssencial(url, chave, linha, logKey) {
  for(let tentativa = 0; tentativa < MAX_TENTATIVAS_LOG; tentativa++){
    if (tentativa > 0) {
      try {
        if (await existeLinhaDeLog(url, chave, logKey)) return "gravado";
      } catch  {
        continue;
      }
    }
    try {
      const resposta = await inserirLinhaDeLog(url, chave, linha);
      if (resposta.ok) return "gravado";
      if (!statusTransitorioDeLog(resposta.status)) return "falhou";
    } catch  {
    // Sem resposta: a próxima volta confere a existência antes de reenviar.
    }
  }
  return "falhou";
}
/**
 * Enfileira na outbox a linha do log essencial que NÃO pôde ser entregue.
 *
 * `true` SÓ quando o PostgREST confirma a escrita (`resposta.ok`): conflito de
 * unicidade, alvo inexistente, 4xx/5xx ou rede fora contam como FALHA e sobem
 * para `registrarFalhaDeLog`, que emite o marcador de último recurso. Nenhum
 * caminho pode tratar a tentativa de escrita como pendência durável sem isso.
 */ async function gravarNaOutbox(url, chave, linha, motivo) {
  try {
    const resposta = await fetch(`${url}/rest/v1/ai_usage_outbox`, {
      method: "POST",
      headers: {
        ...cabecalhosRest(chave),
        Prefer: "return=minimal"
      },
      body: JSON.stringify({
        payload: {
          linha
        },
        motivo
      })
    });
    try {
      await resposta.text();
    } catch  {}
    return resposta.ok;
  } catch  {
    return false;
  }
}
/**
 * Atualiza (ou dá baixa em) uma pendência da outbox pelo `id`.
 *
 * `true` SÓ quando o PATCH confirma (`resposta.ok`). Todo chamador é obrigado a
 * olhar o retorno: PATCH recusado = a linha continua como estava.
 */ async function atualizarPendencia(url, chave, id, campos) {
  try {
    const resposta = await fetch(`${url}/rest/v1/ai_usage_outbox?id=eq.${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: {
        ...cabecalhosRest(chave),
        Prefer: "return=minimal"
      },
      body: JSON.stringify(campos)
    });
    try {
      await resposta.text();
    } catch  {}
    return resposta.ok;
  } catch  {
    return false;
  }
}
/**
 * Lê pendências da outbox, tenta entregá-las e só preenche `processed_at`
 * depois de a linha existir em `ai_usage_logs`. Falha de entrega ou de baixa
 * deixa o item pendente para a próxima execução.
 *
 * A fila é lida por `tentativas.asc,created_at.asc`: quem menos tentou vai
 * primeiro, então pendências venenosas (que falham sempre) não trava a fila —
 * a pendência válida mais nova não fica atrás delas. E quem esgota o teto de
 * tentativas ou chega com payload inválido sai da fila com baixa EXPLÍCITA
 * (`motivo` + `processed_at`), nunca por descarte silencioso.
 */ export async function reprocessarLogEssencial(limite = 50) {
  const resultado = {
    lidos: 0,
    entregues: 0,
    pendentes: 0,
    esgotadas: 0,
    falha: null
  };
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    resultado.falha = "env_ausente";
    return resultado;
  }
  let pendencias;
  try {
    const resposta = await fetch(`${supabaseUrl}/rest/v1/ai_usage_outbox?select=id,payload,tentativas` + `&processed_at=is.null&order=tentativas.asc,created_at.asc` + `&limit=${Math.max(1, Math.floor(limite))}`, {
      headers: cabecalhosRest(serviceRoleKey)
    });
    const corpo = await resposta.text();
    if (!resposta.ok) {
      resultado.falha = `leitura_http_${resposta.status}`;
      return resultado;
    }
    const parsed = JSON.parse(corpo);
    if (!Array.isArray(parsed)) {
      resultado.falha = "leitura_invalida";
      return resultado;
    }
    pendencias = parsed;
  } catch (e) {
    resultado.falha = `leitura:${e instanceof Error ? e.message : String(e)}`;
    return resultado;
  }
  resultado.lidos = pendencias.length;
  for (const pendencia of pendencias){
    const id = typeof pendencia.id === "string" ? pendencia.id : "";
    const payload = pendencia.payload;
    const linha = payload?.linha;
    const tentativas = Math.max(0, Math.floor(Number(pendencia.tentativas ?? 0)) || 0);
    const agora = new Date().toISOString();
    if (!id) {
      // Sem id não há como dar baixa (o PATCH é por id): fica pendente e o
      // motivo vai para o log, nunca para o silêncio.
      console.error("[ai-usage] pendência da outbox sem id não pode receber baixa");
      resultado.pendentes += 1;
      continue;
    }
    // Baixa explícita: payload inválido ou teto atingido sai da fila com
    // `motivo` gravado — nunca descarte silencioso nem loop infinito.
    if (!linha || typeof linha.function_name !== "string" || tentativas >= MAX_TENTATIVAS_REPROCESSO) {
      const motivo = tentativas >= MAX_TENTATIVAS_REPROCESSO ? "tentativas_esgotadas" : "payload_invalido";
      const baixou = await atualizarPendencia(supabaseUrl, serviceRoleKey, id, {
        motivo,
        tentativas: tentativas + 1,
        processed_at: agora
      });
      if (baixou) resultado.esgotadas += 1;
      else resultado.pendentes += 1;
      continue;
    }
    let entregue = false;
    try {
      const logKey = await chaveDeLog(linha);
      const linhaFinal = {
        ...linha,
        metadata: {
          ...linha.metadata ?? {},
          log_key: logKey
        }
      };
      entregue = await existeLinhaDeLog(supabaseUrl, serviceRoleKey, logKey) || await gravarLogEssencial(supabaseUrl, serviceRoleKey, linhaFinal, logKey) === "gravado";
    } catch  {
      entregue = false;
    }
    if (entregue) {
      const baixou = await atualizarPendencia(supabaseUrl, serviceRoleKey, id, {
        processed_at: agora
      });
      if (baixou) {
        resultado.entregues += 1;
        continue;
      }
      resultado.pendentes += 1;
      continue;
    }
    const novasTentativas = tentativas + 1;
    if (novasTentativas >= MAX_TENTATIVAS_REPROCESSO) {
      // Última falha antes do teto: baixa definitiva com motivo, para a
      // pendência não virar letra morta nem travar a fila na próxima leitura.
      const baixou = await atualizarPendencia(supabaseUrl, serviceRoleKey, id, {
        motivo: "tentativas_esgotadas",
        tentativas: novasTentativas,
        processed_at: agora
      });
      if (baixou) resultado.esgotadas += 1;
      else resultado.pendentes += 1;
      continue;
    }
    // O PATCH de tentativas também responde: descartar `resposta.ok` era o único
    // ponto em que a outbox recusava uma escrita SEM ninguém saber — o item
    // ficava pendente (correto), mas a recusa saía muda. Ela passa a sair no
    // resultado da execução, junto das demais falhas de leitura.
    const registrouTentativas = await atualizarPendencia(supabaseUrl, serviceRoleKey, id, {
      tentativas: novasTentativas
    });
    if (!registrouTentativas) resultado.falha = "patch_tentativas_recusado";
    resultado.pendentes += 1;
  }
  return resultado;
}
function montarLinhaDeConsumo(entry, profileId) {
  return {
    user_id: entry.userId || null,
    profile_id: profileId,
    function_name: entry.functionName,
    model: entry.model || null,
    input_tokens: entry.usageUnknown === true ? null : entry.inputTokens ?? 0,
    output_tokens: entry.usageUnknown === true ? null : entry.outputTokens ?? 0,
    duration_ms: entry.durationMs || null,
    status: entry.status || "success",
    error_message: entry.errorMessage || null,
    metadata: buildUsageMetadata(entry),
    request_id: normalizeCorrelationId(entry.requestId),
    job_id: normalizeCorrelationId(entry.jobId),
    attempt: normalizeAttempt(entry.attempt)
  };
}
// ---------------------------------------------------------------------------
// SL-195c2 — evento de IA não confirmado vai para `public.outbox_events`
// (contrato do pai `t_c33d0cbc`), assinado com HMAC-SHA256
// ---------------------------------------------------------------------------
// O insert em `ai_usage_logs` falhou de vez e a linha virou pendência em
// `ai_usage_outbox`. Esse é o "evento de IA que ficou sem confirmação": além da
// pendência de entrega, a Edge grava o EVENTO em `outbox_events` com
// `event_id` estável (`chaveDeLog`) e assinatura HMAC sobre a serialização
// canônica da linha — o banco confere o formato e a unicidade
// (origem, event_id) faz o `ON CONFLICT DO NOTHING`; a verificação
// criptográfica fica na Edge, por `verifyHmacSignature`.
/** Nome da variável de ambiente com o segredo HMAC da outbox de IA. */ export const SEGREDO_DA_OUTBOX_DE_IA = "AI_OUTBOX_HMAC_SECRET";
/** `tipo` gravado na coluna homônima de `outbox_events` para stats de IA. */ export const TIPO_EVENTO_DE_IA = "ia.stats";
/**
 * Serialização determinística: chaves em ordem alfabética (recursivo),
 * arrays na ordem, sem espaços. Objeto cíclico LANÇA — não pode travar nem
 * devolver string ambígua, porque a assinatura cobre exatamente estes bytes.
 */ export function serializarEstatisticasCanonicas(valor) {
  const emProfundidade = new Set();
  const canonico = (v)=>{
    if (v === null || typeof v !== "object") return v;
    if (emProfundidade.has(v)) {
      throw new Error("serializarEstatisticasCanonicas: referência circular");
    }
    emProfundidade.add(v);
    try {
      if (Array.isArray(v)) return v.map(canonico);
      const ordenado = {};
      for (const chave of Object.keys(v).sort()){
        ordenado[chave] = canonico(v[chave]);
      }
      return ordenado;
    } finally{
      emProfundidade.delete(v);
    }
  };
  return JSON.stringify(canonico(valor));
}
/** HMAC-SHA256 do corpo, hex minúsculo (64 caracteres), sem prefixo. */ export async function assinarCorpoDoEvento(corpo, segredo) {
  const codificador = new TextEncoder();
  const chave = await crypto.subtle.importKey("raw", codificador.encode(segredo), {
    name: "HMAC",
    hash: "SHA-256"
  }, false, [
    "sign"
  ]);
  const assinatura = await crypto.subtle.sign("HMAC", chave, codificador.encode(corpo));
  return [
    ...new Uint8Array(assinatura)
  ].map((b)=>b.toString(16).padStart(2, "0")).join("");
}
/**
 * Monta a linha de `outbox_events` (colunas do contrato do pai). O corpo
 * assinado é a STRING canônica guardada em `payload.corpo`: depois que o jsonb
 * do banco reordenar as chaves, qualquer verificador reconhece os bytes
 * assinados com `verifyHmacSignature(payload.corpo, linha.assinatura, segredo)`.
 */ async function montarEventoDeEstatisticasDeIa({ linha, motivo, logKey }) {
  const origemBruta = linha.function_name == null ? "" : String(linha.function_name);
  const corpo = serializarEstatisticasCanonicas(linha);
  const payload = {
    corpo,
    motivo,
    log_key: logKey
  };
  return {
    origem: origemBruta.trim() === "" ? "ai-usage" : origemBruta,
    event_id: logKey,
    tipo: TIPO_EVENTO_DE_IA,
    payload,
    assinatura: await assinarCorpoDoEvento(corpo, Deno.env.get(SEGREDO_DA_OUTBOX_DE_IA) ?? ""),
    algoritmo: "sha256",
    tentativas: 0
  };
}
/**
 * Grava o evento de IA não confirmado em `outbox_events`. Idempotente por
 * constraint: o `resolution=ignore-duplicates` do PostgREST é o
 * `ON CONFLICT DO NOTHING` sobre UNIQUE (origem, event_id) — nunca "consulta
 * antes". NUNCA lança: o chamador é o caminho do log essencial.
 *
 * Fail-closed: sem `AI_OUTBOX_HMAC_SECRET` (ou com a própria assinatura
 * falhando na verificação) NÃO sai requisição — a coluna `assinatura` é
 * NOT NULL com CHECK de formato, e inventar uma assinatura é pior que não
 * gravar.
 */ async function gravarEstatisticaNaoConfirmada({ url, serviceRoleKey, linha, motivo, logKey }) {
  try {
    const segredo = Deno.env.get(SEGREDO_DA_OUTBOX_DE_IA);
    if (!segredo || segredo.trim() === "") {
      console.error(`[ai-usage][OUTBOX-EVENTO-NAO-ASSINADO] ${SEGREDO_DA_OUTBOX_DE_IA} ausente — evento ${logKey} não gravado`);
      return false;
    }
    const evento = await montarEventoDeEstatisticasDeIa({
      linha,
      motivo,
      logKey
    });
    const payload = evento.payload;
    const confere = await verifyHmacSignature(payload.corpo, String(evento.assinatura), segredo);
    if (!confere) {
      console.error(`[ai-usage][OUTBOX-EVENTO-NAO-ASSINADO] verificação da própria assinatura falhou — evento ${logKey} não gravado`);
      return false;
    }
    const resposta = await fetch(`${url}/rest/v1/outbox_events?on_conflict=origem,event_id`, {
      method: "POST",
      headers: {
        ...cabecalhosRest(serviceRoleKey),
        Prefer: "return=minimal,resolution=ignore-duplicates"
      },
      body: JSON.stringify(evento)
    });
    try {
      await resposta.text();
    } catch  {
    // Resposta sem corpo: o que importa é o status.
    }
    return resposta.ok;
  } catch  {
    return false;
  }
}
async function registrarFalhaDeLog(url, chave, linha, motivo) {
  // SL-195c2 — além da pendência de entrega (abaixo, inalterada), o evento de
  // IA que ficou sem confirmação vai para `outbox_events` assinado. A falha
  // dessa gravação é declarada pelo marcador; nada aqui enfraquece o caminho
  // original do log essencial.
  try {
    const logKey = await chaveDeLog(linha);
    const gravou = await gravarEstatisticaNaoConfirmada({
      url,
      serviceRoleKey: chave,
      linha,
      motivo,
      logKey
    });
    if (!gravou) {
      console.error(`[ai-usage][OUTBOX-EVENTO-PERDIDO] evento ${logKey} (motivo: ${motivo})`);
    }
  } catch  {
    console.error(`[ai-usage][OUTBOX-EVENTO-PERDIDO] evento não montável (motivo: ${motivo})`);
  }
  if (await gravarNaOutbox(url, chave, linha, motivo)) return;
  try {
    console.error(`[ai-usage][LOG-ESSENCIAL-PERDIDO] ${JSON.stringify({
      motivo,
      linha
    })}`);
  } catch  {
    // Linha não serializável (ex.: referência circular): o motivo ainda sai.
    console.error(`[ai-usage][LOG-ESSENCIAL-PERDIDO] ${motivo} (linha não serializável)`);
  }
}
/** Log AI usage to database (essencial: nunca lança, nunca perde em silêncio) */ export async function logAiUsage(entry) {
  // Env e linha ficam FORA do try só na declaração: a LEITURA de `Deno.env` e
  // a MONTAGEM da linha (`montarLinhaDeConsumo`/normalizadores) acontecem
  // dentro do try/catch — o contrato é resolver sem lançar mesmo quando a
  // entrada é inválida a ponto de a montagem explodir.
  let supabaseUrl;
  let serviceRoleKey;
  let linha = null;
  try {
    supabaseUrl = Deno.env.get("SUPABASE_URL");
    serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) return;
    // A linha nasce completa antes do enriquecimento. Assim até uma falha na
    // resolução de profile_id tem um payload pronto e reprocessável na outbox.
    linha = montarLinhaDeConsumo(entry, entry.profileId || null);
    const logKey = await chaveDeLog(linha);
    linha = {
      ...linha,
      metadata: {
        ...linha.metadata ?? {},
        log_key: logKey
      }
    };
    if (!entry.profileId && entry.userId) {
      const supabase = createClient(supabaseUrl, serviceRoleKey);
      linha.profile_id = await resolveProfileId(supabase, entry.userId);
    }
    if (await gravarLogEssencial(supabaseUrl, serviceRoleKey, linha, logKey) === "falhou") {
      await registrarFalhaDeLog(supabaseUrl, serviceRoleKey, linha, "insert_exaurido");
    }
  } catch (e) {
    const motivo = e instanceof Error ? e.message : String(e);
    if (!linha || !supabaseUrl || !serviceRoleKey) {
      // Sem linha (montagem/normalização explodiu) ou sem rota de persistência
      // não há outbox possível: a evidência é o marcador no log da função.
      console.error(`[ai-usage][LOG-ESSENCIAL-PERDIDO] ${JSON.stringify({
        motivo
      })}`);
      return;
    }
    await registrarFalhaDeLog(supabaseUrl, serviceRoleKey, linha, `pre_insert:${motivo}`);
  }
}
/** Quanto da cauda do stream é guardado para procurar o `usage` final. */ const CAUDA_MAXIMA = 16_384;
/**
 * Extrai o `usage` de um stream SSE (formato OpenAI-compatible).
 *
 * O bloco de uso vem no ÚLTIMO chunk. Linha parcial (chunk cortado no meio),
 * `[DONE]` e JSON inválido são IGNORADOS de propósito: um JSON incompleto não
 * pode virar número — vira ausência declarada, que é o que a etapa exige.
 */ export function extrairUsageDoStream(texto) {
  let achado = null;
  for (const linha of texto.split("\n")){
    const conteudo = linha.trim();
    if (!conteudo.startsWith("data:")) continue;
    const payload = conteudo.slice("data:".length).trim();
    if (payload === "" || payload === "[DONE]") continue;
    let objeto;
    try {
      objeto = JSON.parse(payload);
    } catch  {
      continue;
    }
    const uso = objeto?.usage;
    if (typeof uso !== "object" || uso === null) continue;
    const bruto = uso;
    achado = {
      inputTokens: Number(bruto.prompt_tokens ?? 0),
      outputTokens: Number(bruto.completion_tokens ?? 0)
    };
  }
  return achado;
}
/**
 * Embrulha o corpo de um stream para medir o que passa por ele, sem atrasar nem
 * alterar um byte do que o cliente recebe.
 *
 * Por que embrulhar em vez de registrar antes de devolver: num stream o consumo
 * só existe no FIM (o `usage` chega no último chunk) e o cancelamento só é
 * observável quando o cliente desliga. Registrar antes seria registrar um chute;
 * registrar depois do `return` nunca acontece — era exatamente o defeito: a
 * chamada paga de streaming não gerava linha nenhuma em `ai_usage_logs`.
 *
 * `aoTerminar` é chamado EXATAMENTE UMA VEZ — no fim, no cancelamento ou no
 * erro. O chamador deve entregar a promessa a `logAiUsageDetached` (que usa
 * `EdgeRuntime.waitUntil`) para o registro não se perder quando a função
 * encerrar.
 */ export function medirStream(corpo, aoTerminar) {
  if (corpo === null) return null;
  const leitor = corpo.getReader();
  const decodificador = new TextDecoder();
  let bytes = 0;
  let chunks = 0;
  let cauda = "";
  let encerrado = false;
  const encerrar = async (parcial)=>{
    if (encerrado) return;
    encerrado = true;
    await aoTerminar({
      completed: parcial.completed ?? false,
      cancelled: parcial.cancelled ?? false,
      bytes,
      chunks,
      usage: extrairUsageDoStream(cauda),
      error: parcial.error ?? null
    });
  };
  return new ReadableStream({
    async pull (controlador) {
      try {
        const { done, value } = await leitor.read();
        if (done) {
          controlador.close();
          await encerrar({
            completed: true
          });
          return;
        }
        if (value) {
          chunks += 1;
          bytes += value.byteLength;
          cauda = (cauda + decodificador.decode(value, {
            stream: true
          })).slice(-CAUDA_MAXIMA);
          controlador.enqueue(value);
        }
      } catch (erro) {
        const motivo = erro instanceof Error ? erro.message : String(erro);
        try {
          controlador.error(erro);
        } catch  {
        // Controlador já fechado: o que importa aqui é o registro do desfecho.
        }
        await encerrar({
          error: motivo
        });
      }
    },
    async cancel (motivo) {
      try {
        await leitor.cancel(motivo);
      } catch  {
      // Cancelar um stream já encerrado não é falha para quem cancela.
      }
      await encerrar({
        cancelled: true
      });
    }
  });
}
/** Estados que significam "não houve chamada paga ao provedor". */ const STATUS_SEM_CHAMADA = new Set([
  "denied",
  "skipped",
  "rate_limited",
  "budget_denied",
  // IA-050: tentativa bloqueada pelo circuito aberto — o provedor nem foi chamado.
  "circuit_open"
]);
/** A linha representa consumo REAL que deve entrar na conta? */ export function contaParaQuota(linha) {
  const status = (linha.status ?? "").toLowerCase();
  if (STATUS_SEM_CHAMADA.has(status)) {
    return {
      cobra: false,
      motivo: "sem_chamada_ao_provedor"
    };
  }
  if (linha.usageUnknown === true) {
    return {
      cobra: false,
      motivo: "sem_medicao"
    };
  }
  const entrada = linha.inputTokens ?? null;
  const saida = linha.outputTokens ?? null;
  if (entrada === null && saida === null) {
    return {
      cobra: false,
      motivo: "sem_medicao"
    };
  }
  // Falha e cancelamento COM medição cobram: o provedor foi chamado e consumiu.
  return {
    cobra: true,
    motivo: status === "" ? "medido" : "medido_" + status
  };
}
/** Identidade da AÇÃO: o id do clique; sem ele, o job é a melhor aproximação. */ export function identidadeDaAcao(linha) {
  if (linha.requestId) return "req:" + linha.requestId;
  if (linha.jobId) return "job:" + linha.jobId;
  return null;
}
/**
 * IA-054 — status que NÃO consomem a quota diária (nenhuma chamada ao provedor).
 * Exportado para a guarda filtrar no servidor com a MESMA lista desta regra.
 */ export const STATUS_FORA_DA_QUOTA = [
  ...STATUS_SEM_CHAMADA
];
/**
 * IA-054 — maior `attempt` que ainda conta como AÇÃO na quota. `attempt` só é
 * gravado pelo servidor (`ai_jobs.attempt_count`, que o `claim_ai_jobs`
 * incrementa: 1ª execução = 1); `attempt > 1` é retry da fila da MESMA ação.
 * Linha sem `attempt` (chamada direta por HTTP) conta.
 */ export const QUOTA_ATTEMPT_MAXIMO = 1;
/**
 * IA-054 — a linha consome quota? A quota conta AÇÃO, não cobrança, e usa SÓ
 * campos gerados pelo servidor — nunca `request_id` (vem do header do cliente:
 * repetir o mesmo uuid faria o dia inteiro valer 1 ação).
 *
 * - status sem chamada ao provedor (negada, rate limit, orçamento, circuito) = 0;
 * - retry da fila (`attempt > 1`) = 0 — a 1ª tentativa já contou a ação;
 * - todo o resto = 1 por linha, com ou sem tokens medidos. NÃO usa
 *   `contaParaQuota().cobra`: ação calculada (`registrarAcaoCalculada`,
 *   usage_unknown) ou stream sem medição virariam bypass.
 *
 * Fallback: o `ai-proxy` grava UMA linha por pedido (status `fallback` = quem
 * atendeu); não existe linha separada do salto, então ela conta como a ação.
 *
 * É a mesma regra que `enforceAiGuards` aplica como filtro no servidor
 * (contagem exata, sem baixar linhas); esta função existe para testá-la.
 */ export function linhaConsomeQuota(linha) {
  if (STATUS_SEM_CHAMADA.has((linha.status ?? "").toLowerCase())) return false;
  const tentativa = linha.attempt ?? null;
  return tentativa === null || tentativa <= QUOTA_ATTEMPT_MAXIMO;
}
/**
 * Reconcilia linhas de consumo em ações, tentativas, falhas e consumo.
 *
 * Propriedade que o aceite exige, e que os testes provam: **duas linhas do
 * mesmo `request_id` (origem que falhou + fallback que atendeu) são UMA ação e
 * DUAS tentativas** — não duas ações. E tokens nunca são somados a partir de
 * linha sem medição.
 */ export function reconciliarConsumo(linhas) {
  const vistas = new Set();
  const acoes = new Set();
  const tentativasPorAcao = new Map();
  const totais = {
    acoes: 0,
    tentativas: 0,
    sucessos: 0,
    falhas: 0,
    cancelamentos: 0,
    tokensMedidos: 0,
    linhasSemMedicao: 0,
    linhasCobradas: 0,
    acoesComMaisDeUmaTentativa: 0,
    linhasDuplicadasIgnoradas: 0,
    linhasSemIdentidadeDeAcao: 0
  };
  for (const linha of linhas){
    if (vistas.has(linha.id)) {
      totais.linhasDuplicadasIgnoradas += 1;
      continue;
    }
    vistas.add(linha.id);
    totais.tentativas += 1;
    const status = (linha.status ?? "").toLowerCase();
    // 'request_error' (IA-050) = erro HTTP do PEDIDO (4xx): a ação falhou e segue
    // contada como falha aqui — o circuito é quem ignora (não é queda do provedor).
    if (status === "error" || status === "request_error") totais.falhas += 1;
    else if (status === "cancelled") totais.cancelamentos += 1;
    else if (status === "success" || status === "fallback") totais.sucessos += 1;
    const acao = identidadeDaAcao(linha);
    if (acao === null) {
      totais.linhasSemIdentidadeDeAcao += 1;
    } else {
      if (!acoes.has(acao)) acoes.add(acao);
      tentativasPorAcao.set(acao, (tentativasPorAcao.get(acao) ?? 0) + 1);
    }
    const veredito = contaParaQuota(linha);
    if (veredito.cobra) {
      totais.linhasCobradas += 1;
      totais.tokensMedidos += (linha.inputTokens ?? 0) + (linha.outputTokens ?? 0);
    } else if (veredito.motivo === "sem_medicao") {
      totais.linhasSemMedicao += 1;
    }
  }
  totais.acoes = acoes.size;
  for (const quantidade of tentativasPorAcao.values()){
    if (quantidade > 1) totais.acoesComMaisDeUmaTentativa += 1;
  }
  return totais;
}
/**
 * IA-054 / IA-QUOTA-001 — registra UMA ação calculada (sem chamada ao modelo).
 *
 * O defeito que isto fecha: `enforceAiGuards` mede a quota diária CONTANDO
 * linhas de `ai_usage_logs` por (user_id, function_name) — mas os handlers
 * calculados (`ai-churn-analysis`, `ai-classify-tickets`) respondiam por regras
 * próprias e nunca gravavam a linha. A ação passava pela guarda e era invisível
 * para a quota: ação, tentativa e cobrança existiam no modelo (regras 1–5
 * acima), só não estavam ligadas ao contador real.
 *
 * A linha gravada aqui é honesta com a regra 3: o handler NÃO chamou provedor,
 * então não há tokens a cobrar — `usageUnknown: true` manda as colunas de token
 * como NULL e `contaParaQuota` devolve "sem_medicao" (fora da soma, nunca zero
 * falso). A linha vale como TENTATIVA/AÇÃO para a quota e para a reconciliação;
 * `requestId` (IA-051) dá a identidade da ação quando o cliente a envia.
 *
 * Deve ser chamada UMA vez por resposta da ação admitida pela guarda — negada
 * pela guarda não gera linha (regra 4: bloqueado por guarda não tem chamada).
 */ export async function registrarAcaoCalculada(acao) {
  await logAiUsageDetached({
    functionName: acao.functionName,
    userId: acao.userId,
    requestId: extractAiRequestId(acao.req),
    durationMs: Date.now() - acao.inicio,
    status: acao.resposta.ok ? "success" : "error",
    usageUnknown: true,
    metadata: {
      acao_calculada: true,
      ...acao.metadata ?? {}
    }
  });
}
function instante(valor) {
  const ms = valor instanceof Date ? valor.getTime() : Date.parse(valor);
  return Number.isFinite(ms) ? ms : Number.NaN;
}
/**
 * Tarifa vigente para (modelo, unidade) no instante `em`.
 *
 * Devolve `null` quando não há tarifa vigente — ausência declarada, porque um
 * preço inventado é pior que um custo desconhecido.
 */ export function tarifaAplicavel(tarifas, consulta) {
  const em = instante(consulta.em);
  if (!Number.isFinite(em)) return null;
  let escolhida = null;
  let inicioEscolhido = Number.NEGATIVE_INFINITY;
  for (const tarifa of tarifas){
    if (tarifa.model !== consulta.model || tarifa.unit !== consulta.unit) continue;
    const inicio = instante(tarifa.validFrom);
    if (!Number.isFinite(inicio) || inicio > em) continue;
    if (tarifa.validTo !== null && tarifa.validTo !== undefined) {
      const fim = instante(tarifa.validTo);
      if (!Number.isFinite(fim) || em >= fim) continue; // fim EXCLUSIVO
    }
    // Desempate DECLARADO, não dependente da ordem do array: com o mesmo início
    // de vigência podem coexistir a tarifa interna e a reconciliada com o
    // extrato. A reconciliada é o número conferido, então ela vence.
    const reconciliada = (tarifa.source ?? "internal") === "provider_statement" ? 1 : 0;
    const reconciliadaEscolhida = escolhida !== null && (escolhida.source ?? "internal") === "provider_statement" ? 1 : 0;
    const vence = escolhida === null || inicio > inicioEscolhido || inicio === inicioEscolhido && reconciliada > reconciliadaEscolhida;
    if (vence) {
      escolhida = tarifa;
      inicioEscolhido = inicio;
    }
  }
  return escolhida;
}
/**
 * Custo de uma chamada que tem tokens de entrada e de saída.
 *
 * Cobra cada ponta pelo preço dela e cai no preço único (`token`) só quando o
 * modelo não tem as duas tarifas — nesse caso `granularidade` diz qual caminho
 * foi usado, para o relatório nunca apresentar estimativa como medição.
 *
 * Sem nenhuma das duas: `custo: null` com motivo, jamais zero.
 */ export function calcularCustoPorPonta(tarifas, consulta) {
  const porPonta = (unidade, quantidade)=>calcularCusto(tarifas, {
      model: consulta.model,
      unit: unidade,
      em: consulta.em,
      quantidade
    });
  const entrada = porPonta("input_token", consulta.tokensIn);
  const saida = porPonta("output_token", consulta.tokensOut);
  if (entrada.custo !== null && saida.custo !== null) {
    if (entrada.moeda !== saida.moeda) {
      // Somar moedas diferentes é a única coisa pior que não somar.
      return {
        custo: null,
        moeda: null,
        tarifa: null,
        fonte: null,
        motivo: "moedas_divergentes",
        granularidade: null
      };
    }
    return {
      custo: Number((entrada.custo + saida.custo).toFixed(8)),
      moeda: entrada.moeda,
      tarifa: entrada.tarifa,
      fonte: entrada.fonte,
      motivo: consulta.tokensIn + consulta.tokensOut === 0 ? "zero_medido" : "calculado",
      granularidade: "entrada_saida"
    };
  }
  const unico = calcularCusto(tarifas, {
    model: consulta.model,
    unit: "token",
    em: consulta.em,
    quantidade: consulta.tokensIn + consulta.tokensOut
  });
  return {
    ...unico,
    granularidade: unico.custo === null ? null : "preco_unico"
  };
}
/**
 * Custo de `quantidade` unidades de (modelo, unidade) na data `em`.
 *
 * `quantidade` zero com tarifa aplicável é custo **zero medido** — diferente de
 * "não sei o preço", que devolve `custo: null`.
 */ export function calcularCusto(tarifas, consulta) {
  if (!Number.isFinite(consulta.quantidade) || consulta.quantidade < 0) {
    return {
      custo: null,
      moeda: null,
      tarifa: null,
      fonte: null,
      motivo: "quantidade_invalida"
    };
  }
  const tarifa = tarifaAplicavel(tarifas, consulta);
  if (tarifa === null) {
    return {
      custo: null,
      moeda: null,
      tarifa: null,
      fonte: null,
      motivo: "sem_tarifa_vigente"
    };
  }
  if (!Number.isFinite(tarifa.unitPrice) || tarifa.unitPrice < 0) {
    return {
      custo: null,
      moeda: null,
      tarifa: null,
      fonte: null,
      motivo: "tarifa_invalida"
    };
  }
  // Arredonda na menor fração praticável da coluna (8 casas): somar muitos
  // centésimos de fração gera centavo fantasma no relatório.
  const custo = Number((tarifa.unitPrice * consulta.quantidade).toFixed(8));
  return {
    custo,
    moeda: tarifa.currency,
    tarifa,
    fonte: tarifa.source ?? "internal",
    motivo: consulta.quantidade === 0 ? "zero_medido" : "calculado"
  };
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbImZpbGU6Ly8vaG9tZS9qb2FxdWltX2F0YWlkZXMvcHJvamV0b3MvX3dvcmt0cmVlcy9aYXBwX1dlYl9WMi9lMDIzLWV2b2x1dGlvbi1zY29wZS9zdXBhYmFzZS9mdW5jdGlvbnMvX3NoYXJlZC9haS11c2FnZS50cyJdLCJzb3VyY2VzQ29udGVudCI6WyIvKipcbiAqIFNoYXJlZCBBSSBVc2FnZSBMb2dnZXIgZm9yIEVkZ2UgRnVuY3Rpb25zLlxuICogTG9ncyB0b2tlbiBjb25zdW1wdGlvbiBwZXIgdXNlciB0byBhaV91c2FnZV9sb2dzIHRhYmxlLlxuICovXG5pbXBvcnQgeyBjcmVhdGVDbGllbnQgfSBmcm9tIFwibnBtOkBzdXBhYmFzZS9zdXBhYmFzZS1qc0AyLjg3LjFcIjtcbmltcG9ydCB7IE1PREFMSVRJRVMsIHR5cGUgQWlNb2RhbGl0eSB9IGZyb20gXCIuL2FpLWNhcGFiaWxpdGllcy50c1wiO1xuaW1wb3J0IHsgdmVyaWZ5SG1hY1NpZ25hdHVyZSB9IGZyb20gXCIuL2htYWMtdmFsaWRhdGlvbi50c1wiO1xuXG5pbnRlcmZhY2UgQWlVc2FnZUVudHJ5IHtcbiAgZnVuY3Rpb25OYW1lOiBzdHJpbmc7XG4gIHVzZXJJZD86IHN0cmluZyB8IG51bGw7XG4gIHByb2ZpbGVJZD86IHN0cmluZyB8IG51bGw7XG4gIG1vZGVsPzogc3RyaW5nIHwgbnVsbDtcbiAgaW5wdXRUb2tlbnM/OiBudW1iZXI7XG4gIG91dHB1dFRva2Vucz86IG51bWJlcjtcbiAgZHVyYXRpb25Ncz86IG51bWJlcjtcbiAgc3RhdHVzPzogc3RyaW5nO1xuICBlcnJvck1lc3NhZ2U/OiBzdHJpbmcgfCBudWxsO1xuICBtZXRhZGF0YT86IFJlY29yZDxzdHJpbmcsIHVua25vd24+O1xuICAvKipcbiAgICogSUEtMDUxIOKAlCBjb3JyZWxhw6fDo28gZGEgZXhlY3XDp8Ojby4gVmVyIGBub3JtYWxpemVDb3JyZWxhdGlvbklkYDogbyBjYW1wbyDDqVxuICAgKiB1dWlkIG91IG5hZGEuIEFjZWl0YXIgc3RyaW5nIGxpdnJlIGFxdWkgYWJyaXJpYSBhIHBvcnRhIHBhcmEgZ3JhdmFyIGUtbWFpbCxcbiAgICogdGVsZWZvbmUgb3UgaWQgZGUgY29udGF0byBkZW50cm8gZGUgdW0gbG9nIOKAlCBleGF0YW1lbnRlIG8gcXVlIGEgZXRhcGFcbiAgICogcHJvw61iZSAoXCJzZW0gdXNhciBkYWRvIHBlc3NvYWwgY29tbyBpZGVudGlmaWNhZG9yIGRlIGxvZ1wiKS5cbiAgICovXG4gIHJlcXVlc3RJZD86IHN0cmluZyB8IG51bGw7XG4gIC8qKiBJQS0wNTEg4oCUIGpvYiBkYSBmaWxhIHF1ZSBvcmlnaW5vdSBhIGV4ZWN1w6fDo28sIHF1YW5kbyB2ZWlvIGRvIHdvcmtlci4gKi9cbiAgam9iSWQ/OiBzdHJpbmcgfCBudWxsO1xuICAvKiogSUEtMDUxIOKAlCB0ZW50YXRpdmEgZG8gam9iIChgYWlfam9icy5hdHRlbXB0X2NvdW50YCkgbm8gbW9tZW50byBkYSBjaGFtYWRhLiAqL1xuICBhdHRlbXB0PzogbnVtYmVyIHwgbnVsbDtcblxuICAvKipcbiAgICogSUEtMDUyIOKAlCBST1RBIEVGRVRJVkE6IG8gcXVlIFJFQUxNRU5URSBhdGVuZGV1IGVzdGEgZXhlY3XDp8Ojby5cbiAgICpcbiAgICogQSBldGFwYSDDqSBleHBsw61jaXRhOiBcIm7Do28gaW5mZXJpciBwcm92ZWRvciBhcGVuYXMgcGVsYSBjb25maWd1cmHDp8OjbyBwYWRyw6NvXCIuXG4gICAqIFBvciBpc3NvIGVzdGVzIGNhbXBvcyBjYXJyZWdhbSBvIHF1ZSBvIHNlcnZpZG9yIE1FRElVIOKAlCBvIHByb3ZlZG9yIHF1ZSBmb2lcbiAgICogZXNjb2xoaWRvIGUgbyBtb2RlbG8gcXVlIGEgcmVzcG9zdGEgdHJvdXhlIOKAlCBlIGZpY2FtIE5VTE9TIHF1YW5kbyBhIGNoYW1hZGFcbiAgICogbmVtIGNoZWdvdSBhIHRlciBwcm92ZWRvciAoZmFsaGEgZGUgcm90ZWFtZW50bywgZW50cmFkYSBpbnbDoWxpZGEpLiBOdWxvIGFxdWlcbiAgICogw6kgaW5mb3JtYcOnw6NvOiBxdWVyIGRpemVyIFwibsOjbyBob3V2ZSByb3RhXCIsIG51bmNhIFwibsOjbyBjb25mZXJpXCIuXG4gICAqL1xuICBwcm92aWRlcklkPzogc3RyaW5nIHwgbnVsbDtcbiAgcHJvdmlkZXJUeXBlPzogc3RyaW5nIHwgbnVsbDtcbiAgcHJvdmlkZXJOYW1lPzogc3RyaW5nIHwgbnVsbDtcbiAgLyoqIEZpbmFsaWRhZGUgZGVjbGFyYWRhIHBlbG8gY2hhbWFkb3IgKGBBaVB1cnBvc2VgKS4gKi9cbiAgcHVycG9zZT86IHN0cmluZyB8IG51bGw7XG4gIC8qKiBNb2RhbGlkYWRlIGRhIGNoYW1hZGEgKGBBaU1vZGFsaXR5YCk6IHRleHRvLCB2aXPDo28gb3Ugw6F1ZGlvLiAqL1xuICBtb2RhbGl0eT86IHN0cmluZyB8IG51bGw7XG4gIC8qKiBNb2RlbG8gUEVESURPLiBPIGVmZXRpdm8gw6kgYSBjb2x1bmEgYG1vZGVsYCwgcXVlIHZlbSBkYSByZXNwb3N0YSBkbyBwcm92ZWRvci4gKi9cbiAgbW9kZWxSZXF1ZXN0ZWQ/OiBzdHJpbmcgfCBudWxsO1xuICAvKiogU2UgYSBleGVjdcOnw6NvIGZvaSBhdGVuZGlkYSBwb3IgdW0gcHJvdmVkb3IgZGUgZmFsbGJhY2suICovXG4gIGZhbGxiYWNrVXNlZD86IGJvb2xlYW4gfCBudWxsO1xuICAvKipcbiAgICogSUEtMDUzIOKAlCBjb25zdW1vIERFU0NPTkhFQ0lETyAobsOjbyBtZWRpZG8pLlxuICAgKlxuICAgKiBFeGlzdGUgcGFyYSBzZXBhcmFyIGRvaXMgY2Fzb3MgcXVlIGhvamUgY2FlbSBubyBtZXNtbyBuw7ptZXJvOiBcIm1lZGkgZSBkZXVcbiAgICogemVyb1wiIGUgXCJuw6NvIGNvbnNlZ3VpIG1lZGlyXCIuIEEgZXRhcGEgw6kgdGV4dHVhbDogbyBjYW1pbmhvIGRlIHN0cmVhbWluZyBuw6NvXG4gICAqIHBvZGUgXCJyZWNlYmVyIGN1c3RvIHplcm8gcG9yIGZhbHRhIGRlIGRhZG9zXCIuIFF1YW5kbyBpc3RvIMOpIGB0cnVlYCwgYXNcbiAgICogY29sdW5hcyBkZSB0b2tlbiB2w6NvICoqTlVMTCoqIChuw6NvIDApIGUgbyBgbWV0YWRhdGFgIG1hcmNhXG4gICAqIGB1c2FnZV91bmtub3duOiB0cnVlYCDigJQgcXVhbHF1ZXIgcmVsYXTDs3JpbyBxdWUgdHJhdGUgYXVzw6puY2lhIGNvbW8gemVyb1xuICAgKiBwYXNzYSBhIHRlciBjb21vIGRpc3Rpbmd1aXIsIGUgdW0gbsO6bWVybyBlc3RpbWFkbyBwb2RlIHNlciBncmF2YWRvIGVtXG4gICAqIGBtZXRhZGF0YS51c2FnZV9lc3RpbWF0ZWAgc2VtIHNlIHBhc3NhciBwb3IgbWVkacOnw6NvLlxuICAgKi9cbiAgdXNhZ2VVbmtub3duPzogYm9vbGVhbjtcbn1cblxuLyoqIEV4dHJhY3QgdG9rZW4gY291bnRzIGZyb20gT3BlbkFJLWNvbXBhdGlibGUgcmVzcG9uc2UgKi9cbmV4cG9ydCBmdW5jdGlvbiBleHRyYWN0VG9rZW5Vc2FnZShkYXRhOiBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPik6IHtcbiAgaW5wdXRUb2tlbnM6IG51bWJlcjtcbiAgb3V0cHV0VG9rZW5zOiBudW1iZXI7XG4gIG1vZGVsOiBzdHJpbmcgfCBudWxsO1xufSB7XG4gIGNvbnN0IHVzYWdlID0gZGF0YT8udXNhZ2UgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj4gfCB1bmRlZmluZWQ7XG4gIHJldHVybiB7XG4gICAgaW5wdXRUb2tlbnM6IE51bWJlcih1c2FnZT8ucHJvbXB0X3Rva2VucyA/PyAwKSxcbiAgICBvdXRwdXRUb2tlbnM6IE51bWJlcih1c2FnZT8uY29tcGxldGlvbl90b2tlbnMgPz8gMCksXG4gICAgbW9kZWw6IChkYXRhPy5tb2RlbCBhcyBzdHJpbmcpIHx8IG51bGwsXG4gIH07XG59XG5cbi8qKlxuICogSUEtMDUxIOKAlCBub3JtYWxpemEgdW0gaWRlbnRpZmljYWRvciBkZSBjb3JyZWxhw6fDo28uXG4gKlxuICogUmVncmEgw7puaWNhOiBzw7MgdXVpZCB2NC92MSBjYW7DtG5pY28gcGFzc2E7IHF1YWxxdWVyIG91dHJhIGNvaXNhIHZpcmEgYG51bGxgLlxuICogSXNzbyDDqSBvIGVuZm9yY2VtZW50IGRlIFwic2VtIGRhZG8gcGVzc29hbCBjb21vIGlkZW50aWZpY2Fkb3IgZGUgbG9nXCI6IHVtXG4gKiBlLW1haWwgKGBmdWxhbm9AeC5jb21gKSwgdW0gdGVsZWZvbmUgKGA1NTExOTk5OTk4ODg4YCkgb3UgbyBgY29udGFjdElkYCBkYVxuICogaWRlbnRpZGFkZSBkbyBJQS0wNDggbsOjbyBjYXNhbSBjb20gbyBmb3JtYXRvIGUgc8OjbyBkZXNjYXJ0YWRvcyDigJQgbyBjYW1wb1xuICogbnVuY2EgdmlyYSBkZXDDs3NpdG8gZGUgUElJIHBvciBkZXNjdWlkbyBkZSB1bSBjaGFtYWRvciBmdXR1cm8uXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBub3JtYWxpemVDb3JyZWxhdGlvbklkKHZhbHVlOiB1bmtub3duKTogc3RyaW5nIHwgbnVsbCB7XG4gIGlmICh0eXBlb2YgdmFsdWUgIT09IFwic3RyaW5nXCIpIHJldHVybiBudWxsO1xuICBjb25zdCB0cmltbWVkID0gdmFsdWUudHJpbSgpO1xuICBpZiAoIS9eWzAtOWEtZl17OH0tWzAtOWEtZl17NH0tWzAtOWEtZl17NH0tWzAtOWEtZl17NH0tWzAtOWEtZl17MTJ9JC9pLnRlc3QodHJpbW1lZCkpIHtcbiAgICByZXR1cm4gbnVsbDtcbiAgfVxuICByZXR1cm4gdHJpbW1lZC50b0xvd2VyQ2FzZSgpO1xufVxuXG4vKipcbiAqIElBLTA1MSDigJQgbm9ybWFsaXphIG8gbsO6bWVybyBkYSB0ZW50YXRpdmEuXG4gKlxuICogYGFpX2pvYnMuYXR0ZW1wdF9jb3VudGAgw6kgdW0gY29udGFkb3IgaW50ZWlybyBlIHBlcXVlbm87IGEgY29sdW5hIMOpXG4gKiBgc21hbGxpbnRgLiBWYWxvcmVzIGZvcmEgZGUgZmFpeGEgb3UgZnJhY2lvbsOhcmlvcyBzw6NvIGRlc2NhcnRhZG9zIGVtIHZleiBkZVxuICogZGVycnViYXIgbyBpbnNlcnQgZG8gbG9nIChyZWdpc3RyYXIgY29uc3VtbyBuw6NvIHBvZGUgZmFsaGFyIHBvciBtZXRhZGFkbykuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBub3JtYWxpemVBdHRlbXB0KHZhbHVlOiB1bmtub3duKTogbnVtYmVyIHwgbnVsbCB7XG4gIGlmICh2YWx1ZSA9PT0gbnVsbCB8fCB2YWx1ZSA9PT0gdW5kZWZpbmVkIHx8IHZhbHVlID09PSBcIlwiKSByZXR1cm4gbnVsbDtcbiAgY29uc3QgcGFyc2VkID0gTnVtYmVyKHZhbHVlKTtcbiAgaWYgKCFOdW1iZXIuaXNJbnRlZ2VyKHBhcnNlZCkgfHwgcGFyc2VkIDwgMCB8fCBwYXJzZWQgPiAzMjc2NykgcmV0dXJuIG51bGw7XG4gIHJldHVybiBwYXJzZWQ7XG59XG5cbi8qKiBUZXh0byBsaW1wbyBvdSBgbnVsbGAg4oCUIG51bmNhIHN0cmluZyB2YXppYSBuZW0gc29icmEgZGUgZXNwYcOnbyBubyBsb2cuICovXG5mdW5jdGlvbiB0ZXh0T3JOdWxsKHZhbHVlOiB1bmtub3duKTogc3RyaW5nIHwgbnVsbCB7XG4gIGlmICh0eXBlb2YgdmFsdWUgIT09IFwic3RyaW5nXCIpIHJldHVybiBudWxsO1xuICBjb25zdCB0cmltbWVkID0gdmFsdWUudHJpbSgpO1xuICByZXR1cm4gdHJpbW1lZCA9PT0gXCJcIiA/IG51bGwgOiB0cmltbWVkO1xufVxuXG4vKipcbiAqIElBLTA1MiDigJQgbW9kYWxpZGFkZSB2YWxpZGFkYSBjb250cmEgYSBsaXN0YSBjYW7DtG5pY2EgZGUgYGFpLWNhcGFiaWxpdGllcy50c2AuXG4gKlxuICogTWVzbWEgZm9udGUgZGUgdmVyZGFkZSBxdWUgbyByb3RlYWRvciB1c2EgcGFyYSBlc2NvbGhlciBvIHByb3ZlZG9yOiBzZSBhXG4gKiBtb2RhbGlkYWRlIG7Do28gZXN0w6EgbMOhLCBlbGEgbsOjbyBleGlzdGUg4oCUIGUgZ3JhdmFyIHVtIHZhbG9yIGxpdnJlIGFicmlyaWEgYVxuICogcG9ydGEgcGFyYSBvIGxvZyB2aXJhciBkZXDDs3NpdG8gZGUgc3RyaW5nIGFyYml0csOhcmlhLiBEZXNjb25oZWNpZGEgdmlyYVxuICogYG51bGxgIChhdXPDqm5jaWEgZGVjbGFyYWRhKSwgbnVuY2EgdW0gcGFscGl0ZS5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIG5vcm1hbGl6ZU1vZGFsaXR5KHZhbHVlOiB1bmtub3duKTogQWlNb2RhbGl0eSB8IG51bGwge1xuICBpZiAodHlwZW9mIHZhbHVlICE9PSBcInN0cmluZ1wiKSByZXR1cm4gbnVsbDtcbiAgY29uc3QgY2FuZGlkYXRvID0gdmFsdWUudHJpbSgpLnRvTG93ZXJDYXNlKCk7XG4gIHJldHVybiAoTU9EQUxJVElFUyBhcyByZWFkb25seSBzdHJpbmdbXSkuaW5jbHVkZXMoY2FuZGlkYXRvKVxuICAgID8gKGNhbmRpZGF0byBhcyBBaU1vZGFsaXR5KVxuICAgIDogbnVsbDtcbn1cblxuLyoqXG4gKiBJQS0wNTIg4oCUIG1vbnRhIG8gYG1ldGFkYXRhYCBkbyBsb2cgY29tIGEgUk9UQSBFRkVUSVZBIGFuZXhhZGEuXG4gKlxuICogUG9yIHF1ZSBhIHJvdGEgdml2ZSBhcXVpIGUgbsOjbyBlbSBjb2x1bmFzIHByw7NwcmlhczogcHJvbW92ZXIgY29sdW5hIG9icmlnYXJpYVxuICogYSByZWdlbmVyYXIgYHR5cGVzLnRzYCwgY2F0w6Fsb2dvIGUgbWFuaWZlc3RvIGRlIHNjaGVtYSwgZSBuZXN0ZSBwcm9qZXRvIGVzc2FcbiAqIHJlZ2VuZXJhw6fDo28gZGVwZW5kZSBkZSBjcmVkZW5jaWFsIHF1ZSBvcyBjaGF0cyBuw6NvIHTDqm0g4oCUIGZvaSBqdXN0YW1lbnRlIHVtYVxuICogbWlncmF0aW9uIGFwbGljYWRhIHNlbSBvcyBkZXJpdmFkb3Mgbm8gcmVwbyBxdWUgZGVpeG91IG8gREIgTGl2ZSBHdWFyZFxuICogdmVybWVsaG8gbmEgbWFpbi4gQSByb3RhIMOpIGRhZG8gbm92byBkZSBhdWRpdG9yaWE6IGVudHJhIGFnb3JhLCBzZW0gdHJhdmFyIG9cbiAqIHBpcGVsaW5lLCBlIGEgcHJvbW/Dp8OjbyBhIGNvbHVuYSAoY29tIMOtbmRpY2UgcGFyYSBvcyByZWxhdMOzcmlvcyBkYSBJQS0wNTUvMDU2KVxuICogZmljYSByZWdpc3RyYWRhIGNvbW8gcGVuZMOqbmNpYSBkZWNsYXJhZGEuXG4gKlxuICogUHJlY2Vkw6puY2lhOiBhIHJvdGEgTUVESURBIHBlbG8gc2Vydmlkb3IgdmVuY2UgY2hhdmUgaG9tw7RuaW1hIGRvIGNoYW1hZG9yIOKAlFxuICogdW0gY2hhbWFkb3IgbsOjbyBwb2RlIFwiaW52ZW50YXJcIiBvIHByb3ZlZG9yIHF1ZSBhdGVuZGV1LiBBcyBkZW1haXMgY2hhdmVzIHF1ZVxuICogbyBjaGFtYWRvciBtYW5kb3Ugc8OjbyBwcmVzZXJ2YWRhcy5cbiAqL1xuZnVuY3Rpb24gYnVpbGRVc2FnZU1ldGFkYXRhKGVudHJ5OiBBaVVzYWdlRW50cnkpOiBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPiB7XG4gIGNvbnN0IHJvdGE6IFJlY29yZDxzdHJpbmcsIHVua25vd24+ID0ge1xuICAgIGZhbGxiYWNrX3VzZWQ6IGVudHJ5LmZhbGxiYWNrVXNlZCA9PT0gdHJ1ZSxcbiAgfTtcbiAgLy8gSUEtMDUzIOKAlCBjb25zdW1vIG7Do28gbWVkaWRvIMOpIERFQ0xBUkFETywgbsOjbyBzaWxlbmNpYWRvOiBxdWVtIGzDqiBhIGxpbmhhXG4gIC8vIHNhYmUgcXVlIG8gbsO6bWVybyBuw6NvIGV4aXN0ZSAoZW0gdmV6IGRlIHN1cG9yIHF1ZSBmb2kgemVybykuXG4gIGlmIChlbnRyeS51c2FnZVVua25vd24gPT09IHRydWUpIHtcbiAgICByb3RhLnVzYWdlX3Vua25vd24gPSB0cnVlO1xuICB9XG4gIGNvbnN0IG1lZGlkYXM6IFJlY29yZDxzdHJpbmcsIHVua25vd24+ID0ge1xuICAgIHByb3ZpZGVyX2lkOiBub3JtYWxpemVDb3JyZWxhdGlvbklkKGVudHJ5LnByb3ZpZGVySWQpLFxuICAgIHByb3ZpZGVyX3R5cGU6IHRleHRPck51bGwoZW50cnkucHJvdmlkZXJUeXBlKSxcbiAgICBwcm92aWRlcl9uYW1lOiB0ZXh0T3JOdWxsKGVudHJ5LnByb3ZpZGVyTmFtZSksXG4gICAgcHVycG9zZTogdGV4dE9yTnVsbChlbnRyeS5wdXJwb3NlKSxcbiAgICBtb2RhbGl0eTogbm9ybWFsaXplTW9kYWxpdHkoZW50cnkubW9kYWxpdHkpLFxuICAgIG1vZGVsX3JlcXVlc3RlZDogdGV4dE9yTnVsbChlbnRyeS5tb2RlbFJlcXVlc3RlZCksXG4gIH07XG4gIGZvciAoY29uc3QgW2NoYXZlLCB2YWxvcl0gb2YgT2JqZWN0LmVudHJpZXMobWVkaWRhcykpIHtcbiAgICAvLyBOdWxvIE7Dg08gc29icmVzY3JldmU6IG8gY2hhbWFkb3IgcG9kZSBzYWJlciBhbGdvIHF1ZSBvIHJlZ2lzdHJhZG9yIG7Do28uXG4gICAgaWYgKHZhbG9yICE9PSBudWxsKSByb3RhW2NoYXZlXSA9IHZhbG9yO1xuICB9XG4gIHJldHVybiB7IC4uLihlbnRyeS5tZXRhZGF0YSA/PyB7fSksIC4uLnJvdGEgfTtcbn1cblxuLyoqIElBLTA1MSDigJQgaGVhZGVyIGVtIHF1ZSBvIGNsaWVudGUgbWFuZGEgbyBpZCBvcGFjbyBkYSBvcGVyYcOnw6NvIGRlIElBLiAqL1xuZXhwb3J0IGNvbnN0IEFJX1JFUVVFU1RfSURfSEVBREVSID0gXCJ4LWFpLXJlcXVlc3QtaWRcIjtcblxuLyoqIElBLTA1MSDigJQgbMOqIG8gaWQgZGUgY29ycmVsYcOnw6NvIGVudmlhZG8gcGVsbyBjbGllbnRlICh1dWlkIG91IG5hZGEpLiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGV4dHJhY3RBaVJlcXVlc3RJZChyZXE6IFJlcXVlc3QpOiBzdHJpbmcgfCBudWxsIHtcbiAgcmV0dXJuIG5vcm1hbGl6ZUNvcnJlbGF0aW9uSWQocmVxLmhlYWRlcnMuZ2V0KEFJX1JFUVVFU1RfSURfSEVBREVSKSk7XG59XG5cbi8qKiBFeHRyYWN0IHVzZXIgSUQgZnJvbSBBdXRob3JpemF0aW9uIGhlYWRlciAoSldUKSAqL1xuZXhwb3J0IGZ1bmN0aW9uIGV4dHJhY3RVc2VySWRGcm9tUmVxdWVzdChyZXE6IFJlcXVlc3QpOiBzdHJpbmcgfCBudWxsIHtcbiAgdHJ5IHtcbiAgICBjb25zdCBhdXRoSGVhZGVyID0gcmVxLmhlYWRlcnMuZ2V0KCdhdXRob3JpemF0aW9uJyk7XG4gICAgaWYgKCFhdXRoSGVhZGVyKSByZXR1cm4gbnVsbDtcbiAgICBjb25zdCB0b2tlbiA9IGF1dGhIZWFkZXIucmVwbGFjZSgnQmVhcmVyICcsICcnKTtcbiAgICAvLyBEZWNvZGUgSldUIHBheWxvYWQgKG5vIHZlcmlmaWNhdGlvbiBuZWVkZWQsIGp1c3QgZXh0cmFjdGlvbilcbiAgICBjb25zdCBwYXJ0cyA9IHRva2VuLnNwbGl0KCcuJyk7XG4gICAgaWYgKHBhcnRzLmxlbmd0aCA8IDIpIHJldHVybiBudWxsO1xuICAgIGNvbnN0IHBheWxvYWQgPSBKU09OLnBhcnNlKGF0b2IocGFydHNbMV0ucmVwbGFjZSgvLS9nLCAnKycpLnJlcGxhY2UoL18vZywgJy8nKSkpO1xuICAgIHJldHVybiBwYXlsb2FkLnN1YiB8fCBudWxsO1xuICB9IGNhdGNoIHtcbiAgICByZXR1cm4gbnVsbDtcbiAgfVxufVxuXG4vKiogUmVzb2x2ZSBwcm9maWxlX2lkIGZyb20gdXNlcl9pZCB2aWEgcHJvZmlsZXMgdGFibGUgKi9cbi8vIGRlbm8tbGludC1pZ25vcmUgbm8tZXhwbGljaXQtYW55XG5hc3luYyBmdW5jdGlvbiByZXNvbHZlUHJvZmlsZUlkKFxuICBzdXBhYmFzZTogYW55LFxuICB1c2VySWQ6IHN0cmluZyB8IG51bGwgfCB1bmRlZmluZWRcbik6IFByb21pc2U8c3RyaW5nIHwgbnVsbD4ge1xuICBpZiAoIXVzZXJJZCkgcmV0dXJuIG51bGw7XG4gIHRyeSB7XG4gICAgY29uc3QgeyBkYXRhIH0gPSBhd2FpdCBzdXBhYmFzZVxuICAgICAgLmZyb20oJ3Byb2ZpbGVzJylcbiAgICAgIC5zZWxlY3QoJ2lkJylcbiAgICAgIC5lcSgndXNlcl9pZCcsIHVzZXJJZClcbiAgICAgIC5saW1pdCgxKVxuICAgICAgLm1heWJlU2luZ2xlKCk7XG4gICAgcmV0dXJuIChkYXRhIGFzIFJlY29yZDxzdHJpbmcsIHVua25vd24+KT8uaWQgYXMgc3RyaW5nIHx8IG51bGw7XG4gIH0gY2F0Y2gge1xuICAgIHJldHVybiBudWxsO1xuICB9XG59XG5cbi8qKlxuICogYEVkZ2VSdW50aW1lYCDDqSB1bSBnbG9iYWwgZG8gcnVudGltZSBkbyBTdXBhYmFzZSBFZGdlIEZ1bmN0aW9ucyBlIHBvZGUgTsODT1xuICogZXhpc3RpciBubyBEZW5vIGxvY2FsIG5lbSBuYSBzdcOtdGUgZGUgdGVzdGVzLiBEZWNsYXJhbW9zIG8gdGlwbyAob3BjaW9uYWwpXG4gKiBhcGVuYXMgcGFyYSBwb2RlciBjaGVjw6EtbG8gY29tIHNlZ3VyYW7Dp2EgZGUgdGlwb3M7IGVtIHJ1bnRpbWUgYSByZWZlcsOqbmNpYVxuICogcmVzb2x2ZSBwYXJhIG8gZ2xvYmFsLCBlIGEgZ3VhcmRhIGFiYWl4byB0cmF0YSBvIGNhc28gZGUgZWxlIG7Do28gZXhpc3Rpci5cbiAqL1xuZGVjbGFyZSBjb25zdCBFZGdlUnVudGltZTogeyB3YWl0VW50aWw/OiAocHJvbWlzZTogUHJvbWlzZTx1bmtub3duPikgPT4gdm9pZCB9IHwgdW5kZWZpbmVkO1xuXG4vKipcbiAqIExvZyBBSSB1c2FnZSBXSVRIT1VUIGJsb2NraW5nIHRoZSByZXNwb25zZSBhbmQgV0lUSE9VVCBsb3NpbmcgdGhlIHJlY29yZC5cbiAqXG4gKiBgbG9nQWlVc2FnZWAgY29udGludWEgc2VuZG8gQUdVQVJEQURBIHBlbG8gY2hhbWFkb3IuIEVzdGEgdmFyaWFudGUgZXhpc3RlIHBhcmFcbiAqIG9zIHBvbnRvcyBlbSBxdWUgYSByZXNwb3N0YSBhbyB1c3XDoXJpbyBuw6NvIHBvZGUgZXNwZXJhciBvIGluc2VydCAoZXguOiBvXG4gKiBgYWktcHJveHlgKS4gRW0gdmV6IGRlIGRlc2NhcnRhciBhIHByb21lc3NhIGNvbSBgdm9pZGAg4oCUIG8gcXVlIHRyYW5zZm9ybWEgb1xuICogY29uc3VtbyBQQUdPIGVtIHJlZ2lzdHJvIHBlcmRpZG8gc2UgYSBmdW7Dp8OjbyBlbmNlcnJhciBhbnRlcyBkbyBpbnNlcnQg4oCUXG4gKiByZWdpc3RyYW1vcyBhIHByb21lc3NhIGVtIGBFZGdlUnVudGltZS53YWl0VW50aWxgIHF1YW5kbyBvIHJ1bnRpbWUgbyBvZmVyZWNlLFxuICogcGFyYSBxdWUgYSBmdW7Dp8OjbyBzw7MgZW5jZXJyZSBhcMOzcyBvIGluc2VydCBjb25jbHVpci4gUXVhbmRvIGB3YWl0VW50aWxgIE7Dg09cbiAqIGV4aXN0ZSAoRGVubyBsb2NhbC90ZXN0ZSksIGNhw61tb3Mgbm8gYGF3YWl0YCwgZ2FyYW50aW5kbyBhIGdyYXZhw6fDo28gZGUgZm9ybWFcbiAqIHPDrW5jcm9uYSBhbyBjaGFtYWRvci4gQSBwcm9tZXNzYSBOVU5DQSDDqSBkZXNjYXJ0YWRhOiDDqSBleGF0YW1lbnRlIGVzc2VcbiAqIHZhemFtZW50byBxdWUgZXN0YSBmdW7Dp8OjbyBjb3JyaWdlLlxuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gbG9nQWlVc2FnZURldGFjaGVkKGVudHJ5OiBBaVVzYWdlRW50cnkpOiBQcm9taXNlPHZvaWQ+IHtcbiAgY29uc3QgcHJvbWlzZSA9IGxvZ0FpVXNhZ2UoZW50cnkpO1xuICBpZiAodHlwZW9mIEVkZ2VSdW50aW1lICE9PSBcInVuZGVmaW5lZFwiICYmIHR5cGVvZiBFZGdlUnVudGltZS53YWl0VW50aWwgPT09IFwiZnVuY3Rpb25cIikge1xuICAgIEVkZ2VSdW50aW1lLndhaXRVbnRpbChwcm9taXNlKTtcbiAgICByZXR1cm47XG4gIH1cbiAgYXdhaXQgcHJvbWlzZTtcbn1cblxuLyoqXG4gKiBSMi1BUEktMDMyIOKAlCBjb25zdW1vIFJFQUwgZG8gZGlhZ27Ds3N0aWNvIGRlIHByb3ZlZG9yIGRvIGBhaS1wcm94eWAgKGB0ZXN0OiB0cnVlYCkuXG4gKlxuICogTyBkaWFnbsOzc3RpY28gY2hhbWEgbyBwcm92ZWRvciBERSBWRVJEQURFIChjaGFtYWRhIHBhZ2EpIHPDsyBwYXJhIHZlcmlmaWNhclxuICogY29uZWN0aXZpZGFkZTsgcG9yIGlzc28gbyBjb25zdW1vIHRlbSBkZSBzZXIgcmVnaXN0cmFkbyBtZXNtbyBmaWNhbmRvIGZvcmEgZGFcbiAqIGNvdGEgZGnDoXJpYSBkbyBndWFyZC4gQSBsaW5oYSBsZXZhIGZpbmFsaWRhZGUgUFLDk1BSSUEgKGBwcm92aWRlcl90ZXN0YCkgZSBvXG4gKiBgcHJvdmlkZXJfaWRgIGVmZXRpdmFtZW50ZSB0ZXN0YWRvIOKAlCBudW5jYSBzZSBjb25mdW5kZSBjb20gZ2VyYcOnw6NvXG4gKiBvcGVyYWNpb25hbC4gYHVzYWdlVW5rbm93bmAgcHJlc2VydmEgbyB0cmktZXN0YWRvIGRhIElBLTA1MzogcXVhbmRvIG8gc3RyZWFtXG4gKiBvdSBhIGZhbGhhIGltcGVkZW0gYSBtZWRpw6fDo28sIG9zIHRva2VucyB2w6NvIE5VTEwsIG51bmNhIHplcm8uXG4gKi9cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiByZWdpc3RyYXJDb25zdW1vRGVEaWFnbm9zdGljbyhkaWFnOiB7XG4gIHVzZXJJZD86IHN0cmluZyB8IG51bGw7XG4gIHByb3ZpZGVySWQ/OiBzdHJpbmcgfCBudWxsO1xuICBwcm92aWRlclR5cGU/OiBzdHJpbmcgfCBudWxsO1xuICBwcm92aWRlck5hbWU/OiBzdHJpbmcgfCBudWxsO1xuICBtb2RlbD86IHN0cmluZyB8IG51bGw7XG4gIG9rOiBib29sZWFuO1xuICBjb2RlPzogc3RyaW5nIHwgbnVsbDtcbiAgaW5wdXRUb2tlbnM/OiBudW1iZXIgfCBudWxsO1xuICBvdXRwdXRUb2tlbnM/OiBudW1iZXIgfCBudWxsO1xuICB1c2FnZVVua25vd24/OiBib29sZWFuO1xuICBkdXJhdGlvbk1zOiBudW1iZXI7XG4gIHJlcXVlc3RJZD86IHN0cmluZyB8IG51bGw7XG59KTogUHJvbWlzZTx2b2lkPiB7XG4gIGF3YWl0IGxvZ0FpVXNhZ2VEZXRhY2hlZCh7XG4gICAgZnVuY3Rpb25OYW1lOiAnYWktcHJveHknLFxuICAgIHVzZXJJZDogZGlhZy51c2VySWQgPz8gbnVsbCxcbiAgICBwcm92aWRlcklkOiBkaWFnLnByb3ZpZGVySWQgPz8gbnVsbCxcbiAgICBwcm92aWRlclR5cGU6IGRpYWcucHJvdmlkZXJUeXBlID8/IG51bGwsXG4gICAgcHJvdmlkZXJOYW1lOiBkaWFnLnByb3ZpZGVyTmFtZSA/PyBudWxsLFxuICAgIHB1cnBvc2U6ICdwcm92aWRlcl90ZXN0JyxcbiAgICBtb2RhbGl0eTogJ3RleHQnLFxuICAgIG1vZGVsUmVxdWVzdGVkOiBudWxsLFxuICAgIG1vZGVsOiBkaWFnLm1vZGVsID8/IG51bGwsXG4gICAgaW5wdXRUb2tlbnM6IGRpYWcuaW5wdXRUb2tlbnMgPz8gdW5kZWZpbmVkLFxuICAgIG91dHB1dFRva2VuczogZGlhZy5vdXRwdXRUb2tlbnMgPz8gdW5kZWZpbmVkLFxuICAgIHVzYWdlVW5rbm93bjogZGlhZy51c2FnZVVua25vd24sXG4gICAgZHVyYXRpb25NczogZGlhZy5kdXJhdGlvbk1zLFxuICAgIHN0YXR1czogZGlhZy5vayA/ICdzdWNjZXNzJyA6ICdlcnJvcicsXG4gICAgZXJyb3JNZXNzYWdlOiBkaWFnLm9rID8gbnVsbCA6IChkaWFnLmNvZGUgPz8gbnVsbCksXG4gICAgcmVxdWVzdElkOiBkaWFnLnJlcXVlc3RJZCA/PyBudWxsLFxuICAgIG1ldGFkYXRhOiB7IHByb3ZpZGVyX3Rlc3Q6IHRydWUsIHRlc3RfY29kZTogZGlhZy5jb2RlID8/IG51bGwgfSxcbiAgfSk7XG59XG5cbi8vIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuLy8gSUEtVElNRU9VVC0wMDEg4oCUIGxvZyBlc3NlbmNpYWwgZHVyw6F2ZWwgY29tIHBlbmTDqm5jaWEgbmEgb3V0Ym94XG4vLyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbi8vIE1hbnTDqW0gYSBiYXNlIGRlIDNhYmRhMDM3MjogY2hhdmUgZXN0w6F2ZWwgZSByZXRlbnRhdGl2YSBzw7MgZG8gdHJhbnNpdMOzcmlvLlxuLy8gQSBkaWZlcmVuw6dhIMOpIGEgZ2FyYW50aWEgZXhpZ2lkYSBwZWxvIHNjaGVtYSBwYWk6IHRvZGEgZmFsaGEgcmVtYW5lc2NlbnRlIHZhaVxuLy8gcGFyYSBgYWlfdXNhZ2Vfb3V0Ym94YCwgZSBvIHJlcHJvY2Vzc2FtZW50byBsw6ogYSBwcsOzcHJpYSBmaWxhIGUgc8OzIGTDoSBiYWl4YVxuLy8gZGVwb2lzIGRlIGNvbmZpcm1hciBhIGVudHJlZ2EgZW0gYGFpX3VzYWdlX2xvZ3NgLlxuXG4vKiogVGV0byBkZSB0ZW50YXRpdmFzIGRvIGluc2VydCBkbyBsb2cgZXNzZW5jaWFsICgxICsgcmVlbnZpb3MpLiAqL1xuY29uc3QgTUFYX1RFTlRBVElWQVNfTE9HID0gMztcblxuLyoqXG4gKiBUZXRvIGRlIHJlcHJvY2Vzc2FtZW50b3MgZGUgdW1hIHBlbmTDqm5jaWEgZGEgb3V0Ym94LiBBY2ltYSBkZWxlIGEgcGVuZMOqbmNpYVxuICogcmVjZWJlIEJBSVhBIEVYUEzDjUNJVEEgKGBtb3Rpdm9gICsgYHByb2Nlc3NlZF9hdGApOiB1bWEgbGluaGEgdmVuZW5vc2EgbsOjb1xuICogcG9kZSBmaWNhciBwYXJhIHNlbXByZSBuYSBmcmVudGUgZGEgZmlsYSBibG9xdWVhbmRvIHBlbmTDqm5jaWFzIHbDoWxpZGFzLlxuICovXG5jb25zdCBNQVhfVEVOVEFUSVZBU19SRVBST0NFU1NPID0gNTtcblxuLyoqXG4gKiBDaGF2ZSBkZSBpZGVtcG90w6puY2lhIGRhIGxpbmhhIGRlIGxvZzogU0hBLTI1NiBoZXggZG9zIGNhbXBvcyBlc3TDoXZlaXMuXG4gKiBPIHByw7NwcmlvIGBtZXRhZGF0YS5sb2dfa2V5YCBuw6NvIGVudHJhIG5vIGPDoWxjdWxvLlxuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gY2hhdmVEZUxvZyhsaW5oYTogUmVjb3JkPHN0cmluZywgdW5rbm93bj4pOiBQcm9taXNlPHN0cmluZz4ge1xuICBjb25zdCBtZXRhZGF0YSA9IChsaW5oYS5tZXRhZGF0YSA/PyB7fSkgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj47XG4gIGNvbnN0IHByb3ZpZGVyOiBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPiA9IHt9O1xuICBmb3IgKGNvbnN0IGNoYXZlIG9mIE9iamVjdC5rZXlzKG1ldGFkYXRhKS5maWx0ZXIoKGspID0+IGsuc3RhcnRzV2l0aChcInByb3ZpZGVyX1wiKSkuc29ydCgpKSB7XG4gICAgcHJvdmlkZXJbY2hhdmVdID0gbWV0YWRhdGFbY2hhdmVdO1xuICB9XG4gIGNvbnN0IGVzdGF2ZWwgPSB7XG4gICAgZnVuY3Rpb25fbmFtZTogbGluaGEuZnVuY3Rpb25fbmFtZSA/PyBudWxsLFxuICAgIHVzZXJfaWQ6IGxpbmhhLnVzZXJfaWQgPz8gbnVsbCxcbiAgICBtb2RlbDogbGluaGEubW9kZWwgPz8gbnVsbCxcbiAgICBpbnB1dF90b2tlbnM6IGxpbmhhLmlucHV0X3Rva2VucyA/PyBudWxsLFxuICAgIG91dHB1dF90b2tlbnM6IGxpbmhhLm91dHB1dF90b2tlbnMgPz8gbnVsbCxcbiAgICBkdXJhdGlvbl9tczogbGluaGEuZHVyYXRpb25fbXMgPz8gbnVsbCxcbiAgICBzdGF0dXM6IGxpbmhhLnN0YXR1cyA/PyBudWxsLFxuICAgIGVycm9yX21lc3NhZ2U6IGxpbmhhLmVycm9yX21lc3NhZ2UgPz8gbnVsbCxcbiAgICByZXF1ZXN0X2lkOiBsaW5oYS5yZXF1ZXN0X2lkID8/IG51bGwsXG4gICAgam9iX2lkOiBsaW5oYS5qb2JfaWQgPz8gbnVsbCxcbiAgICBhdHRlbXB0OiBsaW5oYS5hdHRlbXB0ID8/IG51bGwsXG4gICAgcHJvdmlkZXIsXG4gIH07XG4gIGNvbnN0IHJlc3VtbyA9IGF3YWl0IGNyeXB0by5zdWJ0bGUuZGlnZXN0KFxuICAgIFwiU0hBLTI1NlwiLFxuICAgIG5ldyBUZXh0RW5jb2RlcigpLmVuY29kZShKU09OLnN0cmluZ2lmeShlc3RhdmVsKSksXG4gICk7XG4gIHJldHVybiBbLi4ubmV3IFVpbnQ4QXJyYXkocmVzdW1vKV0ubWFwKChiKSA9PiBiLnRvU3RyaW5nKDE2KS5wYWRTdGFydCgyLCBcIjBcIikpLmpvaW4oXCJcIik7XG59XG5cbmZ1bmN0aW9uIGNhYmVjYWxob3NSZXN0KHNlcnZpY2VSb2xlS2V5OiBzdHJpbmcpOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+IHtcbiAgcmV0dXJuIHtcbiAgICBhcGlrZXk6IHNlcnZpY2VSb2xlS2V5LFxuICAgIEF1dGhvcml6YXRpb246IGBCZWFyZXIgJHtzZXJ2aWNlUm9sZUtleX1gLFxuICAgIFwiQ29udGVudC1UeXBlXCI6IFwiYXBwbGljYXRpb24vanNvblwiLFxuICB9O1xufVxuXG5jb25zdCBDT0RJR09TX1RSQU5TSVRPUklPU19ERV9MT0cgPSBuZXcgU2V0KFtcbiAgXCIwODAwMFwiLFxuICBcIjA4MDAzXCIsXG4gIFwiMDgwMDZcIixcbiAgXCI1MzMwMFwiLFxuICBcIjU3MDE0XCIsXG4gIFwiNTdQMDFcIixcbiAgXCI1N1AwMlwiLFxuICBcIjU3UDAzXCIsXG4gIFwiNTgwMDBcIixcbiAgXCI1ODAzMFwiLFxuXSk7XG5cbmV4cG9ydCBmdW5jdGlvbiBjbGFzc2lmaWNhclN0YXR1c0RvRXJyb0RlTG9nKGVycm9yOiB7IHN0YXR1cz86IHVua25vd247IGNvZGU/OiB1bmtub3duIH0pOiBudW1iZXIge1xuICBjb25zdCBzdGF0dXNCcnV0byA9IGVycm9yLnN0YXR1cztcbiAgY29uc3Qgc3RhdHVzID0gdHlwZW9mIHN0YXR1c0JydXRvID09PSBcIm51bWJlclwiID8gc3RhdHVzQnJ1dG8gOiBOdW1iZXIoc3RhdHVzQnJ1dG8pO1xuICBpZiAoTnVtYmVyLmlzSW50ZWdlcihzdGF0dXMpICYmIHN0YXR1cyA+PSAxMDAgJiYgc3RhdHVzIDw9IDU5OSkgcmV0dXJuIHN0YXR1cztcblxuICBjb25zdCBjb2RlID0gdHlwZW9mIGVycm9yLmNvZGUgPT09IFwic3RyaW5nXCIgPyBlcnJvci5jb2RlLnRyaW0oKS50b1VwcGVyQ2FzZSgpIDogXCJcIjtcbiAgaWYgKENPRElHT1NfVFJBTlNJVE9SSU9TX0RFX0xPRy5oYXMoY29kZSkpIHJldHVybiA1MDM7XG4gIGlmICgvXlBHUlNUXFxkKyQvdS50ZXN0KGNvZGUpIHx8IC9eWzAtOUEtWl17NX0kL3UudGVzdChjb2RlKSkgcmV0dXJuIDQwMDtcblxuICAvLyBTZW0gc3RhdHVzL2PDs2RpZ28gcmVjb25oZWNpZG8sIHBlcm1hbmVjZSB0cmFuc2l0w7NyaW86IG1lbGhvciByZXRlbnRhciBlXG4gIC8vIGVuZmlsZWlyYXIgbmEgb3V0Ym94IGRvIHF1ZSBjbGFzc2lmaWNhciBjb21vIHBlcmRhIHBlcm1hbmVudGUgc2VtIGV2aWTDqm5jaWEuXG4gIHJldHVybiA1MDM7XG59XG5cbmludGVyZmFjZSBSZXN1bHRhZG9JbnNlcnRMb2dFc3NlbmNpYWwge1xuICBvazogYm9vbGVhbjtcbiAgc3RhdHVzOiBudW1iZXI7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIGluc2VyaXJMaW5oYURlTG9nKFxuICB1cmw6IHN0cmluZyxcbiAgY2hhdmU6IHN0cmluZyxcbiAgbGluaGE6IFJlY29yZDxzdHJpbmcsIHVua25vd24+LFxuKTogUHJvbWlzZTxSZXN1bHRhZG9JbnNlcnRMb2dFc3NlbmNpYWw+IHtcbiAgY29uc3Qgc3VwYWJhc2UgPSBjcmVhdGVDbGllbnQodXJsLCBjaGF2ZSk7XG4gIGNvbnN0IHsgZXJyb3IgfSA9IGF3YWl0IHN1cGFiYXNlLmZyb20oXCJhaV91c2FnZV9sb2dzXCIpLmluc2VydChsaW5oYSk7XG4gIGlmICghZXJyb3IpIHJldHVybiB7IG9rOiB0cnVlLCBzdGF0dXM6IDIwMSB9O1xuXG4gIHJldHVybiB7XG4gICAgb2s6IGZhbHNlLFxuICAgIHN0YXR1czogY2xhc3NpZmljYXJTdGF0dXNEb0Vycm9EZUxvZyhlcnJvciBhcyB7IHN0YXR1cz86IHVua25vd247IGNvZGU/OiB1bmtub3duIH0pLFxuICB9O1xufVxuXG4vKiogSMOhIGxpbmhhIGNvbSBlc3RhIGBsb2dfa2V5YD8gTGFuw6dhIHF1YW5kbyBhIHByw7NwcmlhIGNoZWNhZ2VtIGZhbGhhLiAqL1xuYXN5bmMgZnVuY3Rpb24gZXhpc3RlTGluaGFEZUxvZyh1cmw6IHN0cmluZywgY2hhdmU6IHN0cmluZywgbG9nS2V5OiBzdHJpbmcpOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgY29uc3QgcmVzcG9zdGEgPSBhd2FpdCBmZXRjaChcbiAgICBgJHt1cmx9L3Jlc3QvdjEvYWlfdXNhZ2VfbG9ncz9zZWxlY3Q9aWQmbWV0YWRhdGEtJTNFJTNFbG9nX2tleT1lcS4ke2VuY29kZVVSSUNvbXBvbmVudChsb2dLZXkpfSZsaW1pdD0xYCxcbiAgICB7IGhlYWRlcnM6IGNhYmVjYWxob3NSZXN0KGNoYXZlKSB9LFxuICApO1xuICBjb25zdCBjb3JwbyA9IGF3YWl0IHJlc3Bvc3RhLnRleHQoKTtcbiAgaWYgKCFyZXNwb3N0YS5vaykgdGhyb3cgbmV3IEVycm9yKGBjaGVjYWdlbSBkZSBsb2dfa2V5IGZhbGhvdTogSFRUUCAke3Jlc3Bvc3RhLnN0YXR1c31gKTtcbiAgY29uc3QgbGluaGFzID0gSlNPTi5wYXJzZShjb3JwbykgYXMgdW5rbm93bjtcbiAgcmV0dXJuIEFycmF5LmlzQXJyYXkobGluaGFzKSAmJiBsaW5oYXMubGVuZ3RoID4gMDtcbn1cblxuZnVuY3Rpb24gc3RhdHVzVHJhbnNpdG9yaW9EZUxvZyhzdGF0dXM6IG51bWJlcik6IGJvb2xlYW4ge1xuICByZXR1cm4gc3RhdHVzID09PSA0MjkgfHwgKHN0YXR1cyA+PSA1MDAgJiYgc3RhdHVzIDw9IDU5OSk7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIGdyYXZhckxvZ0Vzc2VuY2lhbChcbiAgdXJsOiBzdHJpbmcsXG4gIGNoYXZlOiBzdHJpbmcsXG4gIGxpbmhhOiBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPixcbiAgbG9nS2V5OiBzdHJpbmcsXG4pOiBQcm9taXNlPFwiZ3JhdmFkb1wiIHwgXCJmYWxob3VcIj4ge1xuICBmb3IgKGxldCB0ZW50YXRpdmEgPSAwOyB0ZW50YXRpdmEgPCBNQVhfVEVOVEFUSVZBU19MT0c7IHRlbnRhdGl2YSsrKSB7XG4gICAgaWYgKHRlbnRhdGl2YSA+IDApIHtcbiAgICAgIHRyeSB7XG4gICAgICAgIGlmIChhd2FpdCBleGlzdGVMaW5oYURlTG9nKHVybCwgY2hhdmUsIGxvZ0tleSkpIHJldHVybiBcImdyYXZhZG9cIjtcbiAgICAgIH0gY2F0Y2gge1xuICAgICAgICBjb250aW51ZTtcbiAgICAgIH1cbiAgICB9XG4gICAgdHJ5IHtcbiAgICAgIGNvbnN0IHJlc3Bvc3RhID0gYXdhaXQgaW5zZXJpckxpbmhhRGVMb2codXJsLCBjaGF2ZSwgbGluaGEpO1xuICAgICAgaWYgKHJlc3Bvc3RhLm9rKSByZXR1cm4gXCJncmF2YWRvXCI7XG4gICAgICBpZiAoIXN0YXR1c1RyYW5zaXRvcmlvRGVMb2cocmVzcG9zdGEuc3RhdHVzKSkgcmV0dXJuIFwiZmFsaG91XCI7XG4gICAgfSBjYXRjaCB7XG4gICAgICAvLyBTZW0gcmVzcG9zdGE6IGEgcHLDs3hpbWEgdm9sdGEgY29uZmVyZSBhIGV4aXN0w6puY2lhIGFudGVzIGRlIHJlZW52aWFyLlxuICAgIH1cbiAgfVxuICByZXR1cm4gXCJmYWxob3VcIjtcbn1cblxuLyoqXG4gKiBFbmZpbGVpcmEgbmEgb3V0Ym94IGEgbGluaGEgZG8gbG9nIGVzc2VuY2lhbCBxdWUgTsODTyBww7RkZSBzZXIgZW50cmVndWUuXG4gKlxuICogYHRydWVgIFPDkyBxdWFuZG8gbyBQb3N0Z1JFU1QgY29uZmlybWEgYSBlc2NyaXRhIChgcmVzcG9zdGEub2tgKTogY29uZmxpdG8gZGVcbiAqIHVuaWNpZGFkZSwgYWx2byBpbmV4aXN0ZW50ZSwgNHh4LzV4eCBvdSByZWRlIGZvcmEgY29udGFtIGNvbW8gRkFMSEEgZSBzb2JlbVxuICogcGFyYSBgcmVnaXN0cmFyRmFsaGFEZUxvZ2AsIHF1ZSBlbWl0ZSBvIG1hcmNhZG9yIGRlIMO6bHRpbW8gcmVjdXJzby4gTmVuaHVtXG4gKiBjYW1pbmhvIHBvZGUgdHJhdGFyIGEgdGVudGF0aXZhIGRlIGVzY3JpdGEgY29tbyBwZW5kw6puY2lhIGR1csOhdmVsIHNlbSBpc3NvLlxuICovXG5hc3luYyBmdW5jdGlvbiBncmF2YXJOYU91dGJveChcbiAgdXJsOiBzdHJpbmcsXG4gIGNoYXZlOiBzdHJpbmcsXG4gIGxpbmhhOiBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPixcbiAgbW90aXZvOiBzdHJpbmcsXG4pOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgdHJ5IHtcbiAgICBjb25zdCByZXNwb3N0YSA9IGF3YWl0IGZldGNoKGAke3VybH0vcmVzdC92MS9haV91c2FnZV9vdXRib3hgLCB7XG4gICAgICBtZXRob2Q6IFwiUE9TVFwiLFxuICAgICAgaGVhZGVyczogeyAuLi5jYWJlY2FsaG9zUmVzdChjaGF2ZSksIFByZWZlcjogXCJyZXR1cm49bWluaW1hbFwiIH0sXG4gICAgICBib2R5OiBKU09OLnN0cmluZ2lmeSh7IHBheWxvYWQ6IHsgbGluaGEgfSwgbW90aXZvIH0pLFxuICAgIH0pO1xuICAgIHRyeSB7IGF3YWl0IHJlc3Bvc3RhLnRleHQoKTsgfSBjYXRjaCB7IC8qIHJlc3Bvc3RhIHNlbSBjb3JwbyAqLyB9XG4gICAgcmV0dXJuIHJlc3Bvc3RhLm9rO1xuICB9IGNhdGNoIHtcbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cbn1cblxuLyoqXG4gKiBBdHVhbGl6YSAob3UgZMOhIGJhaXhhIGVtKSB1bWEgcGVuZMOqbmNpYSBkYSBvdXRib3ggcGVsbyBgaWRgLlxuICpcbiAqIGB0cnVlYCBTw5MgcXVhbmRvIG8gUEFUQ0ggY29uZmlybWEgKGByZXNwb3N0YS5va2ApLiBUb2RvIGNoYW1hZG9yIMOpIG9icmlnYWRvIGFcbiAqIG9saGFyIG8gcmV0b3JubzogUEFUQ0ggcmVjdXNhZG8gPSBhIGxpbmhhIGNvbnRpbnVhIGNvbW8gZXN0YXZhLlxuICovXG5hc3luYyBmdW5jdGlvbiBhdHVhbGl6YXJQZW5kZW5jaWEoXG4gIHVybDogc3RyaW5nLFxuICBjaGF2ZTogc3RyaW5nLFxuICBpZDogc3RyaW5nLFxuICBjYW1wb3M6IFJlY29yZDxzdHJpbmcsIHVua25vd24+LFxuKTogUHJvbWlzZTxib29sZWFuPiB7XG4gIHRyeSB7XG4gICAgY29uc3QgcmVzcG9zdGEgPSBhd2FpdCBmZXRjaChcbiAgICAgIGAke3VybH0vcmVzdC92MS9haV91c2FnZV9vdXRib3g/aWQ9ZXEuJHtlbmNvZGVVUklDb21wb25lbnQoaWQpfWAsXG4gICAgICB7XG4gICAgICAgIG1ldGhvZDogXCJQQVRDSFwiLFxuICAgICAgICBoZWFkZXJzOiB7IC4uLmNhYmVjYWxob3NSZXN0KGNoYXZlKSwgUHJlZmVyOiBcInJldHVybj1taW5pbWFsXCIgfSxcbiAgICAgICAgYm9keTogSlNPTi5zdHJpbmdpZnkoY2FtcG9zKSxcbiAgICAgIH0sXG4gICAgKTtcbiAgICB0cnkgeyBhd2FpdCByZXNwb3N0YS50ZXh0KCk7IH0gY2F0Y2ggeyAvKiByZXNwb3N0YSBzZW0gY29ycG8gKi8gfVxuICAgIHJldHVybiByZXNwb3N0YS5vaztcbiAgfSBjYXRjaCB7XG4gICAgcmV0dXJuIGZhbHNlO1xuICB9XG59XG5cbmV4cG9ydCBpbnRlcmZhY2UgUmVzdWx0YWRvUmVwcm9jZXNzYW1lbnRvTG9nRXNzZW5jaWFsIHtcbiAgbGlkb3M6IG51bWJlcjtcbiAgZW50cmVndWVzOiBudW1iZXI7XG4gIHBlbmRlbnRlczogbnVtYmVyO1xuICAvKipcbiAgICogQmFpeGFzIGRlZmluaXRpdmFzIENPTSBtb3Rpdm86IHBheWxvYWQgaW52w6FsaWRvIG91IHRldG8gZGUgdGVudGF0aXZhc1xuICAgKiBhdGluZ2lkby4gTsOjbyDDqSBlbnRyZWdhLCBuw6NvIMOpIHBlbmTDqm5jaWE6IMOpIHNhw61kYSBleHBsw61jaXRhIGRhIGZpbGEuXG4gICAqL1xuICBlc2dvdGFkYXM6IG51bWJlcjtcbiAgZmFsaGE6IHN0cmluZyB8IG51bGw7XG59XG5cbi8qKlxuICogTMOqIHBlbmTDqm5jaWFzIGRhIG91dGJveCwgdGVudGEgZW50cmVnw6EtbGFzIGUgc8OzIHByZWVuY2hlIGBwcm9jZXNzZWRfYXRgXG4gKiBkZXBvaXMgZGUgYSBsaW5oYSBleGlzdGlyIGVtIGBhaV91c2FnZV9sb2dzYC4gRmFsaGEgZGUgZW50cmVnYSBvdSBkZSBiYWl4YVxuICogZGVpeGEgbyBpdGVtIHBlbmRlbnRlIHBhcmEgYSBwcsOzeGltYSBleGVjdcOnw6NvLlxuICpcbiAqIEEgZmlsYSDDqSBsaWRhIHBvciBgdGVudGF0aXZhcy5hc2MsY3JlYXRlZF9hdC5hc2NgOiBxdWVtIG1lbm9zIHRlbnRvdSB2YWlcbiAqIHByaW1laXJvLCBlbnTDo28gcGVuZMOqbmNpYXMgdmVuZW5vc2FzIChxdWUgZmFsaGFtIHNlbXByZSkgbsOjbyB0cmF2YSBhIGZpbGEg4oCUXG4gKiBhIHBlbmTDqm5jaWEgdsOhbGlkYSBtYWlzIG5vdmEgbsOjbyBmaWNhIGF0csOhcyBkZWxhcy4gRSBxdWVtIGVzZ290YSBvIHRldG8gZGVcbiAqIHRlbnRhdGl2YXMgb3UgY2hlZ2EgY29tIHBheWxvYWQgaW52w6FsaWRvIHNhaSBkYSBmaWxhIGNvbSBiYWl4YSBFWFBMw41DSVRBXG4gKiAoYG1vdGl2b2AgKyBgcHJvY2Vzc2VkX2F0YCksIG51bmNhIHBvciBkZXNjYXJ0ZSBzaWxlbmNpb3NvLlxuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gcmVwcm9jZXNzYXJMb2dFc3NlbmNpYWwoXG4gIGxpbWl0ZSA9IDUwLFxuKTogUHJvbWlzZTxSZXN1bHRhZG9SZXByb2Nlc3NhbWVudG9Mb2dFc3NlbmNpYWw+IHtcbiAgY29uc3QgcmVzdWx0YWRvOiBSZXN1bHRhZG9SZXByb2Nlc3NhbWVudG9Mb2dFc3NlbmNpYWwgPSB7XG4gICAgbGlkb3M6IDAsXG4gICAgZW50cmVndWVzOiAwLFxuICAgIHBlbmRlbnRlczogMCxcbiAgICBlc2dvdGFkYXM6IDAsXG4gICAgZmFsaGE6IG51bGwsXG4gIH07XG4gIGNvbnN0IHN1cGFiYXNlVXJsID0gRGVuby5lbnYuZ2V0KFwiU1VQQUJBU0VfVVJMXCIpO1xuICBjb25zdCBzZXJ2aWNlUm9sZUtleSA9IERlbm8uZW52LmdldChcIlNVUEFCQVNFX1NFUlZJQ0VfUk9MRV9LRVlcIik7XG4gIGlmICghc3VwYWJhc2VVcmwgfHwgIXNlcnZpY2VSb2xlS2V5KSB7XG4gICAgcmVzdWx0YWRvLmZhbGhhID0gXCJlbnZfYXVzZW50ZVwiO1xuICAgIHJldHVybiByZXN1bHRhZG87XG4gIH1cblxuICBsZXQgcGVuZGVuY2lhczogQXJyYXk8UmVjb3JkPHN0cmluZywgdW5rbm93bj4+O1xuICB0cnkge1xuICAgIGNvbnN0IHJlc3Bvc3RhID0gYXdhaXQgZmV0Y2goXG4gICAgICBgJHtzdXBhYmFzZVVybH0vcmVzdC92MS9haV91c2FnZV9vdXRib3g/c2VsZWN0PWlkLHBheWxvYWQsdGVudGF0aXZhc2AgK1xuICAgICAgICBgJnByb2Nlc3NlZF9hdD1pcy5udWxsJm9yZGVyPXRlbnRhdGl2YXMuYXNjLGNyZWF0ZWRfYXQuYXNjYCArXG4gICAgICAgIGAmbGltaXQ9JHtNYXRoLm1heCgxLCBNYXRoLmZsb29yKGxpbWl0ZSkpfWAsXG4gICAgICB7IGhlYWRlcnM6IGNhYmVjYWxob3NSZXN0KHNlcnZpY2VSb2xlS2V5KSB9LFxuICAgICk7XG4gICAgY29uc3QgY29ycG8gPSBhd2FpdCByZXNwb3N0YS50ZXh0KCk7XG4gICAgaWYgKCFyZXNwb3N0YS5vaykge1xuICAgICAgcmVzdWx0YWRvLmZhbGhhID0gYGxlaXR1cmFfaHR0cF8ke3Jlc3Bvc3RhLnN0YXR1c31gO1xuICAgICAgcmV0dXJuIHJlc3VsdGFkbztcbiAgICB9XG4gICAgY29uc3QgcGFyc2VkID0gSlNPTi5wYXJzZShjb3JwbykgYXMgdW5rbm93bjtcbiAgICBpZiAoIUFycmF5LmlzQXJyYXkocGFyc2VkKSkge1xuICAgICAgcmVzdWx0YWRvLmZhbGhhID0gXCJsZWl0dXJhX2ludmFsaWRhXCI7XG4gICAgICByZXR1cm4gcmVzdWx0YWRvO1xuICAgIH1cbiAgICBwZW5kZW5jaWFzID0gcGFyc2VkIGFzIEFycmF5PFJlY29yZDxzdHJpbmcsIHVua25vd24+PjtcbiAgfSBjYXRjaCAoZSkge1xuICAgIHJlc3VsdGFkby5mYWxoYSA9IGBsZWl0dXJhOiR7ZSBpbnN0YW5jZW9mIEVycm9yID8gZS5tZXNzYWdlIDogU3RyaW5nKGUpfWA7XG4gICAgcmV0dXJuIHJlc3VsdGFkbztcbiAgfVxuXG4gIHJlc3VsdGFkby5saWRvcyA9IHBlbmRlbmNpYXMubGVuZ3RoO1xuICBmb3IgKGNvbnN0IHBlbmRlbmNpYSBvZiBwZW5kZW5jaWFzKSB7XG4gICAgY29uc3QgaWQgPSB0eXBlb2YgcGVuZGVuY2lhLmlkID09PSBcInN0cmluZ1wiID8gcGVuZGVuY2lhLmlkIDogXCJcIjtcbiAgICBjb25zdCBwYXlsb2FkID0gcGVuZGVuY2lhLnBheWxvYWQgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj4gfCBudWxsO1xuICAgIGNvbnN0IGxpbmhhID0gcGF5bG9hZD8ubGluaGEgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj4gfCBudWxsO1xuICAgIGNvbnN0IHRlbnRhdGl2YXMgPSBNYXRoLm1heCgwLCBNYXRoLmZsb29yKE51bWJlcihwZW5kZW5jaWEudGVudGF0aXZhcyA/PyAwKSkgfHwgMCk7XG4gICAgY29uc3QgYWdvcmEgPSBuZXcgRGF0ZSgpLnRvSVNPU3RyaW5nKCk7XG5cbiAgICBpZiAoIWlkKSB7XG4gICAgICAvLyBTZW0gaWQgbsOjbyBow6EgY29tbyBkYXIgYmFpeGEgKG8gUEFUQ0ggw6kgcG9yIGlkKTogZmljYSBwZW5kZW50ZSBlIG9cbiAgICAgIC8vIG1vdGl2byB2YWkgcGFyYSBvIGxvZywgbnVuY2EgcGFyYSBvIHNpbMOqbmNpby5cbiAgICAgIGNvbnNvbGUuZXJyb3IoXCJbYWktdXNhZ2VdIHBlbmTDqm5jaWEgZGEgb3V0Ym94IHNlbSBpZCBuw6NvIHBvZGUgcmVjZWJlciBiYWl4YVwiKTtcbiAgICAgIHJlc3VsdGFkby5wZW5kZW50ZXMgKz0gMTtcbiAgICAgIGNvbnRpbnVlO1xuICAgIH1cblxuICAgIC8vIEJhaXhhIGV4cGzDrWNpdGE6IHBheWxvYWQgaW52w6FsaWRvIG91IHRldG8gYXRpbmdpZG8gc2FpIGRhIGZpbGEgY29tXG4gICAgLy8gYG1vdGl2b2AgZ3JhdmFkbyDigJQgbnVuY2EgZGVzY2FydGUgc2lsZW5jaW9zbyBuZW0gbG9vcCBpbmZpbml0by5cbiAgICBpZiAoIWxpbmhhIHx8IHR5cGVvZiBsaW5oYS5mdW5jdGlvbl9uYW1lICE9PSBcInN0cmluZ1wiIHx8IHRlbnRhdGl2YXMgPj0gTUFYX1RFTlRBVElWQVNfUkVQUk9DRVNTTykge1xuICAgICAgY29uc3QgbW90aXZvID0gdGVudGF0aXZhcyA+PSBNQVhfVEVOVEFUSVZBU19SRVBST0NFU1NPXG4gICAgICAgID8gXCJ0ZW50YXRpdmFzX2VzZ290YWRhc1wiXG4gICAgICAgIDogXCJwYXlsb2FkX2ludmFsaWRvXCI7XG4gICAgICBjb25zdCBiYWl4b3UgPSBhd2FpdCBhdHVhbGl6YXJQZW5kZW5jaWEoc3VwYWJhc2VVcmwsIHNlcnZpY2VSb2xlS2V5LCBpZCwge1xuICAgICAgICBtb3Rpdm8sXG4gICAgICAgIHRlbnRhdGl2YXM6IHRlbnRhdGl2YXMgKyAxLFxuICAgICAgICBwcm9jZXNzZWRfYXQ6IGFnb3JhLFxuICAgICAgfSk7XG4gICAgICBpZiAoYmFpeG91KSByZXN1bHRhZG8uZXNnb3RhZGFzICs9IDE7XG4gICAgICBlbHNlIHJlc3VsdGFkby5wZW5kZW50ZXMgKz0gMTtcbiAgICAgIGNvbnRpbnVlO1xuICAgIH1cblxuICAgIGxldCBlbnRyZWd1ZSA9IGZhbHNlO1xuICAgIHRyeSB7XG4gICAgICBjb25zdCBsb2dLZXkgPSBhd2FpdCBjaGF2ZURlTG9nKGxpbmhhKTtcbiAgICAgIGNvbnN0IGxpbmhhRmluYWwgPSB7XG4gICAgICAgIC4uLmxpbmhhLFxuICAgICAgICBtZXRhZGF0YTogeyAuLi4oKGxpbmhhLm1ldGFkYXRhID8/IHt9KSBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPiksIGxvZ19rZXk6IGxvZ0tleSB9LFxuICAgICAgfTtcbiAgICAgIGVudHJlZ3VlID0gYXdhaXQgZXhpc3RlTGluaGFEZUxvZyhzdXBhYmFzZVVybCwgc2VydmljZVJvbGVLZXksIGxvZ0tleSkgfHxcbiAgICAgICAgYXdhaXQgZ3JhdmFyTG9nRXNzZW5jaWFsKHN1cGFiYXNlVXJsLCBzZXJ2aWNlUm9sZUtleSwgbGluaGFGaW5hbCwgbG9nS2V5KSA9PT0gXCJncmF2YWRvXCI7XG4gICAgfSBjYXRjaCB7XG4gICAgICBlbnRyZWd1ZSA9IGZhbHNlO1xuICAgIH1cblxuICAgIGlmIChlbnRyZWd1ZSkge1xuICAgICAgY29uc3QgYmFpeG91ID0gYXdhaXQgYXR1YWxpemFyUGVuZGVuY2lhKHN1cGFiYXNlVXJsLCBzZXJ2aWNlUm9sZUtleSwgaWQsIHtcbiAgICAgICAgcHJvY2Vzc2VkX2F0OiBhZ29yYSxcbiAgICAgIH0pO1xuICAgICAgaWYgKGJhaXhvdSkge1xuICAgICAgICByZXN1bHRhZG8uZW50cmVndWVzICs9IDE7XG4gICAgICAgIGNvbnRpbnVlO1xuICAgICAgfVxuICAgICAgcmVzdWx0YWRvLnBlbmRlbnRlcyArPSAxO1xuICAgICAgY29udGludWU7XG4gICAgfVxuXG4gICAgY29uc3Qgbm92YXNUZW50YXRpdmFzID0gdGVudGF0aXZhcyArIDE7XG4gICAgaWYgKG5vdmFzVGVudGF0aXZhcyA+PSBNQVhfVEVOVEFUSVZBU19SRVBST0NFU1NPKSB7XG4gICAgICAvLyDDmmx0aW1hIGZhbGhhIGFudGVzIGRvIHRldG86IGJhaXhhIGRlZmluaXRpdmEgY29tIG1vdGl2bywgcGFyYSBhXG4gICAgICAvLyBwZW5kw6puY2lhIG7Do28gdmlyYXIgbGV0cmEgbW9ydGEgbmVtIHRyYXZhciBhIGZpbGEgbmEgcHLDs3hpbWEgbGVpdHVyYS5cbiAgICAgIGNvbnN0IGJhaXhvdSA9IGF3YWl0IGF0dWFsaXphclBlbmRlbmNpYShzdXBhYmFzZVVybCwgc2VydmljZVJvbGVLZXksIGlkLCB7XG4gICAgICAgIG1vdGl2bzogXCJ0ZW50YXRpdmFzX2VzZ290YWRhc1wiLFxuICAgICAgICB0ZW50YXRpdmFzOiBub3Zhc1RlbnRhdGl2YXMsXG4gICAgICAgIHByb2Nlc3NlZF9hdDogYWdvcmEsXG4gICAgICB9KTtcbiAgICAgIGlmIChiYWl4b3UpIHJlc3VsdGFkby5lc2dvdGFkYXMgKz0gMTtcbiAgICAgIGVsc2UgcmVzdWx0YWRvLnBlbmRlbnRlcyArPSAxO1xuICAgICAgY29udGludWU7XG4gICAgfVxuXG4gICAgLy8gTyBQQVRDSCBkZSB0ZW50YXRpdmFzIHRhbWLDqW0gcmVzcG9uZGU6IGRlc2NhcnRhciBgcmVzcG9zdGEub2tgIGVyYSBvIMO6bmljb1xuICAgIC8vIHBvbnRvIGVtIHF1ZSBhIG91dGJveCByZWN1c2F2YSB1bWEgZXNjcml0YSBTRU0gbmluZ3XDqW0gc2FiZXIg4oCUIG8gaXRlbVxuICAgIC8vIGZpY2F2YSBwZW5kZW50ZSAoY29ycmV0byksIG1hcyBhIHJlY3VzYSBzYcOtYSBtdWRhLiBFbGEgcGFzc2EgYSBzYWlyIG5vXG4gICAgLy8gcmVzdWx0YWRvIGRhIGV4ZWN1w6fDo28sIGp1bnRvIGRhcyBkZW1haXMgZmFsaGFzIGRlIGxlaXR1cmEuXG4gICAgY29uc3QgcmVnaXN0cm91VGVudGF0aXZhcyA9IGF3YWl0IGF0dWFsaXphclBlbmRlbmNpYShzdXBhYmFzZVVybCwgc2VydmljZVJvbGVLZXksIGlkLCB7XG4gICAgICB0ZW50YXRpdmFzOiBub3Zhc1RlbnRhdGl2YXMsXG4gICAgfSk7XG4gICAgaWYgKCFyZWdpc3Ryb3VUZW50YXRpdmFzKSByZXN1bHRhZG8uZmFsaGEgPSBcInBhdGNoX3RlbnRhdGl2YXNfcmVjdXNhZG9cIjtcbiAgICByZXN1bHRhZG8ucGVuZGVudGVzICs9IDE7XG4gIH1cbiAgcmV0dXJuIHJlc3VsdGFkbztcbn1cblxuZnVuY3Rpb24gbW9udGFyTGluaGFEZUNvbnN1bW8oXG4gIGVudHJ5OiBBaVVzYWdlRW50cnksXG4gIHByb2ZpbGVJZDogc3RyaW5nIHwgbnVsbCxcbik6IFJlY29yZDxzdHJpbmcsIHVua25vd24+IHtcbiAgcmV0dXJuIHtcbiAgICB1c2VyX2lkOiBlbnRyeS51c2VySWQgfHwgbnVsbCxcbiAgICBwcm9maWxlX2lkOiBwcm9maWxlSWQsXG4gICAgZnVuY3Rpb25fbmFtZTogZW50cnkuZnVuY3Rpb25OYW1lLFxuICAgIG1vZGVsOiBlbnRyeS5tb2RlbCB8fCBudWxsLFxuICAgIGlucHV0X3Rva2VuczogZW50cnkudXNhZ2VVbmtub3duID09PSB0cnVlID8gbnVsbCA6IChlbnRyeS5pbnB1dFRva2VucyA/PyAwKSxcbiAgICBvdXRwdXRfdG9rZW5zOiBlbnRyeS51c2FnZVVua25vd24gPT09IHRydWUgPyBudWxsIDogKGVudHJ5Lm91dHB1dFRva2VucyA/PyAwKSxcbiAgICBkdXJhdGlvbl9tczogZW50cnkuZHVyYXRpb25NcyB8fCBudWxsLFxuICAgIHN0YXR1czogZW50cnkuc3RhdHVzIHx8IFwic3VjY2Vzc1wiLFxuICAgIGVycm9yX21lc3NhZ2U6IGVudHJ5LmVycm9yTWVzc2FnZSB8fCBudWxsLFxuICAgIG1ldGFkYXRhOiBidWlsZFVzYWdlTWV0YWRhdGEoZW50cnkpLFxuICAgIHJlcXVlc3RfaWQ6IG5vcm1hbGl6ZUNvcnJlbGF0aW9uSWQoZW50cnkucmVxdWVzdElkKSxcbiAgICBqb2JfaWQ6IG5vcm1hbGl6ZUNvcnJlbGF0aW9uSWQoZW50cnkuam9iSWQpLFxuICAgIGF0dGVtcHQ6IG5vcm1hbGl6ZUF0dGVtcHQoZW50cnkuYXR0ZW1wdCksXG4gIH07XG59XG5cbi8vIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuLy8gU0wtMTk1YzIg4oCUIGV2ZW50byBkZSBJQSBuw6NvIGNvbmZpcm1hZG8gdmFpIHBhcmEgYHB1YmxpYy5vdXRib3hfZXZlbnRzYFxuLy8gKGNvbnRyYXRvIGRvIHBhaSBgdF9jMzNkMGNiY2ApLCBhc3NpbmFkbyBjb20gSE1BQy1TSEEyNTZcbi8vIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuLy8gTyBpbnNlcnQgZW0gYGFpX3VzYWdlX2xvZ3NgIGZhbGhvdSBkZSB2ZXogZSBhIGxpbmhhIHZpcm91IHBlbmTDqm5jaWEgZW1cbi8vIGBhaV91c2FnZV9vdXRib3hgLiBFc3NlIMOpIG8gXCJldmVudG8gZGUgSUEgcXVlIGZpY291IHNlbSBjb25maXJtYcOnw6NvXCI6IGFsw6ltIGRhXG4vLyBwZW5kw6puY2lhIGRlIGVudHJlZ2EsIGEgRWRnZSBncmF2YSBvIEVWRU5UTyBlbSBgb3V0Ym94X2V2ZW50c2AgY29tXG4vLyBgZXZlbnRfaWRgIGVzdMOhdmVsIChgY2hhdmVEZUxvZ2ApIGUgYXNzaW5hdHVyYSBITUFDIHNvYnJlIGEgc2VyaWFsaXphw6fDo29cbi8vIGNhbsO0bmljYSBkYSBsaW5oYSDigJQgbyBiYW5jbyBjb25mZXJlIG8gZm9ybWF0byBlIGEgdW5pY2lkYWRlXG4vLyAob3JpZ2VtLCBldmVudF9pZCkgZmF6IG8gYE9OIENPTkZMSUNUIERPIE5PVEhJTkdgOyBhIHZlcmlmaWNhw6fDo29cbi8vIGNyaXB0b2dyw6FmaWNhIGZpY2EgbmEgRWRnZSwgcG9yIGB2ZXJpZnlIbWFjU2lnbmF0dXJlYC5cblxuLyoqIE5vbWUgZGEgdmFyacOhdmVsIGRlIGFtYmllbnRlIGNvbSBvIHNlZ3JlZG8gSE1BQyBkYSBvdXRib3ggZGUgSUEuICovXG5leHBvcnQgY29uc3QgU0VHUkVET19EQV9PVVRCT1hfREVfSUEgPSBcIkFJX09VVEJPWF9ITUFDX1NFQ1JFVFwiO1xuXG4vKiogYHRpcG9gIGdyYXZhZG8gbmEgY29sdW5hIGhvbcO0bmltYSBkZSBgb3V0Ym94X2V2ZW50c2AgcGFyYSBzdGF0cyBkZSBJQS4gKi9cbmV4cG9ydCBjb25zdCBUSVBPX0VWRU5UT19ERV9JQSA9IFwiaWEuc3RhdHNcIjtcblxuLyoqXG4gKiBTZXJpYWxpemHDp8OjbyBkZXRlcm1pbsOtc3RpY2E6IGNoYXZlcyBlbSBvcmRlbSBhbGZhYsOpdGljYSAocmVjdXJzaXZvKSxcbiAqIGFycmF5cyBuYSBvcmRlbSwgc2VtIGVzcGHDp29zLiBPYmpldG8gY8OtY2xpY28gTEFOw4dBIOKAlCBuw6NvIHBvZGUgdHJhdmFyIG5lbVxuICogZGV2b2x2ZXIgc3RyaW5nIGFtYsOtZ3VhLCBwb3JxdWUgYSBhc3NpbmF0dXJhIGNvYnJlIGV4YXRhbWVudGUgZXN0ZXMgYnl0ZXMuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBzZXJpYWxpemFyRXN0YXRpc3RpY2FzQ2Fub25pY2FzKHZhbG9yOiB1bmtub3duKTogc3RyaW5nIHtcbiAgY29uc3QgZW1Qcm9mdW5kaWRhZGUgPSBuZXcgU2V0PHVua25vd24+KCk7XG4gIGNvbnN0IGNhbm9uaWNvID0gKHY6IHVua25vd24pOiB1bmtub3duID0+IHtcbiAgICBpZiAodiA9PT0gbnVsbCB8fCB0eXBlb2YgdiAhPT0gXCJvYmplY3RcIikgcmV0dXJuIHY7XG4gICAgaWYgKGVtUHJvZnVuZGlkYWRlLmhhcyh2KSkge1xuICAgICAgdGhyb3cgbmV3IEVycm9yKFwic2VyaWFsaXphckVzdGF0aXN0aWNhc0Nhbm9uaWNhczogcmVmZXLDqm5jaWEgY2lyY3VsYXJcIik7XG4gICAgfVxuICAgIGVtUHJvZnVuZGlkYWRlLmFkZCh2KTtcbiAgICB0cnkge1xuICAgICAgaWYgKEFycmF5LmlzQXJyYXkodikpIHJldHVybiB2Lm1hcChjYW5vbmljbyk7XG4gICAgICBjb25zdCBvcmRlbmFkbzogUmVjb3JkPHN0cmluZywgdW5rbm93bj4gPSB7fTtcbiAgICAgIGZvciAoY29uc3QgY2hhdmUgb2YgT2JqZWN0LmtleXModiBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPikuc29ydCgpKSB7XG4gICAgICAgIG9yZGVuYWRvW2NoYXZlXSA9IGNhbm9uaWNvKCh2IGFzIFJlY29yZDxzdHJpbmcsIHVua25vd24+KVtjaGF2ZV0pO1xuICAgICAgfVxuICAgICAgcmV0dXJuIG9yZGVuYWRvO1xuICAgIH0gZmluYWxseSB7XG4gICAgICBlbVByb2Z1bmRpZGFkZS5kZWxldGUodik7XG4gICAgfVxuICB9O1xuICByZXR1cm4gSlNPTi5zdHJpbmdpZnkoY2Fub25pY28odmFsb3IpKTtcbn1cblxuLyoqIEhNQUMtU0hBMjU2IGRvIGNvcnBvLCBoZXggbWluw7pzY3VsbyAoNjQgY2FyYWN0ZXJlcyksIHNlbSBwcmVmaXhvLiAqL1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIGFzc2luYXJDb3Jwb0RvRXZlbnRvKGNvcnBvOiBzdHJpbmcsIHNlZ3JlZG86IHN0cmluZyk6IFByb21pc2U8c3RyaW5nPiB7XG4gIGNvbnN0IGNvZGlmaWNhZG9yID0gbmV3IFRleHRFbmNvZGVyKCk7XG4gIGNvbnN0IGNoYXZlID0gYXdhaXQgY3J5cHRvLnN1YnRsZS5pbXBvcnRLZXkoXG4gICAgXCJyYXdcIixcbiAgICBjb2RpZmljYWRvci5lbmNvZGUoc2VncmVkbyksXG4gICAgeyBuYW1lOiBcIkhNQUNcIiwgaGFzaDogXCJTSEEtMjU2XCIgfSxcbiAgICBmYWxzZSxcbiAgICBbXCJzaWduXCJdLFxuICApO1xuICBjb25zdCBhc3NpbmF0dXJhID0gYXdhaXQgY3J5cHRvLnN1YnRsZS5zaWduKFwiSE1BQ1wiLCBjaGF2ZSwgY29kaWZpY2Fkb3IuZW5jb2RlKGNvcnBvKSk7XG4gIHJldHVybiBbLi4ubmV3IFVpbnQ4QXJyYXkoYXNzaW5hdHVyYSldLm1hcCgoYikgPT4gYi50b1N0cmluZygxNikucGFkU3RhcnQoMiwgXCIwXCIpKS5qb2luKFwiXCIpO1xufVxuXG4vKipcbiAqIE1vbnRhIGEgbGluaGEgZGUgYG91dGJveF9ldmVudHNgIChjb2x1bmFzIGRvIGNvbnRyYXRvIGRvIHBhaSkuIE8gY29ycG9cbiAqIGFzc2luYWRvIMOpIGEgU1RSSU5HIGNhbsO0bmljYSBndWFyZGFkYSBlbSBgcGF5bG9hZC5jb3Jwb2A6IGRlcG9pcyBxdWUgbyBqc29uYlxuICogZG8gYmFuY28gcmVvcmRlbmFyIGFzIGNoYXZlcywgcXVhbHF1ZXIgdmVyaWZpY2Fkb3IgcmVjb25oZWNlIG9zIGJ5dGVzXG4gKiBhc3NpbmFkb3MgY29tIGB2ZXJpZnlIbWFjU2lnbmF0dXJlKHBheWxvYWQuY29ycG8sIGxpbmhhLmFzc2luYXR1cmEsIHNlZ3JlZG8pYC5cbiAqL1xuYXN5bmMgZnVuY3Rpb24gbW9udGFyRXZlbnRvRGVFc3RhdGlzdGljYXNEZUlhKHsgbGluaGEsIG1vdGl2bywgbG9nS2V5IH06IHtcbiAgbGluaGE6IFJlY29yZDxzdHJpbmcsIHVua25vd24+O1xuICBtb3Rpdm86IHN0cmluZztcbiAgbG9nS2V5OiBzdHJpbmc7XG59KTogUHJvbWlzZTxSZWNvcmQ8c3RyaW5nLCB1bmtub3duPj4ge1xuICBjb25zdCBvcmlnZW1CcnV0YSA9IGxpbmhhLmZ1bmN0aW9uX25hbWUgPT0gbnVsbCA/IFwiXCIgOiBTdHJpbmcobGluaGEuZnVuY3Rpb25fbmFtZSk7XG4gIGNvbnN0IGNvcnBvID0gc2VyaWFsaXphckVzdGF0aXN0aWNhc0Nhbm9uaWNhcyhsaW5oYSk7XG4gIGNvbnN0IHBheWxvYWQgPSB7IGNvcnBvLCBtb3Rpdm8sIGxvZ19rZXk6IGxvZ0tleSB9O1xuICByZXR1cm4ge1xuICAgIG9yaWdlbTogb3JpZ2VtQnJ1dGEudHJpbSgpID09PSBcIlwiID8gXCJhaS11c2FnZVwiIDogb3JpZ2VtQnJ1dGEsXG4gICAgZXZlbnRfaWQ6IGxvZ0tleSxcbiAgICB0aXBvOiBUSVBPX0VWRU5UT19ERV9JQSxcbiAgICBwYXlsb2FkLFxuICAgIGFzc2luYXR1cmE6IGF3YWl0IGFzc2luYXJDb3Jwb0RvRXZlbnRvKFxuICAgICAgY29ycG8sXG4gICAgICBEZW5vLmVudi5nZXQoU0VHUkVET19EQV9PVVRCT1hfREVfSUEpID8/IFwiXCIsXG4gICAgKSxcbiAgICBhbGdvcml0bW86IFwic2hhMjU2XCIsXG4gICAgdGVudGF0aXZhczogMCxcbiAgfTtcbn1cblxuLyoqXG4gKiBHcmF2YSBvIGV2ZW50byBkZSBJQSBuw6NvIGNvbmZpcm1hZG8gZW0gYG91dGJveF9ldmVudHNgLiBJZGVtcG90ZW50ZSBwb3JcbiAqIGNvbnN0cmFpbnQ6IG8gYHJlc29sdXRpb249aWdub3JlLWR1cGxpY2F0ZXNgIGRvIFBvc3RnUkVTVCDDqSBvXG4gKiBgT04gQ09ORkxJQ1QgRE8gTk9USElOR2Agc29icmUgVU5JUVVFIChvcmlnZW0sIGV2ZW50X2lkKSDigJQgbnVuY2EgXCJjb25zdWx0YVxuICogYW50ZXNcIi4gTlVOQ0EgbGFuw6dhOiBvIGNoYW1hZG9yIMOpIG8gY2FtaW5obyBkbyBsb2cgZXNzZW5jaWFsLlxuICpcbiAqIEZhaWwtY2xvc2VkOiBzZW0gYEFJX09VVEJPWF9ITUFDX1NFQ1JFVGAgKG91IGNvbSBhIHByw7NwcmlhIGFzc2luYXR1cmFcbiAqIGZhbGhhbmRvIG5hIHZlcmlmaWNhw6fDo28pIE7Dg08gc2FpIHJlcXVpc2nDp8OjbyDigJQgYSBjb2x1bmEgYGFzc2luYXR1cmFgIMOpXG4gKiBOT1QgTlVMTCBjb20gQ0hFQ0sgZGUgZm9ybWF0bywgZSBpbnZlbnRhciB1bWEgYXNzaW5hdHVyYSDDqSBwaW9yIHF1ZSBuw6NvXG4gKiBncmF2YXIuXG4gKi9cbmFzeW5jIGZ1bmN0aW9uIGdyYXZhckVzdGF0aXN0aWNhTmFvQ29uZmlybWFkYSh7IHVybCwgc2VydmljZVJvbGVLZXksIGxpbmhhLCBtb3Rpdm8sIGxvZ0tleSB9OiB7XG4gIHVybDogc3RyaW5nO1xuICBzZXJ2aWNlUm9sZUtleTogc3RyaW5nO1xuICBsaW5oYTogUmVjb3JkPHN0cmluZywgdW5rbm93bj47XG4gIG1vdGl2bzogc3RyaW5nO1xuICBsb2dLZXk6IHN0cmluZztcbn0pOiBQcm9taXNlPGJvb2xlYW4+IHtcbiAgdHJ5IHtcbiAgICBjb25zdCBzZWdyZWRvID0gRGVuby5lbnYuZ2V0KFNFR1JFRE9fREFfT1VUQk9YX0RFX0lBKTtcbiAgICBpZiAoIXNlZ3JlZG8gfHwgc2VncmVkby50cmltKCkgPT09IFwiXCIpIHtcbiAgICAgIGNvbnNvbGUuZXJyb3IoXG4gICAgICAgIGBbYWktdXNhZ2VdW09VVEJPWC1FVkVOVE8tTkFPLUFTU0lOQURPXSAke1NFR1JFRE9fREFfT1VUQk9YX0RFX0lBfSBhdXNlbnRlIOKAlCBldmVudG8gJHtsb2dLZXl9IG7Do28gZ3JhdmFkb2AsXG4gICAgICApO1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cblxuICAgIGNvbnN0IGV2ZW50byA9IGF3YWl0IG1vbnRhckV2ZW50b0RlRXN0YXRpc3RpY2FzRGVJYSh7IGxpbmhhLCBtb3Rpdm8sIGxvZ0tleSB9KTtcbiAgICBjb25zdCBwYXlsb2FkID0gZXZlbnRvLnBheWxvYWQgYXMgeyBjb3Jwbzogc3RyaW5nIH07XG4gICAgY29uc3QgY29uZmVyZSA9IGF3YWl0IHZlcmlmeUhtYWNTaWduYXR1cmUoXG4gICAgICBwYXlsb2FkLmNvcnBvLFxuICAgICAgU3RyaW5nKGV2ZW50by5hc3NpbmF0dXJhKSxcbiAgICAgIHNlZ3JlZG8sXG4gICAgKTtcbiAgICBpZiAoIWNvbmZlcmUpIHtcbiAgICAgIGNvbnNvbGUuZXJyb3IoXG4gICAgICAgIGBbYWktdXNhZ2VdW09VVEJPWC1FVkVOVE8tTkFPLUFTU0lOQURPXSB2ZXJpZmljYcOnw6NvIGRhIHByw7NwcmlhIGFzc2luYXR1cmEgZmFsaG91IOKAlCBldmVudG8gJHtsb2dLZXl9IG7Do28gZ3JhdmFkb2AsXG4gICAgICApO1xuICAgICAgcmV0dXJuIGZhbHNlO1xuICAgIH1cblxuICAgIGNvbnN0IHJlc3Bvc3RhID0gYXdhaXQgZmV0Y2goXG4gICAgICBgJHt1cmx9L3Jlc3QvdjEvb3V0Ym94X2V2ZW50cz9vbl9jb25mbGljdD1vcmlnZW0sZXZlbnRfaWRgLFxuICAgICAge1xuICAgICAgICBtZXRob2Q6IFwiUE9TVFwiLFxuICAgICAgICBoZWFkZXJzOiB7XG4gICAgICAgICAgLi4uY2FiZWNhbGhvc1Jlc3Qoc2VydmljZVJvbGVLZXkpLFxuICAgICAgICAgIFByZWZlcjogXCJyZXR1cm49bWluaW1hbCxyZXNvbHV0aW9uPWlnbm9yZS1kdXBsaWNhdGVzXCIsXG4gICAgICAgIH0sXG4gICAgICAgIGJvZHk6IEpTT04uc3RyaW5naWZ5KGV2ZW50byksXG4gICAgICB9LFxuICAgICk7XG4gICAgdHJ5IHtcbiAgICAgIGF3YWl0IHJlc3Bvc3RhLnRleHQoKTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIC8vIFJlc3Bvc3RhIHNlbSBjb3JwbzogbyBxdWUgaW1wb3J0YSDDqSBvIHN0YXR1cy5cbiAgICB9XG4gICAgcmV0dXJuIHJlc3Bvc3RhLm9rO1xuICB9IGNhdGNoIHtcbiAgICByZXR1cm4gZmFsc2U7XG4gIH1cbn1cblxuYXN5bmMgZnVuY3Rpb24gcmVnaXN0cmFyRmFsaGFEZUxvZyhcbiAgdXJsOiBzdHJpbmcsXG4gIGNoYXZlOiBzdHJpbmcsXG4gIGxpbmhhOiBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPixcbiAgbW90aXZvOiBzdHJpbmcsXG4pOiBQcm9taXNlPHZvaWQ+IHtcbiAgLy8gU0wtMTk1YzIg4oCUIGFsw6ltIGRhIHBlbmTDqm5jaWEgZGUgZW50cmVnYSAoYWJhaXhvLCBpbmFsdGVyYWRhKSwgbyBldmVudG8gZGVcbiAgLy8gSUEgcXVlIGZpY291IHNlbSBjb25maXJtYcOnw6NvIHZhaSBwYXJhIGBvdXRib3hfZXZlbnRzYCBhc3NpbmFkby4gQSBmYWxoYVxuICAvLyBkZXNzYSBncmF2YcOnw6NvIMOpIGRlY2xhcmFkYSBwZWxvIG1hcmNhZG9yOyBuYWRhIGFxdWkgZW5mcmFxdWVjZSBvIGNhbWluaG9cbiAgLy8gb3JpZ2luYWwgZG8gbG9nIGVzc2VuY2lhbC5cbiAgdHJ5IHtcbiAgICBjb25zdCBsb2dLZXkgPSBhd2FpdCBjaGF2ZURlTG9nKGxpbmhhKTtcbiAgICBjb25zdCBncmF2b3UgPSBhd2FpdCBncmF2YXJFc3RhdGlzdGljYU5hb0NvbmZpcm1hZGEoe1xuICAgICAgdXJsLFxuICAgICAgc2VydmljZVJvbGVLZXk6IGNoYXZlLFxuICAgICAgbGluaGEsXG4gICAgICBtb3Rpdm8sXG4gICAgICBsb2dLZXksXG4gICAgfSk7XG4gICAgaWYgKCFncmF2b3UpIHtcbiAgICAgIGNvbnNvbGUuZXJyb3IoYFthaS11c2FnZV1bT1VUQk9YLUVWRU5UTy1QRVJESURPXSBldmVudG8gJHtsb2dLZXl9IChtb3Rpdm86ICR7bW90aXZvfSlgKTtcbiAgICB9XG4gIH0gY2F0Y2gge1xuICAgIGNvbnNvbGUuZXJyb3IoYFthaS11c2FnZV1bT1VUQk9YLUVWRU5UTy1QRVJESURPXSBldmVudG8gbsOjbyBtb250w6F2ZWwgKG1vdGl2bzogJHttb3Rpdm99KWApO1xuICB9XG5cbiAgaWYgKGF3YWl0IGdyYXZhck5hT3V0Ym94KHVybCwgY2hhdmUsIGxpbmhhLCBtb3Rpdm8pKSByZXR1cm47XG4gIHRyeSB7XG4gICAgY29uc29sZS5lcnJvcihcbiAgICAgIGBbYWktdXNhZ2VdW0xPRy1FU1NFTkNJQUwtUEVSRElET10gJHtKU09OLnN0cmluZ2lmeSh7IG1vdGl2bywgbGluaGEgfSl9YCxcbiAgICApO1xuICB9IGNhdGNoIHtcbiAgICAvLyBMaW5oYSBuw6NvIHNlcmlhbGl6w6F2ZWwgKGV4LjogcmVmZXLDqm5jaWEgY2lyY3VsYXIpOiBvIG1vdGl2byBhaW5kYSBzYWkuXG4gICAgY29uc29sZS5lcnJvcihgW2FpLXVzYWdlXVtMT0ctRVNTRU5DSUFMLVBFUkRJRE9dICR7bW90aXZvfSAobGluaGEgbsOjbyBzZXJpYWxpesOhdmVsKWApO1xuICB9XG59XG5cbi8qKiBMb2cgQUkgdXNhZ2UgdG8gZGF0YWJhc2UgKGVzc2VuY2lhbDogbnVuY2EgbGFuw6dhLCBudW5jYSBwZXJkZSBlbSBzaWzDqm5jaW8pICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gbG9nQWlVc2FnZShlbnRyeTogQWlVc2FnZUVudHJ5KTogUHJvbWlzZTx2b2lkPiB7XG4gIC8vIEVudiBlIGxpbmhhIGZpY2FtIEZPUkEgZG8gdHJ5IHPDsyBuYSBkZWNsYXJhw6fDo286IGEgTEVJVFVSQSBkZSBgRGVuby5lbnZgIGVcbiAgLy8gYSBNT05UQUdFTSBkYSBsaW5oYSAoYG1vbnRhckxpbmhhRGVDb25zdW1vYC9ub3JtYWxpemFkb3JlcykgYWNvbnRlY2VtXG4gIC8vIGRlbnRybyBkbyB0cnkvY2F0Y2gg4oCUIG8gY29udHJhdG8gw6kgcmVzb2x2ZXIgc2VtIGxhbsOnYXIgbWVzbW8gcXVhbmRvIGFcbiAgLy8gZW50cmFkYSDDqSBpbnbDoWxpZGEgYSBwb250byBkZSBhIG1vbnRhZ2VtIGV4cGxvZGlyLlxuICBsZXQgc3VwYWJhc2VVcmw6IHN0cmluZyB8IHVuZGVmaW5lZDtcbiAgbGV0IHNlcnZpY2VSb2xlS2V5OiBzdHJpbmcgfCB1bmRlZmluZWQ7XG4gIGxldCBsaW5oYTogUmVjb3JkPHN0cmluZywgdW5rbm93bj4gfCBudWxsID0gbnVsbDtcbiAgdHJ5IHtcbiAgICBzdXBhYmFzZVVybCA9IERlbm8uZW52LmdldChcIlNVUEFCQVNFX1VSTFwiKTtcbiAgICBzZXJ2aWNlUm9sZUtleSA9IERlbm8uZW52LmdldChcIlNVUEFCQVNFX1NFUlZJQ0VfUk9MRV9LRVlcIik7XG4gICAgaWYgKCFzdXBhYmFzZVVybCB8fCAhc2VydmljZVJvbGVLZXkpIHJldHVybjtcblxuICAgIC8vIEEgbGluaGEgbmFzY2UgY29tcGxldGEgYW50ZXMgZG8gZW5yaXF1ZWNpbWVudG8uIEFzc2ltIGF0w6kgdW1hIGZhbGhhIG5hXG4gICAgLy8gcmVzb2x1w6fDo28gZGUgcHJvZmlsZV9pZCB0ZW0gdW0gcGF5bG9hZCBwcm9udG8gZSByZXByb2Nlc3PDoXZlbCBuYSBvdXRib3guXG4gICAgbGluaGEgPSBtb250YXJMaW5oYURlQ29uc3VtbyhlbnRyeSwgZW50cnkucHJvZmlsZUlkIHx8IG51bGwpO1xuXG4gICAgY29uc3QgbG9nS2V5ID0gYXdhaXQgY2hhdmVEZUxvZyhsaW5oYSk7XG4gICAgbGluaGEgPSB7XG4gICAgICAuLi5saW5oYSxcbiAgICAgIG1ldGFkYXRhOiB7IC4uLigobGluaGEubWV0YWRhdGEgPz8ge30pIGFzIFJlY29yZDxzdHJpbmcsIHVua25vd24+KSwgbG9nX2tleTogbG9nS2V5IH0sXG4gICAgfTtcblxuICAgIGlmICghZW50cnkucHJvZmlsZUlkICYmIGVudHJ5LnVzZXJJZCkge1xuICAgICAgY29uc3Qgc3VwYWJhc2UgPSBjcmVhdGVDbGllbnQoc3VwYWJhc2VVcmwsIHNlcnZpY2VSb2xlS2V5KTtcbiAgICAgIGxpbmhhLnByb2ZpbGVfaWQgPSBhd2FpdCByZXNvbHZlUHJvZmlsZUlkKHN1cGFiYXNlLCBlbnRyeS51c2VySWQpO1xuICAgIH1cblxuICAgIGlmIChhd2FpdCBncmF2YXJMb2dFc3NlbmNpYWwoc3VwYWJhc2VVcmwsIHNlcnZpY2VSb2xlS2V5LCBsaW5oYSwgbG9nS2V5KSA9PT0gXCJmYWxob3VcIikge1xuICAgICAgYXdhaXQgcmVnaXN0cmFyRmFsaGFEZUxvZyhzdXBhYmFzZVVybCwgc2VydmljZVJvbGVLZXksIGxpbmhhLCBcImluc2VydF9leGF1cmlkb1wiKTtcbiAgICB9XG4gIH0gY2F0Y2ggKGUpIHtcbiAgICBjb25zdCBtb3Rpdm8gPSBlIGluc3RhbmNlb2YgRXJyb3IgPyBlLm1lc3NhZ2UgOiBTdHJpbmcoZSk7XG4gICAgaWYgKCFsaW5oYSB8fCAhc3VwYWJhc2VVcmwgfHwgIXNlcnZpY2VSb2xlS2V5KSB7XG4gICAgICAvLyBTZW0gbGluaGEgKG1vbnRhZ2VtL25vcm1hbGl6YcOnw6NvIGV4cGxvZGl1KSBvdSBzZW0gcm90YSBkZSBwZXJzaXN0w6puY2lhXG4gICAgICAvLyBuw6NvIGjDoSBvdXRib3ggcG9zc8OtdmVsOiBhIGV2aWTDqm5jaWEgw6kgbyBtYXJjYWRvciBubyBsb2cgZGEgZnVuw6fDo28uXG4gICAgICBjb25zb2xlLmVycm9yKGBbYWktdXNhZ2VdW0xPRy1FU1NFTkNJQUwtUEVSRElET10gJHtKU09OLnN0cmluZ2lmeSh7IG1vdGl2byB9KX1gKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgYXdhaXQgcmVnaXN0cmFyRmFsaGFEZUxvZyhzdXBhYmFzZVVybCwgc2VydmljZVJvbGVLZXksIGxpbmhhLCBgcHJlX2luc2VydDoke21vdGl2b31gKTtcbiAgfVxufVxuXG4vLyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbi8vIElBLTA1MyDigJQgc3RyZWFtaW5nOiBtZWRpciBvIHF1ZSBkw6EgcGFyYSBtZWRpciBlIERFQ0xBUkFSIG8gcXVlIG7Do28gZGV1XG4vLyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cblxuLyoqIE8gcXVlIHNlIGNvbnNlZ3VpdSBvYnNlcnZhciBkZSB1bSBzdHJlYW0gZW50cmVndWUgYW8gY2xpZW50ZS4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgU3RyZWFtT3V0Y29tZSB7XG4gIC8qKiBPIHN0cmVhbSBhY2Fib3Ugc296aW5obyAobyBwcm92ZWRvciBtYW5kb3UgbyBmaW0pLiAqL1xuICBjb21wbGV0ZWQ6IGJvb2xlYW47XG4gIC8qKiBPIGNsaWVudGUgZGVzbGlnb3Ugbm8gbWVpbzogYSBzYcOtZGEgZm9pIFBBUkNJQUwuICovXG4gIGNhbmNlbGxlZDogYm9vbGVhbjtcbiAgLyoqIEJ5dGVzIGUgY2h1bmtzIHF1ZSBwYXNzYXJhbTogZmF0byBtZWRpZG8sIG8gbGFzdHJvIGRlIHF1YWxxdWVyIGVzdGltYXRpdmEuICovXG4gIGJ5dGVzOiBudW1iZXI7XG4gIGNodW5rczogbnVtYmVyO1xuICAvKiogVXNvIGRlY2xhcmFkbyBwZWxvIHByb3ZlZG9yIG5vIHByw7NwcmlvIHN0cmVhbSDigJQgYG51bGxgIHF1YW5kbyBlbGUgbsOjbyBkZWNsYXJhLiAqL1xuICB1c2FnZTogeyBpbnB1dFRva2VuczogbnVtYmVyOyBvdXRwdXRUb2tlbnM6IG51bWJlciB9IHwgbnVsbDtcbiAgLyoqIEZhbGhhIHF1ZSBpbnRlcnJvbXBldSBvIHN0cmVhbSwgcXVhbmRvIGhvdXZlLiAqL1xuICBlcnJvcjogc3RyaW5nIHwgbnVsbDtcbn1cblxuLyoqIFF1YW50byBkYSBjYXVkYSBkbyBzdHJlYW0gw6kgZ3VhcmRhZG8gcGFyYSBwcm9jdXJhciBvIGB1c2FnZWAgZmluYWwuICovXG5jb25zdCBDQVVEQV9NQVhJTUEgPSAxNl8zODQ7XG5cbi8qKlxuICogRXh0cmFpIG8gYHVzYWdlYCBkZSB1bSBzdHJlYW0gU1NFIChmb3JtYXRvIE9wZW5BSS1jb21wYXRpYmxlKS5cbiAqXG4gKiBPIGJsb2NvIGRlIHVzbyB2ZW0gbm8gw5pMVElNTyBjaHVuay4gTGluaGEgcGFyY2lhbCAoY2h1bmsgY29ydGFkbyBubyBtZWlvKSxcbiAqIGBbRE9ORV1gIGUgSlNPTiBpbnbDoWxpZG8gc8OjbyBJR05PUkFET1MgZGUgcHJvcMOzc2l0bzogdW0gSlNPTiBpbmNvbXBsZXRvIG7Do29cbiAqIHBvZGUgdmlyYXIgbsO6bWVybyDigJQgdmlyYSBhdXPDqm5jaWEgZGVjbGFyYWRhLCBxdWUgw6kgbyBxdWUgYSBldGFwYSBleGlnZS5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGV4dHJhaXJVc2FnZURvU3RyZWFtKFxuICB0ZXh0bzogc3RyaW5nLFxuKTogeyBpbnB1dFRva2VuczogbnVtYmVyOyBvdXRwdXRUb2tlbnM6IG51bWJlciB9IHwgbnVsbCB7XG4gIGxldCBhY2hhZG86IHsgaW5wdXRUb2tlbnM6IG51bWJlcjsgb3V0cHV0VG9rZW5zOiBudW1iZXIgfSB8IG51bGwgPSBudWxsO1xuICBmb3IgKGNvbnN0IGxpbmhhIG9mIHRleHRvLnNwbGl0KFwiXFxuXCIpKSB7XG4gICAgY29uc3QgY29udGV1ZG8gPSBsaW5oYS50cmltKCk7XG4gICAgaWYgKCFjb250ZXVkby5zdGFydHNXaXRoKFwiZGF0YTpcIikpIGNvbnRpbnVlO1xuICAgIGNvbnN0IHBheWxvYWQgPSBjb250ZXVkby5zbGljZShcImRhdGE6XCIubGVuZ3RoKS50cmltKCk7XG4gICAgaWYgKHBheWxvYWQgPT09IFwiXCIgfHwgcGF5bG9hZCA9PT0gXCJbRE9ORV1cIikgY29udGludWU7XG4gICAgbGV0IG9iamV0bzogdW5rbm93bjtcbiAgICB0cnkge1xuICAgICAgb2JqZXRvID0gSlNPTi5wYXJzZShwYXlsb2FkKTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIGNvbnRpbnVlO1xuICAgIH1cbiAgICBjb25zdCB1c28gPSAob2JqZXRvIGFzIHsgdXNhZ2U/OiB1bmtub3duIH0gfCBudWxsKT8udXNhZ2U7XG4gICAgaWYgKHR5cGVvZiB1c28gIT09IFwib2JqZWN0XCIgfHwgdXNvID09PSBudWxsKSBjb250aW51ZTtcbiAgICBjb25zdCBicnV0byA9IHVzbyBhcyB7IHByb21wdF90b2tlbnM/OiB1bmtub3duOyBjb21wbGV0aW9uX3Rva2Vucz86IHVua25vd24gfTtcbiAgICBhY2hhZG8gPSB7XG4gICAgICBpbnB1dFRva2VuczogTnVtYmVyKGJydXRvLnByb21wdF90b2tlbnMgPz8gMCksXG4gICAgICBvdXRwdXRUb2tlbnM6IE51bWJlcihicnV0by5jb21wbGV0aW9uX3Rva2VucyA/PyAwKSxcbiAgICB9O1xuICB9XG4gIHJldHVybiBhY2hhZG87XG59XG5cbi8qKlxuICogRW1icnVsaGEgbyBjb3JwbyBkZSB1bSBzdHJlYW0gcGFyYSBtZWRpciBvIHF1ZSBwYXNzYSBwb3IgZWxlLCBzZW0gYXRyYXNhciBuZW1cbiAqIGFsdGVyYXIgdW0gYnl0ZSBkbyBxdWUgbyBjbGllbnRlIHJlY2ViZS5cbiAqXG4gKiBQb3IgcXVlIGVtYnJ1bGhhciBlbSB2ZXogZGUgcmVnaXN0cmFyIGFudGVzIGRlIGRldm9sdmVyOiBudW0gc3RyZWFtIG8gY29uc3Vtb1xuICogc8OzIGV4aXN0ZSBubyBGSU0gKG8gYHVzYWdlYCBjaGVnYSBubyDDumx0aW1vIGNodW5rKSBlIG8gY2FuY2VsYW1lbnRvIHPDsyDDqVxuICogb2JzZXJ2w6F2ZWwgcXVhbmRvIG8gY2xpZW50ZSBkZXNsaWdhLiBSZWdpc3RyYXIgYW50ZXMgc2VyaWEgcmVnaXN0cmFyIHVtIGNodXRlO1xuICogcmVnaXN0cmFyIGRlcG9pcyBkbyBgcmV0dXJuYCBudW5jYSBhY29udGVjZSDigJQgZXJhIGV4YXRhbWVudGUgbyBkZWZlaXRvOiBhXG4gKiBjaGFtYWRhIHBhZ2EgZGUgc3RyZWFtaW5nIG7Do28gZ2VyYXZhIGxpbmhhIG5lbmh1bWEgZW0gYGFpX3VzYWdlX2xvZ3NgLlxuICpcbiAqIGBhb1Rlcm1pbmFyYCDDqSBjaGFtYWRvIEVYQVRBTUVOVEUgVU1BIFZFWiDigJQgbm8gZmltLCBubyBjYW5jZWxhbWVudG8gb3Ugbm9cbiAqIGVycm8uIE8gY2hhbWFkb3IgZGV2ZSBlbnRyZWdhciBhIHByb21lc3NhIGEgYGxvZ0FpVXNhZ2VEZXRhY2hlZGAgKHF1ZSB1c2FcbiAqIGBFZGdlUnVudGltZS53YWl0VW50aWxgKSBwYXJhIG8gcmVnaXN0cm8gbsOjbyBzZSBwZXJkZXIgcXVhbmRvIGEgZnVuw6fDo29cbiAqIGVuY2VycmFyLlxuICovXG5leHBvcnQgZnVuY3Rpb24gbWVkaXJTdHJlYW0oXG4gIGNvcnBvOiBSZWFkYWJsZVN0cmVhbTxVaW50OEFycmF5PiB8IG51bGwsXG4gIGFvVGVybWluYXI6IChkZXNmZWNobzogU3RyZWFtT3V0Y29tZSkgPT4gdm9pZCB8IFByb21pc2U8dm9pZD4sXG4pOiBSZWFkYWJsZVN0cmVhbTxVaW50OEFycmF5PiB8IG51bGwge1xuICBpZiAoY29ycG8gPT09IG51bGwpIHJldHVybiBudWxsO1xuXG4gIGNvbnN0IGxlaXRvciA9IGNvcnBvLmdldFJlYWRlcigpO1xuICBjb25zdCBkZWNvZGlmaWNhZG9yID0gbmV3IFRleHREZWNvZGVyKCk7XG4gIGxldCBieXRlcyA9IDA7XG4gIGxldCBjaHVua3MgPSAwO1xuICBsZXQgY2F1ZGEgPSBcIlwiO1xuICBsZXQgZW5jZXJyYWRvID0gZmFsc2U7XG5cbiAgY29uc3QgZW5jZXJyYXIgPSBhc3luYyAocGFyY2lhbDogUGFydGlhbDxTdHJlYW1PdXRjb21lPik6IFByb21pc2U8dm9pZD4gPT4ge1xuICAgIGlmIChlbmNlcnJhZG8pIHJldHVybjtcbiAgICBlbmNlcnJhZG8gPSB0cnVlO1xuICAgIGF3YWl0IGFvVGVybWluYXIoe1xuICAgICAgY29tcGxldGVkOiBwYXJjaWFsLmNvbXBsZXRlZCA/PyBmYWxzZSxcbiAgICAgIGNhbmNlbGxlZDogcGFyY2lhbC5jYW5jZWxsZWQgPz8gZmFsc2UsXG4gICAgICBieXRlcyxcbiAgICAgIGNodW5rcyxcbiAgICAgIHVzYWdlOiBleHRyYWlyVXNhZ2VEb1N0cmVhbShjYXVkYSksXG4gICAgICBlcnJvcjogcGFyY2lhbC5lcnJvciA/PyBudWxsLFxuICAgIH0pO1xuICB9O1xuXG4gIHJldHVybiBuZXcgUmVhZGFibGVTdHJlYW08VWludDhBcnJheT4oe1xuICAgIGFzeW5jIHB1bGwoY29udHJvbGFkb3IpIHtcbiAgICAgIHRyeSB7XG4gICAgICAgIGNvbnN0IHsgZG9uZSwgdmFsdWUgfSA9IGF3YWl0IGxlaXRvci5yZWFkKCk7XG4gICAgICAgIGlmIChkb25lKSB7XG4gICAgICAgICAgY29udHJvbGFkb3IuY2xvc2UoKTtcbiAgICAgICAgICBhd2FpdCBlbmNlcnJhcih7IGNvbXBsZXRlZDogdHJ1ZSB9KTtcbiAgICAgICAgICByZXR1cm47XG4gICAgICAgIH1cbiAgICAgICAgaWYgKHZhbHVlKSB7XG4gICAgICAgICAgY2h1bmtzICs9IDE7XG4gICAgICAgICAgYnl0ZXMgKz0gdmFsdWUuYnl0ZUxlbmd0aDtcbiAgICAgICAgICBjYXVkYSA9IChjYXVkYSArIGRlY29kaWZpY2Fkb3IuZGVjb2RlKHZhbHVlLCB7IHN0cmVhbTogdHJ1ZSB9KSkuc2xpY2UoLUNBVURBX01BWElNQSk7XG4gICAgICAgICAgY29udHJvbGFkb3IuZW5xdWV1ZSh2YWx1ZSk7XG4gICAgICAgIH1cbiAgICAgIH0gY2F0Y2ggKGVycm8pIHtcbiAgICAgICAgY29uc3QgbW90aXZvID0gZXJybyBpbnN0YW5jZW9mIEVycm9yID8gZXJyby5tZXNzYWdlIDogU3RyaW5nKGVycm8pO1xuICAgICAgICB0cnkge1xuICAgICAgICAgIGNvbnRyb2xhZG9yLmVycm9yKGVycm8pO1xuICAgICAgICB9IGNhdGNoIHtcbiAgICAgICAgICAvLyBDb250cm9sYWRvciBqw6EgZmVjaGFkbzogbyBxdWUgaW1wb3J0YSBhcXVpIMOpIG8gcmVnaXN0cm8gZG8gZGVzZmVjaG8uXG4gICAgICAgIH1cbiAgICAgICAgYXdhaXQgZW5jZXJyYXIoeyBlcnJvcjogbW90aXZvIH0pO1xuICAgICAgfVxuICAgIH0sXG4gICAgYXN5bmMgY2FuY2VsKG1vdGl2bykge1xuICAgICAgdHJ5IHtcbiAgICAgICAgYXdhaXQgbGVpdG9yLmNhbmNlbChtb3Rpdm8pO1xuICAgICAgfSBjYXRjaCB7XG4gICAgICAgIC8vIENhbmNlbGFyIHVtIHN0cmVhbSBqw6EgZW5jZXJyYWRvIG7Do28gw6kgZmFsaGEgcGFyYSBxdWVtIGNhbmNlbGEuXG4gICAgICB9XG4gICAgICBhd2FpdCBlbmNlcnJhcih7IGNhbmNlbGxlZDogdHJ1ZSB9KTtcbiAgICB9LFxuICB9KTtcbn1cblxuLy8gLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tXG4vLyBJQS0wNTQg4oCUIGHDp8OjbywgdGVudGF0aXZhIGUgY29icmFuw6dhXG4vLyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbi8vIE8gcHJvYmxlbWEgcXVlIGVzdGFzIGZ1bsOnw7VlcyByZXNvbHZlbSwgbWVkaWRvIG5vIGRlc2VuaG8gYXR1YWw6IHVtYSBBw4fDg08gZG9cbi8vIHVzdcOhcmlvIHBvZGUgdmlyYXIgVsOBUklBUyBsaW5oYXMgZW0gYGFpX3VzYWdlX2xvZ3NgIOKAlCB1bWEgcG9yIHRlbnRhdGl2YVxuLy8gKHJldHJ5IGRhIGZpbGEsIGBhdHRlbXB0YCkgZSB1bWEgcG9yIHNhbHRvIGRlIGZhbGxiYWNrIChvcmlnZW0gcXVlIGZhbGhvdSArXG4vLyBkZXN0aW5vIHF1ZSBhdGVuZGV1KS4gTGVyIGVzc2FzIGxpbmhhcyBpbmdlbnVhbWVudGUgaW5mbGEgYSBjb250YSBkdWFzIHZlemVzOlxuLy8gY29udGEtc2UgMiBcImHDp8O1ZXNcIiBvbmRlIGhvdXZlIDEgY2xpcXVlLCBlIHNvbWEtc2UgdGFyaWZhIHBvciBsaW5oYSBvbmRlIHBhcnRlXG4vLyBkYXMgbGluaGFzIMOpIGEgTUVTTUEgaW50ZW7Dp8Ojby5cbi8vXG4vLyBSZWdyYXMgYWRvdGFkYXMgKGUgcG9yIHF1w6opOlxuLy8gIDEuIEHDh8ODTyA9IGByZXF1ZXN0X2lkYCAoYSBpbnRlbsOnw6NvIGRvIHVzdcOhcmlvLCBsZXZhZGEgZG8gY2xpcXVlIGFvIGxvZyBwZWxhXG4vLyAgICAgSUEtMDUxKS4gU2VtIGByZXF1ZXN0X2lkYCwgY2FpIHBhcmEgYGpvYl9pZGA6IMOpIGEgbWVsaG9yIGlkZW50aWRhZGUgZGVcbi8vICAgICBpbnRlbsOnw6NvIGRpc3BvbsOtdmVsLCBlIMOpIGhvbmVzdG8gYXNzdW1pciBxdWUgdW1hIGHDp8OjbyBmaWNvdSBzZW0gaWQuXG4vLyAgMi4gVEVOVEFUSVZBID0gdW1hIExJTkhBID0gdW1hIGNoYW1hZGEgYW8gcHJvdmVkb3IuIFRlbnRhdGl2YSBOw4NPIMOpIGHDp8Ojbzpcbi8vICAgICB0csOqcyB0ZW50YXRpdmFzIGRvIG1lc21vIHJlcXVlc3RfaWQgY29udGludWFtIHNlbmRvIFVNQSBhw6fDo28uXG4vLyAgMy4gQ09CUkFOw4dBID0gc8OzIGNvbnN1bW8gTUVESURPIGVudHJhIGVtIHRva2VuLiBMaW5oYSBzZW0gbWVkacOnw6NvXG4vLyAgICAgKGB1c2FnZV91bmtub3duYCkgbsOjbyB2aXJhIHplcm86IGZpY2EgZGUgZm9yYSBkYSBzb21hIGUgw6kgY29udGFkYSDDoFxuLy8gICAgIHBhcnRlLiDDiSBhIG1lc21hIHJlZ3JhIGrDoSBjb25nZWxhZGEgZW0gYF9zaGFyZWQvYWktYnVkZ2V0LnRzYFxuLy8gICAgIChcInZhbG9yZXMgZXN0aW1hZG9zIG51bmNhIHPDo28gZmF0dXJhbWVudG8gY29uZmlybWFkb1wiKSDigJQgYSBJQS0wNTQgZXN0ZW5kZVxuLy8gICAgIGVzc2UgY3JpdMOpcmlvIGVtIHZleiBkZSBjcmlhciB1bSBzZWd1bmRvLlxuLy8gIDQuIEZBTEhBL0NBTkNFTEFNRU5UTyBDT00gQ09OU1VNTyBDT0JSQTogdW0gc3RyZWFtIGludGVycm9tcGlkbyBvdSB1bWFcbi8vICAgICByZXNwb3N0YSBxdWUgZmFsaG91IGRlcG9pcyBkZSBjb25zdW1pciB0b2tlbnMgZ2FzdG91IGRpbmhlaXJvIGRlIHZlcmRhZGVcbi8vICAgICAoSUEtMDUzKS4gTyBxdWUgTsODTyBjb2JyYSDDqSBmYWxoYSBzZW0gY2hhbWFkYSBhbyBwcm92ZWRvciAobmVnYWRvIHBvclxuLy8gICAgIHF1b3RhLCBibG9xdWVhZG8gcG9yIGd1YXJkYSwgcHVsYWRvKS5cbi8vICA1LiBBIE1FU01BIExJTkhBIERVQVMgVkVaRVMgQ09OVEEgVU1BOiBkZWR1cGxpY2HDp8OjbyBwb3IgYGlkYCwgcG9ycXVlXG4vLyAgICAgcmVlbnRyZWdhIGRlIGluc2VydCDDqSBvIG1vZG8gbWFpcyBiYW5hbCBkZSBkb2JyYXIgdW0gcmVsYXTDs3Jpby5cblxuLyoqIFVtYSBsaW5oYSBkZSBjb25zdW1vIOKAlCBkbyBiYW5jbyBvdSBkZSB1bSBzdHViIGRlIHRlc3RlLiAqL1xuZXhwb3J0IGludGVyZmFjZSBMaW5oYURlQ29uc3VtbyB7XG4gIGlkOiBzdHJpbmc7XG4gIHJlcXVlc3RJZD86IHN0cmluZyB8IG51bGw7XG4gIGpvYklkPzogc3RyaW5nIHwgbnVsbDtcbiAgYXR0ZW1wdD86IG51bWJlciB8IG51bGw7XG4gIHN0YXR1cz86IHN0cmluZyB8IG51bGw7XG4gIGlucHV0VG9rZW5zPzogbnVtYmVyIHwgbnVsbDtcbiAgb3V0cHV0VG9rZW5zPzogbnVtYmVyIHwgbnVsbDtcbiAgdXNhZ2VVbmtub3duPzogYm9vbGVhbiB8IG51bGw7XG4gIGNyZWF0ZWRBdD86IHN0cmluZyB8IG51bGw7XG59XG5cbi8qKiBFc3RhZG9zIHF1ZSBzaWduaWZpY2FtIFwibsOjbyBob3V2ZSBjaGFtYWRhIHBhZ2EgYW8gcHJvdmVkb3JcIi4gKi9cbmNvbnN0IFNUQVRVU19TRU1fQ0hBTUFEQSA9IG5ldyBTZXQoW1xuICBcImRlbmllZFwiLFxuICBcInNraXBwZWRcIixcbiAgXCJyYXRlX2xpbWl0ZWRcIixcbiAgXCJidWRnZXRfZGVuaWVkXCIsXG4gIC8vIElBLTA1MDogdGVudGF0aXZhIGJsb3F1ZWFkYSBwZWxvIGNpcmN1aXRvIGFiZXJ0byDigJQgbyBwcm92ZWRvciBuZW0gZm9pIGNoYW1hZG8uXG4gIFwiY2lyY3VpdF9vcGVuXCIsXG5dKTtcblxuLyoqIEEgbGluaGEgcmVwcmVzZW50YSBjb25zdW1vIFJFQUwgcXVlIGRldmUgZW50cmFyIG5hIGNvbnRhPyAqL1xuZXhwb3J0IGZ1bmN0aW9uIGNvbnRhUGFyYVF1b3RhKGxpbmhhOiBMaW5oYURlQ29uc3Vtbyk6IHsgY29icmE6IGJvb2xlYW47IG1vdGl2bzogc3RyaW5nIH0ge1xuICBjb25zdCBzdGF0dXMgPSAobGluaGEuc3RhdHVzID8/IFwiXCIpLnRvTG93ZXJDYXNlKCk7XG5cbiAgaWYgKFNUQVRVU19TRU1fQ0hBTUFEQS5oYXMoc3RhdHVzKSkge1xuICAgIHJldHVybiB7IGNvYnJhOiBmYWxzZSwgbW90aXZvOiBcInNlbV9jaGFtYWRhX2FvX3Byb3ZlZG9yXCIgfTtcbiAgfVxuICBpZiAobGluaGEudXNhZ2VVbmtub3duID09PSB0cnVlKSB7XG4gICAgcmV0dXJuIHsgY29icmE6IGZhbHNlLCBtb3Rpdm86IFwic2VtX21lZGljYW9cIiB9O1xuICB9XG5cbiAgY29uc3QgZW50cmFkYSA9IGxpbmhhLmlucHV0VG9rZW5zID8/IG51bGw7XG4gIGNvbnN0IHNhaWRhID0gbGluaGEub3V0cHV0VG9rZW5zID8/IG51bGw7XG4gIGlmIChlbnRyYWRhID09PSBudWxsICYmIHNhaWRhID09PSBudWxsKSB7XG4gICAgcmV0dXJuIHsgY29icmE6IGZhbHNlLCBtb3Rpdm86IFwic2VtX21lZGljYW9cIiB9O1xuICB9XG5cbiAgLy8gRmFsaGEgZSBjYW5jZWxhbWVudG8gQ09NIG1lZGnDp8OjbyBjb2JyYW06IG8gcHJvdmVkb3IgZm9pIGNoYW1hZG8gZSBjb25zdW1pdS5cbiAgcmV0dXJuIHsgY29icmE6IHRydWUsIG1vdGl2bzogc3RhdHVzID09PSBcIlwiID8gXCJtZWRpZG9cIiA6IFwibWVkaWRvX1wiICsgc3RhdHVzIH07XG59XG5cbi8qKiBJZGVudGlkYWRlIGRhIEHDh8ODTzogbyBpZCBkbyBjbGlxdWU7IHNlbSBlbGUsIG8gam9iIMOpIGEgbWVsaG9yIGFwcm94aW1hw6fDo28uICovXG5leHBvcnQgZnVuY3Rpb24gaWRlbnRpZGFkZURhQWNhbyhsaW5oYTogTGluaGFEZUNvbnN1bW8pOiBzdHJpbmcgfCBudWxsIHtcbiAgaWYgKGxpbmhhLnJlcXVlc3RJZCkgcmV0dXJuIFwicmVxOlwiICsgbGluaGEucmVxdWVzdElkO1xuICBpZiAobGluaGEuam9iSWQpIHJldHVybiBcImpvYjpcIiArIGxpbmhhLmpvYklkO1xuICByZXR1cm4gbnVsbDtcbn1cblxuLyoqXG4gKiBJQS0wNTQg4oCUIHN0YXR1cyBxdWUgTsODTyBjb25zb21lbSBhIHF1b3RhIGRpw6FyaWEgKG5lbmh1bWEgY2hhbWFkYSBhbyBwcm92ZWRvcikuXG4gKiBFeHBvcnRhZG8gcGFyYSBhIGd1YXJkYSBmaWx0cmFyIG5vIHNlcnZpZG9yIGNvbSBhIE1FU01BIGxpc3RhIGRlc3RhIHJlZ3JhLlxuICovXG5leHBvcnQgY29uc3QgU1RBVFVTX0ZPUkFfREFfUVVPVEE6IHJlYWRvbmx5IHN0cmluZ1tdID0gWy4uLlNUQVRVU19TRU1fQ0hBTUFEQV07XG5cbi8qKlxuICogSUEtMDU0IOKAlCBtYWlvciBgYXR0ZW1wdGAgcXVlIGFpbmRhIGNvbnRhIGNvbW8gQcOHw4NPIG5hIHF1b3RhLiBgYXR0ZW1wdGAgc8OzIMOpXG4gKiBncmF2YWRvIHBlbG8gc2Vydmlkb3IgKGBhaV9qb2JzLmF0dGVtcHRfY291bnRgLCBxdWUgbyBgY2xhaW1fYWlfam9ic2BcbiAqIGluY3JlbWVudGE6IDHCqiBleGVjdcOnw6NvID0gMSk7IGBhdHRlbXB0ID4gMWAgw6kgcmV0cnkgZGEgZmlsYSBkYSBNRVNNQSBhw6fDo28uXG4gKiBMaW5oYSBzZW0gYGF0dGVtcHRgIChjaGFtYWRhIGRpcmV0YSBwb3IgSFRUUCkgY29udGEuXG4gKi9cbmV4cG9ydCBjb25zdCBRVU9UQV9BVFRFTVBUX01BWElNTyA9IDE7XG5cbi8qKlxuICogSUEtMDU0IOKAlCBhIGxpbmhhIGNvbnNvbWUgcXVvdGE/IEEgcXVvdGEgY29udGEgQcOHw4NPLCBuw6NvIGNvYnJhbsOnYSwgZSB1c2EgU8OTXG4gKiBjYW1wb3MgZ2VyYWRvcyBwZWxvIHNlcnZpZG9yIOKAlCBudW5jYSBgcmVxdWVzdF9pZGAgKHZlbSBkbyBoZWFkZXIgZG8gY2xpZW50ZTpcbiAqIHJlcGV0aXIgbyBtZXNtbyB1dWlkIGZhcmlhIG8gZGlhIGludGVpcm8gdmFsZXIgMSBhw6fDo28pLlxuICpcbiAqIC0gc3RhdHVzIHNlbSBjaGFtYWRhIGFvIHByb3ZlZG9yIChuZWdhZGEsIHJhdGUgbGltaXQsIG9yw6dhbWVudG8sIGNpcmN1aXRvKSA9IDA7XG4gKiAtIHJldHJ5IGRhIGZpbGEgKGBhdHRlbXB0ID4gMWApID0gMCDigJQgYSAxwqogdGVudGF0aXZhIGrDoSBjb250b3UgYSBhw6fDo287XG4gKiAtIHRvZG8gbyByZXN0byA9IDEgcG9yIGxpbmhhLCBjb20gb3Ugc2VtIHRva2VucyBtZWRpZG9zLiBOw4NPIHVzYVxuICogICBgY29udGFQYXJhUXVvdGEoKS5jb2JyYWA6IGHDp8OjbyBjYWxjdWxhZGEgKGByZWdpc3RyYXJBY2FvQ2FsY3VsYWRhYCxcbiAqICAgdXNhZ2VfdW5rbm93bikgb3Ugc3RyZWFtIHNlbSBtZWRpw6fDo28gdmlyYXJpYW0gYnlwYXNzLlxuICpcbiAqIEZhbGxiYWNrOiBvIGBhaS1wcm94eWAgZ3JhdmEgVU1BIGxpbmhhIHBvciBwZWRpZG8gKHN0YXR1cyBgZmFsbGJhY2tgID0gcXVlbVxuICogYXRlbmRldSk7IG7Do28gZXhpc3RlIGxpbmhhIHNlcGFyYWRhIGRvIHNhbHRvLCBlbnTDo28gZWxhIGNvbnRhIGNvbW8gYSBhw6fDo28uXG4gKlxuICogw4kgYSBtZXNtYSByZWdyYSBxdWUgYGVuZm9yY2VBaUd1YXJkc2AgYXBsaWNhIGNvbW8gZmlsdHJvIG5vIHNlcnZpZG9yXG4gKiAoY29udGFnZW0gZXhhdGEsIHNlbSBiYWl4YXIgbGluaGFzKTsgZXN0YSBmdW7Dp8OjbyBleGlzdGUgcGFyYSB0ZXN0w6EtbGEuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBsaW5oYUNvbnNvbWVRdW90YShsaW5oYTogUGljazxMaW5oYURlQ29uc3VtbywgXCJzdGF0dXNcIiB8IFwiYXR0ZW1wdFwiPik6IGJvb2xlYW4ge1xuICBpZiAoU1RBVFVTX1NFTV9DSEFNQURBLmhhcygobGluaGEuc3RhdHVzID8/IFwiXCIpLnRvTG93ZXJDYXNlKCkpKSByZXR1cm4gZmFsc2U7XG4gIGNvbnN0IHRlbnRhdGl2YSA9IGxpbmhhLmF0dGVtcHQgPz8gbnVsbDtcbiAgcmV0dXJuIHRlbnRhdGl2YSA9PT0gbnVsbCB8fCB0ZW50YXRpdmEgPD0gUVVPVEFfQVRURU1QVF9NQVhJTU87XG59XG5cbi8qKiBUb3RhaXMgcmVjb25jaWxpYWRvcyBkZSB1bSBjb25qdW50byBkZSBsaW5oYXMgZGUgY29uc3Vtby4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgUmVjb25jaWxpYWNhb0RlQ29uc3VtbyB7XG4gIC8qKiBJbnRlbsOnw7VlcyBkaXN0aW50YXMgZG8gdXN1w6FyaW8g4oCUIE5VTkNBIG8gbsO6bWVybyBkZSBsaW5oYXMuICovXG4gIGFjb2VzOiBudW1iZXI7XG4gIC8qKiBDaGFtYWRhcyBhbyBwcm92ZWRvciAobGluaGFzIMO6bmljYXMpLiAqL1xuICB0ZW50YXRpdmFzOiBudW1iZXI7XG4gIHN1Y2Vzc29zOiBudW1iZXI7XG4gIGZhbGhhczogbnVtYmVyO1xuICBjYW5jZWxhbWVudG9zOiBudW1iZXI7XG4gIC8qKiBUb2tlbnMgc29tYWRvcyBBUEVOQVMgZGUgbGluaGFzIGNvbSBtZWRpw6fDo28uICovXG4gIHRva2Vuc01lZGlkb3M6IG51bWJlcjtcbiAgLyoqIExpbmhhcyBzZW0gbWVkacOnw6NvOiBhdXPDqm5jaWEgZGVjbGFyYWRhLCBudW5jYSBzb21hZGEgY29tbyB6ZXJvLiAqL1xuICBsaW5oYXNTZW1NZWRpY2FvOiBudW1iZXI7XG4gIGxpbmhhc0NvYnJhZGFzOiBudW1iZXI7XG4gIC8qKiBBw6fDtWVzIHF1ZSB0aXZlcmFtIG1haXMgZGUgdW1hIHRlbnRhdGl2YSAocmV0cnkgb3UgZmFsbGJhY2spLiAqL1xuICBhY29lc0NvbU1haXNEZVVtYVRlbnRhdGl2YTogbnVtYmVyO1xuICAvKiogTGluaGFzIHJlcGV0aWRhcyAoYGlkYCBpZ3VhbCkgZGVzY2FydGFkYXM6IHByb3ZhIGRlIHF1ZSBuw6NvIGRvYnJvdS4gKi9cbiAgbGluaGFzRHVwbGljYWRhc0lnbm9yYWRhczogbnVtYmVyO1xuICAvKiogTGluaGFzIHNlbSBpZGVudGlkYWRlIGRlIGHDp8OjbzogY29udGFtIGNvbW8gdGVudGF0aXZhLCBuw6NvIGNvbW8gYcOnw6NvLiAqL1xuICBsaW5oYXNTZW1JZGVudGlkYWRlRGVBY2FvOiBudW1iZXI7XG59XG5cbi8qKlxuICogUmVjb25jaWxpYSBsaW5oYXMgZGUgY29uc3VtbyBlbSBhw6fDtWVzLCB0ZW50YXRpdmFzLCBmYWxoYXMgZSBjb25zdW1vLlxuICpcbiAqIFByb3ByaWVkYWRlIHF1ZSBvIGFjZWl0ZSBleGlnZSwgZSBxdWUgb3MgdGVzdGVzIHByb3ZhbTogKipkdWFzIGxpbmhhcyBkb1xuICogbWVzbW8gYHJlcXVlc3RfaWRgIChvcmlnZW0gcXVlIGZhbGhvdSArIGZhbGxiYWNrIHF1ZSBhdGVuZGV1KSBzw6NvIFVNQSBhw6fDo28gZVxuICogRFVBUyB0ZW50YXRpdmFzKiog4oCUIG7Do28gZHVhcyBhw6fDtWVzLiBFIHRva2VucyBudW5jYSBzw6NvIHNvbWFkb3MgYSBwYXJ0aXIgZGVcbiAqIGxpbmhhIHNlbSBtZWRpw6fDo28uXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiByZWNvbmNpbGlhckNvbnN1bW8obGluaGFzOiBMaW5oYURlQ29uc3Vtb1tdKTogUmVjb25jaWxpYWNhb0RlQ29uc3VtbyB7XG4gIGNvbnN0IHZpc3RhcyA9IG5ldyBTZXQ8c3RyaW5nPigpO1xuICBjb25zdCBhY29lcyA9IG5ldyBTZXQ8c3RyaW5nPigpO1xuICBjb25zdCB0ZW50YXRpdmFzUG9yQWNhbyA9IG5ldyBNYXA8c3RyaW5nLCBudW1iZXI+KCk7XG5cbiAgY29uc3QgdG90YWlzOiBSZWNvbmNpbGlhY2FvRGVDb25zdW1vID0ge1xuICAgIGFjb2VzOiAwLFxuICAgIHRlbnRhdGl2YXM6IDAsXG4gICAgc3VjZXNzb3M6IDAsXG4gICAgZmFsaGFzOiAwLFxuICAgIGNhbmNlbGFtZW50b3M6IDAsXG4gICAgdG9rZW5zTWVkaWRvczogMCxcbiAgICBsaW5oYXNTZW1NZWRpY2FvOiAwLFxuICAgIGxpbmhhc0NvYnJhZGFzOiAwLFxuICAgIGFjb2VzQ29tTWFpc0RlVW1hVGVudGF0aXZhOiAwLFxuICAgIGxpbmhhc0R1cGxpY2FkYXNJZ25vcmFkYXM6IDAsXG4gICAgbGluaGFzU2VtSWRlbnRpZGFkZURlQWNhbzogMCxcbiAgfTtcblxuICBmb3IgKGNvbnN0IGxpbmhhIG9mIGxpbmhhcykge1xuICAgIGlmICh2aXN0YXMuaGFzKGxpbmhhLmlkKSkge1xuICAgICAgdG90YWlzLmxpbmhhc0R1cGxpY2FkYXNJZ25vcmFkYXMgKz0gMTtcbiAgICAgIGNvbnRpbnVlO1xuICAgIH1cbiAgICB2aXN0YXMuYWRkKGxpbmhhLmlkKTtcbiAgICB0b3RhaXMudGVudGF0aXZhcyArPSAxO1xuXG4gICAgY29uc3Qgc3RhdHVzID0gKGxpbmhhLnN0YXR1cyA/PyBcIlwiKS50b0xvd2VyQ2FzZSgpO1xuICAgIC8vICdyZXF1ZXN0X2Vycm9yJyAoSUEtMDUwKSA9IGVycm8gSFRUUCBkbyBQRURJRE8gKDR4eCk6IGEgYcOnw6NvIGZhbGhvdSBlIHNlZ3VlXG4gICAgLy8gY29udGFkYSBjb21vIGZhbGhhIGFxdWkg4oCUIG8gY2lyY3VpdG8gw6kgcXVlbSBpZ25vcmEgKG7Do28gw6kgcXVlZGEgZG8gcHJvdmVkb3IpLlxuICAgIGlmIChzdGF0dXMgPT09IFwiZXJyb3JcIiB8fCBzdGF0dXMgPT09IFwicmVxdWVzdF9lcnJvclwiKSB0b3RhaXMuZmFsaGFzICs9IDE7XG4gICAgZWxzZSBpZiAoc3RhdHVzID09PSBcImNhbmNlbGxlZFwiKSB0b3RhaXMuY2FuY2VsYW1lbnRvcyArPSAxO1xuICAgIGVsc2UgaWYgKHN0YXR1cyA9PT0gXCJzdWNjZXNzXCIgfHwgc3RhdHVzID09PSBcImZhbGxiYWNrXCIpIHRvdGFpcy5zdWNlc3NvcyArPSAxO1xuXG4gICAgY29uc3QgYWNhbyA9IGlkZW50aWRhZGVEYUFjYW8obGluaGEpO1xuICAgIGlmIChhY2FvID09PSBudWxsKSB7XG4gICAgICB0b3RhaXMubGluaGFzU2VtSWRlbnRpZGFkZURlQWNhbyArPSAxO1xuICAgIH0gZWxzZSB7XG4gICAgICBpZiAoIWFjb2VzLmhhcyhhY2FvKSkgYWNvZXMuYWRkKGFjYW8pO1xuICAgICAgdGVudGF0aXZhc1BvckFjYW8uc2V0KGFjYW8sICh0ZW50YXRpdmFzUG9yQWNhby5nZXQoYWNhbykgPz8gMCkgKyAxKTtcbiAgICB9XG5cbiAgICBjb25zdCB2ZXJlZGl0byA9IGNvbnRhUGFyYVF1b3RhKGxpbmhhKTtcbiAgICBpZiAodmVyZWRpdG8uY29icmEpIHtcbiAgICAgIHRvdGFpcy5saW5oYXNDb2JyYWRhcyArPSAxO1xuICAgICAgdG90YWlzLnRva2Vuc01lZGlkb3MgKz0gKGxpbmhhLmlucHV0VG9rZW5zID8/IDApICsgKGxpbmhhLm91dHB1dFRva2VucyA/PyAwKTtcbiAgICB9IGVsc2UgaWYgKHZlcmVkaXRvLm1vdGl2byA9PT0gXCJzZW1fbWVkaWNhb1wiKSB7XG4gICAgICB0b3RhaXMubGluaGFzU2VtTWVkaWNhbyArPSAxO1xuICAgIH1cbiAgfVxuXG4gIHRvdGFpcy5hY29lcyA9IGFjb2VzLnNpemU7XG4gIGZvciAoY29uc3QgcXVhbnRpZGFkZSBvZiB0ZW50YXRpdmFzUG9yQWNhby52YWx1ZXMoKSkge1xuICAgIGlmIChxdWFudGlkYWRlID4gMSkgdG90YWlzLmFjb2VzQ29tTWFpc0RlVW1hVGVudGF0aXZhICs9IDE7XG4gIH1cbiAgcmV0dXJuIHRvdGFpcztcbn1cblxuLyoqXG4gKiBJQS0wNTQgLyBJQS1RVU9UQS0wMDEg4oCUIHJlZ2lzdHJhIFVNQSBhw6fDo28gY2FsY3VsYWRhIChzZW0gY2hhbWFkYSBhbyBtb2RlbG8pLlxuICpcbiAqIE8gZGVmZWl0byBxdWUgaXN0byBmZWNoYTogYGVuZm9yY2VBaUd1YXJkc2AgbWVkZSBhIHF1b3RhIGRpw6FyaWEgQ09OVEFORE9cbiAqIGxpbmhhcyBkZSBgYWlfdXNhZ2VfbG9nc2AgcG9yICh1c2VyX2lkLCBmdW5jdGlvbl9uYW1lKSDigJQgbWFzIG9zIGhhbmRsZXJzXG4gKiBjYWxjdWxhZG9zIChgYWktY2h1cm4tYW5hbHlzaXNgLCBgYWktY2xhc3NpZnktdGlja2V0c2ApIHJlc3BvbmRpYW0gcG9yIHJlZ3Jhc1xuICogcHLDs3ByaWFzIGUgbnVuY2EgZ3JhdmF2YW0gYSBsaW5oYS4gQSBhw6fDo28gcGFzc2F2YSBwZWxhIGd1YXJkYSBlIGVyYSBpbnZpc8OtdmVsXG4gKiBwYXJhIGEgcXVvdGE6IGHDp8OjbywgdGVudGF0aXZhIGUgY29icmFuw6dhIGV4aXN0aWFtIG5vIG1vZGVsbyAocmVncmFzIDHigJM1XG4gKiBhY2ltYSksIHPDsyBuw6NvIGVzdGF2YW0gbGlnYWRhcyBhbyBjb250YWRvciByZWFsLlxuICpcbiAqIEEgbGluaGEgZ3JhdmFkYSBhcXVpIMOpIGhvbmVzdGEgY29tIGEgcmVncmEgMzogbyBoYW5kbGVyIE7Dg08gY2hhbW91IHByb3ZlZG9yLFxuICogZW50w6NvIG7Do28gaMOhIHRva2VucyBhIGNvYnJhciDigJQgYHVzYWdlVW5rbm93bjogdHJ1ZWAgbWFuZGEgYXMgY29sdW5hcyBkZSB0b2tlblxuICogY29tbyBOVUxMIGUgYGNvbnRhUGFyYVF1b3RhYCBkZXZvbHZlIFwic2VtX21lZGljYW9cIiAoZm9yYSBkYSBzb21hLCBudW5jYSB6ZXJvXG4gKiBmYWxzbykuIEEgbGluaGEgdmFsZSBjb21vIFRFTlRBVElWQS9Bw4fDg08gcGFyYSBhIHF1b3RhIGUgcGFyYSBhIHJlY29uY2lsaWHDp8OjbztcbiAqIGByZXF1ZXN0SWRgIChJQS0wNTEpIGTDoSBhIGlkZW50aWRhZGUgZGEgYcOnw6NvIHF1YW5kbyBvIGNsaWVudGUgYSBlbnZpYS5cbiAqXG4gKiBEZXZlIHNlciBjaGFtYWRhIFVNQSB2ZXogcG9yIHJlc3Bvc3RhIGRhIGHDp8OjbyBhZG1pdGlkYSBwZWxhIGd1YXJkYSDigJQgbmVnYWRhXG4gKiBwZWxhIGd1YXJkYSBuw6NvIGdlcmEgbGluaGEgKHJlZ3JhIDQ6IGJsb3F1ZWFkbyBwb3IgZ3VhcmRhIG7Do28gdGVtIGNoYW1hZGEpLlxuICovXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gcmVnaXN0cmFyQWNhb0NhbGN1bGFkYShhY2FvOiB7XG4gIC8qKiBNZXNtbyBzbHVnIHBhc3NhZG8gYSBgZW5mb3JjZUFpR3VhcmRzYCDigJQgYSBxdW90YSBjb250YSBwb3IgKHVzdcOhcmlvLCBmdW7Dp8OjbykuICovXG4gIGZ1bmN0aW9uTmFtZTogc3RyaW5nO1xuICB1c2VySWQ6IHN0cmluZyB8IG51bGw7XG4gIHJlcTogUmVxdWVzdDtcbiAgLyoqIFJlc3Bvc3RhIHF1ZSBhIGHDp8OjbyBwcm9kdXppdTogbyBzdGF0dXMgSFRUUCB2aXJhIG8gYHN0YXR1c2AgZGEgbGluaGEuICovXG4gIHJlc3Bvc3RhOiBSZXNwb25zZTtcbiAgLyoqIGBEYXRlLm5vdygpYCBjYXB0dXJhZG8gcXVhbmRvIGEgYcOnw6NvIHBhc3NvdSBwZWxhIGd1YXJkYS4gKi9cbiAgaW5pY2lvOiBudW1iZXI7XG4gIG1ldGFkYXRhPzogUmVjb3JkPHN0cmluZywgdW5rbm93bj47XG59KTogUHJvbWlzZTx2b2lkPiB7XG4gIGF3YWl0IGxvZ0FpVXNhZ2VEZXRhY2hlZCh7XG4gICAgZnVuY3Rpb25OYW1lOiBhY2FvLmZ1bmN0aW9uTmFtZSxcbiAgICB1c2VySWQ6IGFjYW8udXNlcklkLFxuICAgIHJlcXVlc3RJZDogZXh0cmFjdEFpUmVxdWVzdElkKGFjYW8ucmVxKSxcbiAgICBkdXJhdGlvbk1zOiBEYXRlLm5vdygpIC0gYWNhby5pbmljaW8sXG4gICAgc3RhdHVzOiBhY2FvLnJlc3Bvc3RhLm9rID8gXCJzdWNjZXNzXCIgOiBcImVycm9yXCIsXG4gICAgdXNhZ2VVbmtub3duOiB0cnVlLFxuICAgIG1ldGFkYXRhOiB7IGFjYW9fY2FsY3VsYWRhOiB0cnVlLCAuLi4oYWNhby5tZXRhZGF0YSA/PyB7fSkgfSxcbiAgfSk7XG59XG5cbi8vIC0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLVxuLy8gSUEtMDU1IOKAlCB0YXJpZmEgdmVyc2lvbmFkYSBwb3Igdmlnw6puY2lhXG4vLyAtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS1cbi8vIE8gcHJvYmxlbWE6IG8gY29uc3VtbyBlc3TDoSBtZWRpZG8gZW0gdG9rZW5zIChJQS0wNTEuLjA1NCkgZSBvIGRpbmhlaXJvIG7Do29cbi8vIGV4aXN0ZS4gVHJhbnNmb3JtYXIgdG9rZW4gZW0gY3VzdG8gY29tIHVtIG7Dum1lcm8gc29sdG8gdGVtIGR1YXMgZmFsaGFzXG4vLyBwcmV2aXPDrXZlaXMg4oCUIChhKSB1bSByZWFqdXN0ZSBkZSBwcmXDp28gcmVlc2NyZXZlIG8gcmVsYXTDs3JpbyBkbyBwYXNzYWRvIGVcbi8vIChiKSBcIm7Do28gc2VpIG8gcHJlw6dvXCIgdmlyYSB6ZXJvIG5vIHJlbGF0w7NyaW8sIHF1ZSDDqSBvIG1vZG8gbWFpcyBzaWxlbmNpb3NvIGRlXG4vLyBtZW50aXIgc29icmUgY3VzdG8uXG4vL1xuLy8gUG9yIGlzc28gYSB0YXJpZmEgdGVtIFZJR8OKTkNJQSBlIGEgYnVzY2Egw6kgcG9yIGRhdGE6XG4vLyAgLSBgdmFsaWRfZnJvbWAgSU5DTFVTSVZPIGUgYHZhbGlkX3RvYCBFWENMVVNJVk8gKE5VTEwgPSB2aWdlbnRlKTogZnJvbnRlaXJhXG4vLyAgICBtZWlvLWFiZXJ0YSBwYXJhIHF1ZSBkdWFzIHZpZ8OqbmNpYXMgbnVuY2EgY3VicmFtIG8gbWVzbW8gaW5zdGFudGU7XG4vLyAgLSBlbnRyZSBhcyBjYW5kaWRhdGFzLCB2ZW5jZSBhIGRlIGB2YWxpZF9mcm9tYCBtYWlzIHJlY2VudGUgKGEgdGFyaWZhIG5vdmFcbi8vICAgIHN1YnN0aXR1aSBhIGFudGlnYSBzZW0gYXBhZ2FyIG8gaGlzdMOzcmljbyk7XG4vLyAgLSBzZW0gdGFyaWZhIGFwbGljw6F2ZWwgbyBjdXN0byDDqSBgbnVsbGAgY29tIG1vdGl2byDigJQgTlVOQ0EgemVybztcbi8vICAtIHVuaWRhZGUgZmF6IHBhcnRlIGRhIGlkZW50aWRhZGU6IHRhcmlmYSBkZSBgc2Vjb25kYCBuw6NvIHBhZ2EgYHRva2VuYC5cbi8vXG4vLyBgc291cmNlYCB2aWFqYSBqdW50byBkYSB0YXJpZmEgZXNjb2xoaWRhIHBhcmEgbyByZWxhdMOzcmlvIHBvZGVyIGRpemVyIHNlIG9cbi8vIG7Dum1lcm8gw6kgRVNUSU1BVElWQSBJTlRFUk5BIG91IENVU1RPIFJFQ09OQ0lMSUFETyBjb20gbyBleHRyYXRvIGRvIHByb3ZlZG9yLlxuXG4vKipcbiAqIEdyYW5kZXphcyBxdWUgc2UgY29icmFtLCB1bWEgYSB1bWEgKG7Do28gc2UgY29udmVydGUgZW50cmUgZWxhcykuXG4gKlxuICogYGlucHV0X3Rva2VuYCBlIGBvdXRwdXRfdG9rZW5gIGV4aXN0ZW0gcG9ycXVlIG8gZm9ybmVjZWRvciBjb2JyYSBwcmXDp29zXG4gKiBESUZFUkVOVEVTIHBvciB0b2tlbiBkZSBlbnRyYWRhIGUgZGUgc2HDrWRhIChhIHNhw61kYSBzYWkgZGUgNHggYSAxNHggbWFpc1xuICogY2FybykuIGB0b2tlbmAgc29icmV2aXZlIGNvbW8gcHJlw6dvIMO6bmljbzogw6kgbyBjYW1pbmhvIGRvcyBtb2RlbG9zIGN1am9cbiAqIGZvcm5lY2Vkb3IgbsOjbyBleHDDtWUgYXMgZHVhcyBwb250YXMgZSBvIGRhcyBsaW5oYXMgYW50aWdhcy5cbiAqL1xuZXhwb3J0IHR5cGUgVW5pZGFkZUNvYnJhdmVsID1cbiAgfCBcInRva2VuXCJcbiAgfCBcImlucHV0X3Rva2VuXCJcbiAgfCBcIm91dHB1dF90b2tlblwiXG4gIHwgXCJjaGFyYWN0ZXJcIlxuICB8IFwic2Vjb25kXCJcbiAgfCBcInJlcXVlc3RcIjtcblxuLyoqIFVtYSBsaW5oYSBkZSB0YXJpZmEsIGNvbW8gdmVtIGRhIHRhYmVsYSBgYWlfbW9kZWxfcHJpY2VzYC4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgVGFyaWZhRGVNb2RlbG8ge1xuICBtb2RlbDogc3RyaW5nO1xuICB1bml0OiBVbmlkYWRlQ29icmF2ZWw7XG4gIGN1cnJlbmN5OiBzdHJpbmc7XG4gIHVuaXRQcmljZTogbnVtYmVyO1xuICAvKiogSW7DrWNpbyBkYSB2aWfDqm5jaWEgKGluY2x1c2l2bykuICovXG4gIHZhbGlkRnJvbTogc3RyaW5nIHwgRGF0ZTtcbiAgLyoqIEZpbSBkYSB2aWfDqm5jaWEgKEVYQ0xVU0lWTyk7IGBudWxsYC9hdXNlbnRlID0gdmlnZW50ZS4gKi9cbiAgdmFsaWRUbz86IHN0cmluZyB8IERhdGUgfCBudWxsO1xuICAvKiogYGludGVybmFsYCA9IHRhcmlmYSBub3NzYTsgYHByb3ZpZGVyX3N0YXRlbWVudGAgPSBjb25mZXJpZGEgbm8gZXh0cmF0by4gKi9cbiAgc291cmNlPzogc3RyaW5nIHwgbnVsbDtcbn1cblxuZnVuY3Rpb24gaW5zdGFudGUodmFsb3I6IHN0cmluZyB8IERhdGUpOiBudW1iZXIge1xuICBjb25zdCBtcyA9IHZhbG9yIGluc3RhbmNlb2YgRGF0ZSA/IHZhbG9yLmdldFRpbWUoKSA6IERhdGUucGFyc2UodmFsb3IpO1xuICByZXR1cm4gTnVtYmVyLmlzRmluaXRlKG1zKSA/IG1zIDogTnVtYmVyLk5hTjtcbn1cblxuLyoqXG4gKiBUYXJpZmEgdmlnZW50ZSBwYXJhIChtb2RlbG8sIHVuaWRhZGUpIG5vIGluc3RhbnRlIGBlbWAuXG4gKlxuICogRGV2b2x2ZSBgbnVsbGAgcXVhbmRvIG7Do28gaMOhIHRhcmlmYSB2aWdlbnRlIOKAlCBhdXPDqm5jaWEgZGVjbGFyYWRhLCBwb3JxdWUgdW1cbiAqIHByZcOnbyBpbnZlbnRhZG8gw6kgcGlvciBxdWUgdW0gY3VzdG8gZGVzY29uaGVjaWRvLlxuICovXG5leHBvcnQgZnVuY3Rpb24gdGFyaWZhQXBsaWNhdmVsKFxuICB0YXJpZmFzOiBUYXJpZmFEZU1vZGVsb1tdLFxuICBjb25zdWx0YTogeyBtb2RlbDogc3RyaW5nOyB1bml0OiBVbmlkYWRlQ29icmF2ZWw7IGVtOiBzdHJpbmcgfCBEYXRlIH0sXG4pOiBUYXJpZmFEZU1vZGVsbyB8IG51bGwge1xuICBjb25zdCBlbSA9IGluc3RhbnRlKGNvbnN1bHRhLmVtKTtcbiAgaWYgKCFOdW1iZXIuaXNGaW5pdGUoZW0pKSByZXR1cm4gbnVsbDtcblxuICBsZXQgZXNjb2xoaWRhOiBUYXJpZmFEZU1vZGVsbyB8IG51bGwgPSBudWxsO1xuICBsZXQgaW5pY2lvRXNjb2xoaWRvID0gTnVtYmVyLk5FR0FUSVZFX0lORklOSVRZO1xuXG4gIGZvciAoY29uc3QgdGFyaWZhIG9mIHRhcmlmYXMpIHtcbiAgICBpZiAodGFyaWZhLm1vZGVsICE9PSBjb25zdWx0YS5tb2RlbCB8fCB0YXJpZmEudW5pdCAhPT0gY29uc3VsdGEudW5pdCkgY29udGludWU7XG5cbiAgICBjb25zdCBpbmljaW8gPSBpbnN0YW50ZSh0YXJpZmEudmFsaWRGcm9tKTtcbiAgICBpZiAoIU51bWJlci5pc0Zpbml0ZShpbmljaW8pIHx8IGluaWNpbyA+IGVtKSBjb250aW51ZTtcblxuICAgIGlmICh0YXJpZmEudmFsaWRUbyAhPT0gbnVsbCAmJiB0YXJpZmEudmFsaWRUbyAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICBjb25zdCBmaW0gPSBpbnN0YW50ZSh0YXJpZmEudmFsaWRUbyk7XG4gICAgICBpZiAoIU51bWJlci5pc0Zpbml0ZShmaW0pIHx8IGVtID49IGZpbSkgY29udGludWU7IC8vIGZpbSBFWENMVVNJVk9cbiAgICB9XG5cbiAgICAvLyBEZXNlbXBhdGUgREVDTEFSQURPLCBuw6NvIGRlcGVuZGVudGUgZGEgb3JkZW0gZG8gYXJyYXk6IGNvbSBvIG1lc21vIGluw61jaW9cbiAgICAvLyBkZSB2aWfDqm5jaWEgcG9kZW0gY29leGlzdGlyIGEgdGFyaWZhIGludGVybmEgZSBhIHJlY29uY2lsaWFkYSBjb20gb1xuICAgIC8vIGV4dHJhdG8uIEEgcmVjb25jaWxpYWRhIMOpIG8gbsO6bWVybyBjb25mZXJpZG8sIGVudMOjbyBlbGEgdmVuY2UuXG4gICAgY29uc3QgcmVjb25jaWxpYWRhID0gKHRhcmlmYS5zb3VyY2UgPz8gXCJpbnRlcm5hbFwiKSA9PT0gXCJwcm92aWRlcl9zdGF0ZW1lbnRcIiA/IDEgOiAwO1xuICAgIGNvbnN0IHJlY29uY2lsaWFkYUVzY29saGlkYSA9XG4gICAgICBlc2NvbGhpZGEgIT09IG51bGwgJiYgKGVzY29saGlkYS5zb3VyY2UgPz8gXCJpbnRlcm5hbFwiKSA9PT0gXCJwcm92aWRlcl9zdGF0ZW1lbnRcIiA/IDEgOiAwO1xuXG4gICAgY29uc3QgdmVuY2UgPSBlc2NvbGhpZGEgPT09IG51bGwgfHxcbiAgICAgIGluaWNpbyA+IGluaWNpb0VzY29saGlkbyB8fFxuICAgICAgKGluaWNpbyA9PT0gaW5pY2lvRXNjb2xoaWRvICYmIHJlY29uY2lsaWFkYSA+IHJlY29uY2lsaWFkYUVzY29saGlkYSk7XG5cbiAgICBpZiAodmVuY2UpIHtcbiAgICAgIGVzY29saGlkYSA9IHRhcmlmYTtcbiAgICAgIGluaWNpb0VzY29saGlkbyA9IGluaWNpbztcbiAgICB9XG4gIH1cbiAgcmV0dXJuIGVzY29saGlkYTtcbn1cblxuLyoqIFJlc3VsdGFkbyBkbyBjdXN0byBkZSB1bWEgcXVhbnRpZGFkZSwgY29tIG8gbW90aXZvIHF1YW5kbyBuw6NvIGTDoSBwYXJhIGNhbGN1bGFyLiAqL1xuZXhwb3J0IGludGVyZmFjZSBDdXN0b0NhbGN1bGFkbyB7XG4gIC8qKiBgbnVsbGAgcXVhbmRvIG7Do28gaMOhIHRhcmlmYSBhcGxpY8OhdmVsIChOVU5DQSB6ZXJvIHBvciBmYWx0YSBkZSBkYWRvKS4gKi9cbiAgY3VzdG86IG51bWJlciB8IG51bGw7XG4gIG1vZWRhOiBzdHJpbmcgfCBudWxsO1xuICB0YXJpZmE6IFRhcmlmYURlTW9kZWxvIHwgbnVsbDtcbiAgZm9udGU6IHN0cmluZyB8IG51bGw7XG4gIG1vdGl2bzogc3RyaW5nO1xufVxuXG4vKipcbiAqIEN1c3RvIGRlIHVtYSBjaGFtYWRhIHF1ZSB0ZW0gdG9rZW5zIGRlIGVudHJhZGEgZSBkZSBzYcOtZGEuXG4gKlxuICogQ29icmEgY2FkYSBwb250YSBwZWxvIHByZcOnbyBkZWxhIGUgY2FpIG5vIHByZcOnbyDDum5pY28gKGB0b2tlbmApIHPDsyBxdWFuZG8gb1xuICogbW9kZWxvIG7Do28gdGVtIGFzIGR1YXMgdGFyaWZhcyDigJQgbmVzc2UgY2FzbyBgZ3JhbnVsYXJpZGFkZWAgZGl6IHF1YWwgY2FtaW5ob1xuICogZm9pIHVzYWRvLCBwYXJhIG8gcmVsYXTDs3JpbyBudW5jYSBhcHJlc2VudGFyIGVzdGltYXRpdmEgY29tbyBtZWRpw6fDo28uXG4gKlxuICogU2VtIG5lbmh1bWEgZGFzIGR1YXM6IGBjdXN0bzogbnVsbGAgY29tIG1vdGl2bywgamFtYWlzIHplcm8uXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBjYWxjdWxhckN1c3RvUG9yUG9udGEoXG4gIHRhcmlmYXM6IFRhcmlmYURlTW9kZWxvW10sXG4gIGNvbnN1bHRhOiB7IG1vZGVsOiBzdHJpbmc7IGVtOiBzdHJpbmcgfCBEYXRlOyB0b2tlbnNJbjogbnVtYmVyOyB0b2tlbnNPdXQ6IG51bWJlciB9LFxuKTogQ3VzdG9DYWxjdWxhZG8gJiB7IGdyYW51bGFyaWRhZGU6IFwiZW50cmFkYV9zYWlkYVwiIHwgXCJwcmVjb191bmljb1wiIHwgbnVsbCB9IHtcbiAgY29uc3QgcG9yUG9udGEgPSAodW5pZGFkZTogXCJpbnB1dF90b2tlblwiIHwgXCJvdXRwdXRfdG9rZW5cIiwgcXVhbnRpZGFkZTogbnVtYmVyKSA9PlxuICAgIGNhbGN1bGFyQ3VzdG8odGFyaWZhcywgeyBtb2RlbDogY29uc3VsdGEubW9kZWwsIHVuaXQ6IHVuaWRhZGUsIGVtOiBjb25zdWx0YS5lbSwgcXVhbnRpZGFkZSB9KTtcblxuICBjb25zdCBlbnRyYWRhID0gcG9yUG9udGEoXCJpbnB1dF90b2tlblwiLCBjb25zdWx0YS50b2tlbnNJbik7XG4gIGNvbnN0IHNhaWRhID0gcG9yUG9udGEoXCJvdXRwdXRfdG9rZW5cIiwgY29uc3VsdGEudG9rZW5zT3V0KTtcblxuICBpZiAoZW50cmFkYS5jdXN0byAhPT0gbnVsbCAmJiBzYWlkYS5jdXN0byAhPT0gbnVsbCkge1xuICAgIGlmIChlbnRyYWRhLm1vZWRhICE9PSBzYWlkYS5tb2VkYSkge1xuICAgICAgLy8gU29tYXIgbW9lZGFzIGRpZmVyZW50ZXMgw6kgYSDDum5pY2EgY29pc2EgcGlvciBxdWUgbsOjbyBzb21hci5cbiAgICAgIHJldHVybiB7IGN1c3RvOiBudWxsLCBtb2VkYTogbnVsbCwgdGFyaWZhOiBudWxsLCBmb250ZTogbnVsbCwgbW90aXZvOiBcIm1vZWRhc19kaXZlcmdlbnRlc1wiLCBncmFudWxhcmlkYWRlOiBudWxsIH07XG4gICAgfVxuICAgIHJldHVybiB7XG4gICAgICBjdXN0bzogTnVtYmVyKChlbnRyYWRhLmN1c3RvICsgc2FpZGEuY3VzdG8pLnRvRml4ZWQoOCkpLFxuICAgICAgbW9lZGE6IGVudHJhZGEubW9lZGEsXG4gICAgICB0YXJpZmE6IGVudHJhZGEudGFyaWZhLFxuICAgICAgZm9udGU6IGVudHJhZGEuZm9udGUsXG4gICAgICBtb3Rpdm86IGNvbnN1bHRhLnRva2Vuc0luICsgY29uc3VsdGEudG9rZW5zT3V0ID09PSAwID8gXCJ6ZXJvX21lZGlkb1wiIDogXCJjYWxjdWxhZG9cIixcbiAgICAgIGdyYW51bGFyaWRhZGU6IFwiZW50cmFkYV9zYWlkYVwiLFxuICAgIH07XG4gIH1cblxuICBjb25zdCB1bmljbyA9IGNhbGN1bGFyQ3VzdG8odGFyaWZhcywge1xuICAgIG1vZGVsOiBjb25zdWx0YS5tb2RlbCxcbiAgICB1bml0OiBcInRva2VuXCIsXG4gICAgZW06IGNvbnN1bHRhLmVtLFxuICAgIHF1YW50aWRhZGU6IGNvbnN1bHRhLnRva2Vuc0luICsgY29uc3VsdGEudG9rZW5zT3V0LFxuICB9KTtcbiAgcmV0dXJuIHsgLi4udW5pY28sIGdyYW51bGFyaWRhZGU6IHVuaWNvLmN1c3RvID09PSBudWxsID8gbnVsbCA6IFwicHJlY29fdW5pY29cIiB9O1xufVxuXG4vKipcbiAqIEN1c3RvIGRlIGBxdWFudGlkYWRlYCB1bmlkYWRlcyBkZSAobW9kZWxvLCB1bmlkYWRlKSBuYSBkYXRhIGBlbWAuXG4gKlxuICogYHF1YW50aWRhZGVgIHplcm8gY29tIHRhcmlmYSBhcGxpY8OhdmVsIMOpIGN1c3RvICoqemVybyBtZWRpZG8qKiDigJQgZGlmZXJlbnRlIGRlXG4gKiBcIm7Do28gc2VpIG8gcHJlw6dvXCIsIHF1ZSBkZXZvbHZlIGBjdXN0bzogbnVsbGAuXG4gKi9cbmV4cG9ydCBmdW5jdGlvbiBjYWxjdWxhckN1c3RvKFxuICB0YXJpZmFzOiBUYXJpZmFEZU1vZGVsb1tdLFxuICBjb25zdWx0YTogeyBtb2RlbDogc3RyaW5nOyB1bml0OiBVbmlkYWRlQ29icmF2ZWw7IGVtOiBzdHJpbmcgfCBEYXRlOyBxdWFudGlkYWRlOiBudW1iZXIgfSxcbik6IEN1c3RvQ2FsY3VsYWRvIHtcbiAgaWYgKCFOdW1iZXIuaXNGaW5pdGUoY29uc3VsdGEucXVhbnRpZGFkZSkgfHwgY29uc3VsdGEucXVhbnRpZGFkZSA8IDApIHtcbiAgICByZXR1cm4geyBjdXN0bzogbnVsbCwgbW9lZGE6IG51bGwsIHRhcmlmYTogbnVsbCwgZm9udGU6IG51bGwsIG1vdGl2bzogXCJxdWFudGlkYWRlX2ludmFsaWRhXCIgfTtcbiAgfVxuXG4gIGNvbnN0IHRhcmlmYSA9IHRhcmlmYUFwbGljYXZlbCh0YXJpZmFzLCBjb25zdWx0YSk7XG4gIGlmICh0YXJpZmEgPT09IG51bGwpIHtcbiAgICByZXR1cm4geyBjdXN0bzogbnVsbCwgbW9lZGE6IG51bGwsIHRhcmlmYTogbnVsbCwgZm9udGU6IG51bGwsIG1vdGl2bzogXCJzZW1fdGFyaWZhX3ZpZ2VudGVcIiB9O1xuICB9XG4gIGlmICghTnVtYmVyLmlzRmluaXRlKHRhcmlmYS51bml0UHJpY2UpIHx8IHRhcmlmYS51bml0UHJpY2UgPCAwKSB7XG4gICAgcmV0dXJuIHsgY3VzdG86IG51bGwsIG1vZWRhOiBudWxsLCB0YXJpZmE6IG51bGwsIGZvbnRlOiBudWxsLCBtb3Rpdm86IFwidGFyaWZhX2ludmFsaWRhXCIgfTtcbiAgfVxuXG4gIC8vIEFycmVkb25kYSBuYSBtZW5vciBmcmHDp8OjbyBwcmF0aWPDoXZlbCBkYSBjb2x1bmEgKDggY2FzYXMpOiBzb21hciBtdWl0b3NcbiAgLy8gY2VudMOpc2ltb3MgZGUgZnJhw6fDo28gZ2VyYSBjZW50YXZvIGZhbnRhc21hIG5vIHJlbGF0w7NyaW8uXG4gIGNvbnN0IGN1c3RvID0gTnVtYmVyKCh0YXJpZmEudW5pdFByaWNlICogY29uc3VsdGEucXVhbnRpZGFkZSkudG9GaXhlZCg4KSk7XG4gIHJldHVybiB7XG4gICAgY3VzdG8sXG4gICAgbW9lZGE6IHRhcmlmYS5jdXJyZW5jeSxcbiAgICB0YXJpZmEsXG4gICAgZm9udGU6IHRhcmlmYS5zb3VyY2UgPz8gXCJpbnRlcm5hbFwiLFxuICAgIG1vdGl2bzogY29uc3VsdGEucXVhbnRpZGFkZSA9PT0gMCA/IFwiemVyb19tZWRpZG9cIiA6IFwiY2FsY3VsYWRvXCIsXG4gIH07XG59XG4iXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IkFBQUE7OztDQUdDLEdBQ0QsU0FBUyxZQUFZLFFBQVEsbUNBQW1DO0FBQ2hFLFNBQVMsVUFBVSxRQUF5Qix1QkFBdUI7QUFDbkUsU0FBUyxtQkFBbUIsUUFBUSx1QkFBdUI7QUEyRDNELHlEQUF5RCxHQUN6RCxPQUFPLFNBQVMsa0JBQWtCLElBQTZCO0VBSzdELE1BQU0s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
// denoCacheMetadata=7206678340431153685,2142234351529513995