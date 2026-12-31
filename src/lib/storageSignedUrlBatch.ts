import { supabase } from '@/integrations/supabase/client';

/**
 * Assinatura de URLs do storage privado, em lote e com reaproveitamento.
 *
 * Cada foto/mídia na tela pedia a própria assinatura: a caixa de entrada com 50
 * conversas somava centenas de `POST /object/sign` por abertura e ajudou a derrubar o
 * banco em 22/12/2026. Aqui os pedidos feitos na mesma janela curta viram UMA chamada
 * por bucket (`createSignedUrls`) e a URL assinada é reaproveitada enquanto vale.
 *
 * A chave do reaproveitamento é o objeto de assinatura (`bucket` + caminho) somado ao que o
 * locator tem além dele (`?t=`, hash): a foto trocada assina de novo, e a renovação — que chega
 * pelo locator `/object/sign/...` do mesmo arquivo — alcança a URL guardada.
 */
interface PedidoDeAssinatura {
  /** Locator durável gravado no dado (identidade do reaproveitamento). */
  source: string;
  bucket: string;
  path: string;
  ttlSeconds: number;
  /** Ignora o que está guardado: a imagem falhou e precisa de URL nova. */
  renovar?: boolean;
}

interface Espera {
  path: string;
  resolver: (url: string) => void;
  rejeitar: (motivo: unknown) => void;
}

interface Guardada {
  url: Promise<string>;
  valeAte: number;
}

/** Espera para juntar os pedidos do mesmo desenho da tela; imperceptível numa imagem. */
const JANELA_DO_LOTE_MS = 40;
/** Teto de caminhos por chamada (mesma ordem de grandeza dos `.in()` do app). */
const MAXIMO_POR_CHAMADA = 100;
/** Folga antes do vencimento: quem recebe a URL ainda tem tempo de carregar a mídia. */
const FOLGA_ANTES_DE_VENCER = 0.2;
const MAXIMO_GUARDADO = 1_000;
/** Pedido sem resposta só é compartilhado por este tempo; depois, quem chegar pede de novo. */
const ESPERA_COMPARTILHADA_MS = 15_000;

const guardadas = new Map<string, Guardada>();
const filas = new Map<string, { bucket: string; ttlSeconds: number; esperas: Espera[] }>();

async function assinar(bucket: string, ttlSeconds: number, esperas: Espera[]): Promise<void> {
  const porCaminho = new Map<string, Espera[]>();
  for (const espera of esperas) {
    const mesmas = porCaminho.get(espera.path);
    if (mesmas) mesmas.push(espera);
    else porCaminho.set(espera.path, [espera]);
  }
  const caminhos = [...porCaminho.keys()];
  const entregar = (path: string, url: string | null | undefined, erro: unknown) => {
    for (const espera of porCaminho.get(path) ?? []) {
      if (url) espera.resolver(url);
      else espera.rejeitar(erro || new Error('Failed to sign private storage object'));
    }
    porCaminho.delete(path);
  };

  try {
    const storage = supabase.storage.from(bucket);
    if (caminhos.length === 1) {
      const { data, error } = await storage.createSignedUrl(caminhos[0], ttlSeconds);
      entregar(caminhos[0], error ? null : data?.signedUrl, error);
      return;
    }
    const { data, error } = await storage.createSignedUrls(caminhos, ttlSeconds);
    if (error) throw error;
    for (const item of data ?? []) {
      if (item.path) entregar(item.path, item.signedUrl, item.error ? new Error(item.error) : null);
    }
    // Caminho que o servidor não devolveu não pode deixar quem pediu esperando para sempre.
    for (const path of [...porCaminho.keys()]) entregar(path, null, null);
  } catch (erro) {
    for (const path of [...porCaminho.keys()]) entregar(path, null, erro);
  }
}

function enfileirar(bucket: string, path: string, ttlSeconds: number): Promise<string> {
  return new Promise<string>((resolver, rejeitar) => {
    const chave = `${bucket}|${ttlSeconds}`;
    const fila = filas.get(chave);
    if (fila) {
      fila.esperas.push({ path, resolver, rejeitar });
      return;
    }
    filas.set(chave, { bucket, ttlSeconds, esperas: [{ path, resolver, rejeitar }] });
    setTimeout(() => {
      const pronta = filas.get(chave);
      filas.delete(chave);
      if (!pronta) return;
      for (let i = 0; i < pronta.esperas.length; i += MAXIMO_POR_CHAMADA) {
        void assinar(pronta.bucket, pronta.ttlSeconds, pronta.esperas.slice(i, i + MAXIMO_POR_CHAMADA));
      }
    }, JANELA_DO_LOTE_MS);
  });
}

/** O que o locator carrega além do objeto: `?t=`, hash de versão. Vazio no locator canônico. */
function origemDoObjeto(source: string, path: string): string {
  const posicao = source.indexOf(path);
  if (posicao < 0) return source;
  return source.slice(posicao + path.length).replace(/^\/?(public|sign|authenticated)?\/?/i, '');
}

/** URL assinada do objeto; junta com os pedidos vizinhos e reaproveita a que ainda vale. */
export function obterUrlAssinada({ source, bucket, path, ttlSeconds, renovar = false }: PedidoDeAssinatura): Promise<string> {
  // A chave é o objeto de assinatura (`bucket` + caminho) + o que sobra do endereço de origem.
  // Não pode ser o endereço inteiro: a renovação chega por `/object/sign/...` e precisa alcançar
  // a URL guardada do `/object/public/...` do mesmo arquivo. Trocar a foto (`?t=2`, hash novo)
  // muda o sufixo e assina de novo, como antes.
  const chave = `${ttlSeconds}|${bucket}/${path}|${origemDoObjeto(source, path)}`;
  const atual = guardadas.get(chave);
  if (atual && !renovar && atual.valeAte > Date.now()) return atual.url;

  const url = enfileirar(bucket, path, ttlSeconds);
  if (process.env.DBG_LOTE) console.log('DBG lote', chave, 'renovar', renovar, 'tinha', Boolean(atual));
  const nova: Guardada = { url, valeAte: Date.now() + ESPERA_COMPARTILHADA_MS };
  guardadas.delete(chave);
  if (guardadas.size >= MAXIMO_GUARDADO) {
    const maisAntiga = guardadas.keys().next().value;
    if (maisAntiga !== undefined) guardadas.delete(maisAntiga);
  }
  guardadas.set(chave, nova);
  url.then(
    () => { nova.valeAte = Date.now() + ttlSeconds * 1000 * (1 - FOLGA_ANTES_DE_VENCER); },
    // Falha não fica guardada: a próxima montagem tenta de novo.
    () => { if (guardadas.get(chave) === nova) guardadas.delete(chave); },
  );
  return url;
}

/** Saída ou troca de usuário: a assinatura carrega o acesso de quem a pediu. */
export function limparUrlsAssinadas(): void {
  guardadas.clear();
}
