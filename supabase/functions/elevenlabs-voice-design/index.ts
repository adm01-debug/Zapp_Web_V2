import { handleCors, errorResponse, jsonResponse, requireEnv, Logger, requireAuth, enforceRateLimit } from "../_shared/validation.ts";
import { ElevenLabsVoiceDesignPreviewSchema, ElevenLabsVoiceDesignCreateSchema, parseBody, validationErrorResponse } from "../_shared/schemas.ts";
import { logAiUsageDetached } from "../_shared/ai-usage.ts";

export async function handleVoiceDesignRequest(req: Request): Promise<Response> {
  const cors = handleCors(req);
  if (cors) return cors;

  const log = new Logger("elevenlabs-voice-design");

  // JWT ja e validado pelo gateway (verify_jwt=true); aqui o usuario vira a
  // chave do rate limit persistente — cota paga (ElevenLabs/Mapbox) por usuario.
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const rl = await enforceRateLimit(`elevenlabs-voice-design:${auth.userId}`, 5, 60_000);
  if (!rl.allowed) return errorResponse("Rate limit exceeded", 429, req);

  try {
    const ELEVENLABS_API_KEY = requireEnv('ELEVENLABS_API_KEY');
    const body = await req.json();
    const action = body.action || 'preview';

    if (action === 'preview') {
      const parsed = parseBody(ElevenLabsVoiceDesignPreviewSchema, body);
      if (!parsed.success) return validationErrorResponse(parsed, req);

      const { description, text } = parsed.data;
      const previewText = text || 'Olá, esta é uma prévia da minha voz. Como posso te ajudar hoje?';

      log.info("Generating voice preview", { descLen: description.length });

      const iniciadoEm = Date.now();
      const response = await fetch('https://api.elevenlabs.io/v1/text-to-voice/create-previews', {
        method: 'POST',
        headers: { 'xi-api-key': ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ voice_description: description, text: previewText }),
      });

      // SL-013 / IA-003 B6 — a criação de prévia de voz é chamada PAGA ao
      // provedor e tem de deixar linha no ledger (unidade = REQUISIÇÃO; as
      // colunas de token ficam NULL com `usage_unknown: true`, IA-053).
      await logAiUsageDetached({
        functionName: "elevenlabs-voice-design",
        userId: auth.userId,
        model: null,
        durationMs: Date.now() - iniciadoEm,
        status: response.ok ? "success" : "error",
        errorMessage: response.ok ? null : `ElevenLabs HTTP ${response.status}`,
        usageUnknown: true,
        metadata: {
          provider: "elevenlabs",
          endpoint: "/v1/text-to-voice/create-previews",
          billing_unit: "request",
          billing_quantity: 1,
          preview_characters: previewText.length,
          http_status: response.status,
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        log.error("Preview error", { status: response.status, detail: errorText.substring(0, 300) });
        throw new Error(`Voice preview error: ${response.status}`);
      }

      const data = await response.json();
      log.done(200);
      return jsonResponse(data, 200, req);
    }

    if (action === 'create') {
      const parsed = parseBody(ElevenLabsVoiceDesignCreateSchema, body);
      if (!parsed.success) return validationErrorResponse(parsed, req);

      const { voice_name, voice_description, generated_voice_id, labels } = parsed.data;

      log.info("Creating voice", { voice_name });

      const iniciadoEm = Date.now();
      const response = await fetch('https://api.elevenlabs.io/v1/text-to-voice/create-voice-from-preview', {
        method: 'POST',
        headers: { 'xi-api-key': ELEVENLABS_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ voice_name, voice_description: voice_description || '', generated_voice_id, labels: labels || {} }),
      });

      // SL-013 / IA-003 B6 — criação de voz é chamada PAGA (persiste recurso na
      // conta do provedor) e precisa aparecer no ledger de consumo.
      await logAiUsageDetached({
        functionName: "elevenlabs-voice-design",
        userId: auth.userId,
        model: null,
        durationMs: Date.now() - iniciadoEm,
        status: response.ok ? "success" : "error",
        errorMessage: response.ok ? null : `ElevenLabs HTTP ${response.status}`,
        usageUnknown: true,
        metadata: {
          provider: "elevenlabs",
          endpoint: "/v1/text-to-voice/create-voice-from-preview",
          billing_unit: "request",
          billing_quantity: 1,
          http_status: response.status,
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        log.error("Create error", { status: response.status, detail: errorText.substring(0, 300) });
        throw new Error(`Voice creation error: ${response.status}`);
      }

      const data = await response.json();
      log.done(200, { voiceId: data.voice_id });
      return jsonResponse(data, 200, req);
    }

    // R2-MOD-070: este endpoint só executa 'preview' e 'create'. Antes, qualquer action
    // fora do contrato — inclusive a `action: 'generate'` que a tela do laboratório de voz
    // enviava — caía neste ponto e era atendida com a LISTAGEM de vozes do provedor (200,
    // sem áudio): o usuário recebia "Voz gerada com sucesso!" de uma geração que nunca foi
    // pedida ao provedor. O que não está no contrato é NEGADO, nunca convertido em leitura.
    log.warn("Unsupported action rejected", { actionType: typeof action });
    return errorResponse('Unsupported action. Allowed actions: preview, create', 400, req);
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    log.error("Unhandled error", { error: errorMessage });
    return errorResponse(errorMessage, 500, req);
  }
}

if (import.meta.main) {
  Deno.serve(handleVoiceDesignRequest);
}
