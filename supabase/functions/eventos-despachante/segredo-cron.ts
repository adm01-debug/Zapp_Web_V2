// Resolve o segredo que o cron envia em `x-cron-secret` para esta Edge.
//
// O job `eventos-despachante-1min` manda `public.integration_secrets.promo_eventos_cron`.
// Lido só da variável de ambiente `PROMO_EVENTOS_CRON_SECRET`, o handler respondia
// 500 `sem_segredo` a cada minuto sempre que o secret de Edge não estava
// configurado — e o secret de Edge só se define fora do repositório. Com o
// fallback no banco o despachante funciona com o mesmo segredo que o cron já usa;
// a variável de ambiente, quando existir, continua tendo precedência.
export const CHAVE_SEGREDO_CRON = 'promo_eventos_cron';

export type LeitorDeSegredo = () => Promise<{ valor: string | null } | null>;

export async function resolverSegredoCron(
  doAmbiente: string | undefined,
  lerDoBanco: LeitorDeSegredo
): Promise<string | undefined> {
  if (doAmbiente) return doAmbiente;

  try {
    const linha = await lerDoBanco();
    const valor = linha?.valor ?? undefined;
    return valor && valor.length > 0 ? valor : undefined;
  } catch (erro) {
    console.error(
      'eventos-despachante: falha ao ler o segredo no banco',
      erro instanceof Error ? erro.message : String(erro)
    );
    return undefined;
  }
}
