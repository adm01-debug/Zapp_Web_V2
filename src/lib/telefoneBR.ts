/**
 * Normalização de telefone brasileiro para a chave usada em `contacts.phone`.
 *
 * O banco guarda o telefone como dígitos puros, com código do país e sem `+`
 * (`search_contacts` só considera `phone ~ '^[0-9]{10,15}$'`): 12 dígitos para
 * fixo (`55` + DDD + 8) e 13 para celular (`55` + DDD + 9). Todo link que
 * chega de outro sistema do ecossistema (`?view=inbox&telefone=...`) traz o
 * número no formato de lá — com `+`, parênteses, espaços, com ou sem o `55`,
 * com ou sem o nono dígito — e precisa cair nessa mesma chave para achar o
 * contato.
 */

/** DDDs em uso no Brasil (Plano Geral de Códigos Nacionais da Anatel). */
const DDDS_VALIDOS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19,
  21, 22, 24, 27, 28,
  31, 32, 33, 34, 35, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48, 49,
  51, 53, 54, 55,
  61, 62, 63, 64, 65, 66, 67, 68, 69,
  71, 73, 74, 75, 77, 79,
  81, 82, 83, 84, 85, 86, 87, 88, 89,
  91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

export type MotivoTelefoneInvalido =
  | 'vazio'
  | 'curto'
  | 'ddd_invalido'
  | 'celular_sem_nove'
  | 'fixo_invalido'
  | 'longo';

export type TelefoneNormalizado =
  | { chave: string; ddd: number; celular: boolean }
  | { chave: null; motivo: MotivoTelefoneInvalido };

/**
 * Devolve a chave `55DDD########` (ou `55DDD#########` em celular) do telefone,
 * ou o motivo pelo qual ele não é um telefone brasileiro discável.
 *
 * Aceita qualquer pontuação e o prefixo `+`; ignora tudo que não é dígito.
 */
export function normalizarTelefoneBR(entrada: string | null | undefined): TelefoneNormalizado {
  const digitos = String(entrada ?? '').replace(/\D/g, '');
  if (!digitos) return { chave: null, motivo: 'vazio' };

  // `55` só é código do país quando o que sobra ainda é um telefone completo:
  // em `5511987654321` (13) tira; em `5511` (DDD 55 + início de número) não há
  // o que tirar e o número cai em 'curto' mais abaixo.
  let nacional = digitos;
  if ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith('55')) {
    nacional = digitos.slice(2);
  }

  if (nacional.length < 10) return { chave: null, motivo: 'curto' };
  if (nacional.length > 11) return { chave: null, motivo: 'longo' };

  const ddd = Number(nacional.slice(0, 2));
  if (!DDDS_VALIDOS.has(ddd)) return { chave: null, motivo: 'ddd_invalido' };

  const assinante = nacional.slice(2);
  if (assinante.length === 9) {
    // Celular: nono dígito é sempre 9.
    if (assinante[0] !== '9') return { chave: null, motivo: 'celular_sem_nove' };
    return { chave: `55${nacional}`, ddd, celular: true };
  }

  // Fixo: primeiro dígito do assinante vai de 2 a 5. Um 8 ou 9 aqui é celular
  // escrito sem o nono dígito — a chave do banco não existe nesse formato.
  if (!'2345'.includes(assinante[0])) return { chave: null, motivo: 'fixo_invalido' };
  return { chave: `55${nacional}`, ddd, celular: false };
}
