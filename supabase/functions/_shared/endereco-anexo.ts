/**
 * Formato do endereço de anexo de saída. Espelho de `public.pasta_do_anexo`
 * (20261229084000): o banco confere na gravação, a função de envio confere de
 * novo antes de assinar. Mudou um lado, mude o outro.
 */
const DO_SUPABASE = /^https:\/\/(?:[A-Za-z0-9.-]+\.)?supabase\.(?:co|in)\.?(?::[0-9]+)?\//i;
const DO_ARMAZENAMENTO =
  /^https:\/\/[A-Za-z0-9.-]+(?::[0-9]{1,5})?\/storage\/v1\/(?:object|render\/image)\/(?:public|sign|authenticated)\/([a-z0-9_-]+)\/((?:[A-Za-z0-9._-]+\/)*)([!-~]+)$/;
const ESPACO_DE_MIDIA = /\/(?:whatsapp-media|audio-messages)\//i;

export class EnderecoDeAnexoInvalido extends Error {
  constructor() {
    super('invalid_outbound_media_url');
  }
}

/** Espaço e pasta do endereço; `null` quando é de fora do sistema. Fora do formato, lança. */
export function pastaDoAnexo(url: string): { espaco: string; pasta: string } | null {
  if (!/^https:\/\/[A-Za-z0-9.-]+(?::[0-9]{1,5})?\//.test(url) || /[\p{Cc}\s\\]/u.test(url)) {
    throw new EnderecoDeAnexoInvalido();
  }
  if (!DO_SUPABASE.test(url) && !/\/storage\/v1\//i.test(url)) {
    if (ESPACO_DE_MIDIA.test(url)) throw new EnderecoDeAnexoInvalido();
    return null;
  }
  const partes = DO_ARMAZENAMENTO.exec(url);
  if (!partes) throw new EnderecoDeAnexoInvalido();
  const [, espaco, pastas] = partes;
  const arquivo = partes[3].replace(/\?token=[A-Za-z0-9._~-]+$/, '');
  if (
    !/^[^/?#]+$/.test(arquivo) ||
    `${pastas}${arquivo}`.includes('..') ||
    `/${pastas}${arquivo}/`.includes('/./') ||
    ESPACO_DE_MIDIA.test(`/${pastas}`) ||
    /%(?:2e|2f|5c|25|7f|[01][0-9a-f])/i.test(arquivo) ||
    /%(?![0-9A-Fa-f]{2})/.test(arquivo)
  ) {
    throw new EnderecoDeAnexoInvalido();
  }
  return { espaco, pasta: pastas.split('/')[0] };
}

/** Pasta de um contato diferente do da mensagem, para conferir se a pessoa também o atende. */
export function pastaDeOutroContato(url: string, contactId: string | null): string | null {
  const lugar = pastaDoAnexo(url);
  if (!lugar || !contactId || lugar.pasta === contactId) return null;
  if (lugar.espaco !== 'whatsapp-media' && lugar.espaco !== 'audio-messages') return null;
  // Nos demais casos quem decide é a regra de leitura, na assinatura.
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(lugar.pasta) ? lugar.pasta : null;
}
