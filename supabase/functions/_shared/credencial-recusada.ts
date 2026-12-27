/**
 * Serviço com a chave recusada (401/403) sai da ordem de tentativa sozinho, e volta quando a chave
 * for trocada.
 *
 * Causa: a transcrição tentava os dois serviços a cada áudio com chaves que ninguém ia aceitar.
 * A recusa fica em `feature_flags` (`ia.credencial.<servico>`, `enabled = false`) com a impressão
 * da chave recusada: os 12 primeiros caracteres do SHA-256, que não permitem refazê-la. Chave nova
 * tem outra impressão e volta a ser tentada sem ninguém mexer em nada. Para forçar a volta com a
 * mesma chave (conta regularizada), basta pôr `enabled = true`.
 *
 * Leitura que falha não tira ninguém da ordem: o pior caso é a tentativa de sempre.
 */
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";

export interface CredenciaisRecusadas {
  /** `true` = não tentar este serviço com esta chave. */
  foraDaOrdem(servico: string, chave: string): Promise<boolean>;
  /** Registra a recusa. Nunca lança. */
  marcarRecusada(servico: string, chave: string, httpStatus: number): Promise<void>;
}

/** Sem banco (testes que não tratam disto): ninguém sai da ordem. */
export const CREDENCIAIS_SEM_REGISTRO: CredenciaisRecusadas = {
  foraDaOrdem: () => Promise.resolve(false),
  marcarRecusada: () => Promise.resolve(),
};

export const credencialRecusada = (http: number | null | undefined): boolean => http === 401 || http === 403;

export async function impressaoDaChave(chave: string): Promise<string> {
  const resumo = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(chave));
  return Array.from(new Uint8Array(resumo), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 12);
}

const chaveDoRegistro = (servico: string) => `ia.credencial.${servico}`;

export function credenciaisNoBanco(
  cliente: () => Promise<Pick<SupabaseClient, "from">> | Pick<SupabaseClient, "from">,
): CredenciaisRecusadas {
  const avisar = (msg: string, servico: string, erro: unknown) =>
    console.warn(JSON.stringify({
      level: "warn", source: "edge", msg: `[credencial-recusada] ${msg}`, servico,
      error: erro instanceof Error ? erro.message : String((erro as { message?: unknown })?.message ?? erro),
    }));
  return {
    async foraDaOrdem(servico, chave) {
      try {
        const db = await cliente();
        const { data, error } = await db.from("feature_flags").select("enabled, metadata")
          .eq("key", chaveDoRegistro(servico)).maybeSingle();
        if (error) throw error;
        const linha = data as { enabled?: unknown; metadata?: { impressao?: unknown } | null } | null;
        return linha?.enabled === false && linha.metadata?.impressao === await impressaoDaChave(chave);
      } catch (erro) {
        avisar("leitura indisponivel; o servico segue na ordem", servico, erro);
        return false;
      }
    },
    async marcarRecusada(servico, chave, httpStatus) {
      try {
        const db = await cliente();
        const agora = new Date().toISOString();
        const { error } = await db.from("feature_flags").upsert({
          key: chaveDoRegistro(servico),
          enabled: false,
          description: "Chave recusada pelo servico: fora da ordem de tentativa ate ser trocada.",
          metadata: { impressao: await impressaoDaChave(chave), http: httpStatus, recusada_em: agora },
          updated_at: agora,
        }, { onConflict: "key" });
        if (error) throw error;
        avisar(`chave recusada (HTTP ${httpStatus}); servico fora da ordem ate a troca`, servico, "credencial recusada");
      } catch (erro) {
        avisar("recusa nao registrada; o servico segue na ordem", servico, erro);
      }
    },
  };
}
