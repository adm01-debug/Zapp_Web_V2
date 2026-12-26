/**
 * Varredura gerada de payloads inválidos — campos ausentes, tipos incorretos e
 * valores vazios — sobre TODOS os schemas de objeto exportados por
 * `_shared/schemas.ts`, exigindo sempre o MESMO envelope 422.
 *
 * Diferença para `schemas.contract.test.ts`: lá a tabela de casos é escrita à
 * mão por schema (cobre o schema, não necessariamente cada campo obrigatório
 * nem as três categorias). Aqui os casos saem do próprio shape do Zod, então um
 * campo obrigatório novo em qualquer schema entra na varredura sozinho.
 */
import { describe, it, expect } from 'vitest';
import * as S from '../../supabase/functions/_shared/schemas.ts';

type AnyZod = {
  _def?: { typeName?: string; innerType?: AnyZod; schema?: AnyZod; shape?: () => Record<string, AnyZod> };
  safeParse: (v: unknown) => { success: boolean };
  isOptional?: () => boolean;
};

/** Tira optional/nullable/default/refine de cima para chegar no tipo base. */
function destrincha(s: AnyZod): AnyZod {
  let atual = s;
  for (let i = 0; i < 12 && atual?._def; i++) {
    const t = atual._def.typeName;
    if (t === 'ZodOptional' || t === 'ZodNullable' || t === 'ZodDefault') atual = atual._def.innerType as AnyZod;
    else if (t === 'ZodEffects') atual = atual._def.schema as AnyZod;
    else break;
  }
  return atual;
}

/** Schemas exportados que NÃO são objeto (não têm campo para varrer). */
const NAO_SAO_OBJETO = [
  'UUIDSchema',
  'EmailSchema',
  'SafeStringSchema',
  'EvolutionMessagesUpdateStatusSchema',
] as const;

/**
 * Campos obrigatórios de texto que hoje aceitam string vazia. Catraca: a lista
 * só pode encolher — campo novo que aceite vazio reprova aqui.
 */
const ACEITAM_TEXTO_VAZIO = [
  'SentimentAlertSchema.contactName',
  'RateLimitAlertSchema.ip_address',
  'RateLimitAlertSchema.endpoint',
  'DetectNewDeviceSchema.browser',
  'DetectNewDeviceSchema.os',
  'DetectNewDeviceSchema.device_name',
] as const;

interface Alvo {
  nome: string;
  schema: AnyZod;
  obrigatorios: Array<{ campo: string; tipo: string; base: AnyZod }>;
}

const alvos: Alvo[] = [];
const foraDaVarredura: string[] = [];

for (const [nome, valor] of Object.entries(S) as Array<[string, AnyZod]>) {
  if (!nome.endsWith('Schema')) continue;
  const base = typeof valor === 'function' && !valor?._def ? null : destrincha(valor);
  if (base?._def?.typeName !== 'ZodObject') { foraDaVarredura.push(nome); continue; }
  const shape = base._def.shape!();
  const obrigatorios = Object.entries(shape)
    .filter(([, campo]) => !campo.isOptional?.())
    .map(([campo, def]) => {
      const b = destrincha(def);
      return { campo, tipo: b?._def?.typeName ?? 'desconhecido', base: b };
    });
  alvos.push({ nome, schema: valor, obrigatorios });
}

/** Valor de tipo claramente errado para cada tipo base do Zod. */
function tipoErrado(tipo: string): unknown | undefined {
  switch (tipo) {
    case 'ZodString': case 'ZodEnum': case 'ZodLiteral': return 12345;
    case 'ZodNumber': return 'nao-e-numero';
    case 'ZodBoolean': return 'nao-e-booleano';
    case 'ZodArray': return 'nao-e-lista';
    case 'ZodRecord': case 'ZodObject': return 'nao-e-objeto';
    default: return undefined; // union/unknown: sem valor universalmente inválido
  }
}

/** Valor "vazio" por tipo base. */
function valorVazio(tipo: string): unknown | undefined {
  switch (tipo) {
    case 'ZodString': case 'ZodEnum': case 'ZodLiteral': return '';
    case 'ZodArray': return [];
    case 'ZodRecord': case 'ZodObject': return {};
    default: return undefined;
  }
}

/** Todo 422 do projeto tem de sair exatamente neste formato. */
async function exigeEnvelope422(erro: unknown, campoEsperado?: string) {
  const res = S.validationErrorResponse(erro as never);
  expect(res.status).toBe(422);
  expect(res.headers.get('content-type')).toContain('application/json');
  expect(res.headers.get('x-contract-version')).toBe('1');
  const body = JSON.parse(await res.text());
  expect(body.error.code).toBe('VALIDATION_ERROR');
  expect(typeof body.error.message).toBe('string');
  expect(body.error.message.length).toBeGreaterThan(0);
  expect(Array.isArray(body.error.fields)).toBe(true);
  expect(body.error.fields.length).toBeGreaterThan(0);
  for (const f of body.error.fields) {
    expect(typeof f.path).toBe('string');
    expect(typeof f.message).toBe('string');
    expect(typeof f.code).toBe('string');
  }
  if (campoEsperado) {
    const paths = body.error.fields.map((f: { path: string }) => f.path);
    expect(paths.some((p: string) => p === campoEsperado || p.startsWith(`${campoEsperado}.`))).toBe(true);
  }
}

function falhaDe(schema: AnyZod, payload: unknown) {
  const r = schema.safeParse(payload) as { success: boolean; error?: unknown };
  expect(r.success).toBe(false);
  return r.error;
}

describe('varredura de payloads inválidos — envelope 422 único', () => {
  it('todo schema de objeto exportado entrou na varredura', () => {
    expect(foraDaVarredura.sort()).toEqual([...NAO_SAO_OBJETO].sort());
    expect(alvos.length).toBeGreaterThan(0);
  });

  it('nenhum campo obrigatório novo passou a aceitar texto vazio', () => {
    const aceitam = alvos.flatMap((a) =>
      a.obrigatorios
        .filter((c) => c.tipo === 'ZodString' && c.base.safeParse('').success)
        .map((c) => `${a.nome}.${c.campo}`),
    );
    expect(aceitam.sort()).toEqual([...ACEITAM_TEXTO_VAZIO].sort());
  });

  for (const alvo of alvos) {
    const comObrigatorio = alvo.obrigatorios.length > 0;
    describe(alvo.nome, () => {
      it('campos ausentes → 422 (ou objeto vazio aceito, quando o contrato permite)', async () => {
        const r = alvo.schema.safeParse({}) as { success: boolean; error?: unknown };
        if (r.success) {
          // Só pode aceitar {} se nenhum campo for obrigatório.
          expect(comObrigatorio).toBe(false);
          return;
        }
        // Rejeitou: seja por campo obrigatório, seja por refine de schema
        // inteiro (ex.: ElevenLabsWebhookV2Schema), a resposta é a mesma.
        await exigeEnvelope422(r.error);
      });

      it('tipos incorretos → 422', async () => {
        const testaveis = alvo.obrigatorios.filter((c) => tipoErrado(c.tipo) !== undefined);
        if (testaveis.length === 0) { expect(true).toBe(true); return; }
        for (const c of testaveis) {
          const erro = falhaDe(alvo.schema, { [c.campo]: tipoErrado(c.tipo) });
          await exigeEnvelope422(erro, c.campo);
        }
      });

      it('valores vazios → 422 onde o contrato os recusa', async () => {
        const testaveis = alvo.obrigatorios.filter((c) => {
          const vazio = valorVazio(c.tipo);
          return vazio !== undefined && !c.base.safeParse(vazio).success;
        });
        if (testaveis.length === 0) { expect(true).toBe(true); return; }
        for (const c of testaveis) {
          const erro = falhaDe(alvo.schema, { [c.campo]: valorVazio(c.tipo) });
          await exigeEnvelope422(erro, c.campo);
        }
      });
    });
  }
});
