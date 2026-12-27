/**
 * Negociação de versão de contrato (webhooks / Edge Functions).
 * v1 (default): envelope leniente — retrocompatibilidade total.
 * v2 (header 'x-contract-version: 2'): schema estrito.
 * Depreciação: definir V1_SUNSET (ISO) → respostas v1 passam a emitir
 * headers Deprecation/Sunset sem quebrar consumidores. Ver docs/contracts.md.
 */
import { z, parseBody, validationErrorResponse } from './schemas.ts';

export type ContractVersion = 1 | 2;
export const V1_SUNSET: string | null = null;

export function getContractVersion(req: Request): ContractVersion {
  return req.headers.get('x-contract-version') === '2' ? 2 : 1;
}

export function deprecationHeaders(
  version: ContractVersion,
  sunset: string | null = V1_SUNSET,
): Record<string, string> {
  if (version === 1 && sunset) return { Deprecation: 'true', Sunset: new Date(sunset).toUTCString() };
  return {};
}

export function parseVersioned<T1, T2>(
  req: Request,
  body: unknown,
  schemas: { v1: z.ZodSchema<T1>; v2: z.ZodSchema<T2> },
):
  | { ok: true; version: ContractVersion; data: T1 | T2 }
  | { ok: false; version: ContractVersion; response: Response } {
  const version = getContractVersion(req);
  if (version === 2) {
    const parsed = parseBody(schemas.v2, body);
    if (!parsed.success) {
      return { ok: false, version, response: validationErrorResponse(parsed, req, version) };
    }
    return { ok: true, version, data: parsed.data };
  }

  const parsed = parseBody(schemas.v1, body);
  if (!parsed.success) {
    return { ok: false, version, response: validationErrorResponse(parsed, req, version) };
  }
  return { ok: true, version, data: parsed.data };
}
