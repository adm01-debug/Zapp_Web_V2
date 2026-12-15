/** Peças comuns das duas edges: resposta JSON e leitura do POST assinado. */
import {
  CABECALHO_ASSINATURA,
  CABECALHO_TIMESTAMP,
  conferirAssinaturaCompativel,
  type ModoAssinatura,
} from './assinatura.ts';

export function json(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Lê o corpo cru, confere a assinatura e devolve o JSON — ou a Response de recusa.
 * Sem segredo configurado a edge recusa tudo (falha fechada).
 */
export async function lerPostAssinado(
  req: Request,
  segredos: string[],
  agoraMs?: number,
  modo?: ModoAssinatura,
): Promise<{ corpo: Record<string, unknown> } | { resposta: Response }> {
  if (req.method !== 'POST') return { resposta: json({ erro: 'metodo_nao_permitido' }, 405) };
  const texto = await req.text();
  const conferida = await conferirAssinaturaCompativel({
    segredos,
    modo,
    assinatura: req.headers.get(CABECALHO_ASSINATURA),
    timestamp: req.headers.get(CABECALHO_TIMESTAMP),
    corpo: texto,
    agoraMs,
  });
  if (!conferida.ok) {
    // sem segredo é erro de configuração do sistema, não do remetente
    const status = conferida.motivo === 'sem_segredo' ? 500 : 401;
    return { resposta: json({ erro: conferida.motivo }, status) };
  }
  try {
    const corpo = JSON.parse(texto);
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) throw new Error('objeto');
    return { corpo };
  } catch {
    return { resposta: json({ erro: 'json_invalido' }, 400) };
  }
}
