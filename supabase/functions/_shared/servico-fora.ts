/**
 * Serviço de IA que recusou a chamada sai da ordem de tentativa sozinho, pelo tempo que o MOTIVO pede.
 *
 * - `chave`: a chave é inválida. Fica fora até ser trocada; a chave nova volta sem ninguém mexer.
 * - `credito` (saldo, cota ou orçamento) e `acesso` (região, permissão): a chave é boa. Fica fora por
 *   um prazo que dobra a cada nova recusa, de 1 hora até 1 dia, e volta a ser tentado.
 * - `conteudo`: o serviço barrou AQUELE áudio. O serviço continua na ordem.
 *
 * O motivo vem do corpo da recusa, não só do código: a ElevenLabs responde 401 para falta de crédito.
 *
 * O registro fica em `feature_flags` (`ia.servico.<servico>`, `enabled = false`) com uma impressão da
 * chave: os 12 primeiros caracteres do SHA-256, que não permitem refazê-la. Pôr `enabled = true` força
 * a volta. O administrador recebe um aviso por motivo; serviço que volta a atender encerra o aviso.
 *
 * Leitura que falha não tira ninguém da ordem: o pior caso é a tentativa de sempre.
 */
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";

export type Servico = "deepseek" | "elevenlabs" | "openrouter";
/** Motivos que tiram o serviço da ordem. */
export type MotivoFora = "chave" | "credito" | "acesso";

const NOMES: Record<Servico, string> = { deepseek: "DeepSeek", elevenlabs: "ElevenLabs", openrouter: "OpenRouter" };
const HORA_MS = 3_600_000;

export function classificarRecusa(
  servico: Servico,
  http: number | null | undefined,
  detalhe: string | null | undefined,
): MotivoFora | "conteudo" | null {
  const texto = detalhe ?? "";
  if (http === 402) return "credito";
  if (http !== 401 && http !== 403) return null;
  if (/quota_exceeded|insufficient (credit|balance|quota)|(key|credit|spend\w*|budget|monthly|daily|weekly) limit/i.test(texto)) {
    return "credito";
  }
  if (http === 403 && /moderat|flagged|content.?(polic|filter)|safety|guardrail|prompt.?injection/i.test(texto)) return "conteudo";
  if (/invalid_api_key|missing_api_key/i.test(texto)) return "chave";
  // OpenRouter e DeepSeek só usam 401 para a chave; na ElevenLabs o 401 cobre mais casos.
  if (http === 401 && servico !== "elevenlabs") return "chave";
  return "acesso";
}

export interface ServicosFora {
  /** Por que este serviço não deve ser tentado agora com esta chave; `null` = na ordem. */
  fora(servico: Servico, chave: string): Promise<MotivoFora | null>;
  /** Registra a recusa e avisa o administrador. Nunca lança. */
  recusou(servico: Servico, chave: string, motivo: MotivoFora, httpStatus: number | null): Promise<void>;
  /** O serviço atendeu: encerra a recusa registrada, se houver. Nunca lança. */
  atendeu(servico: Servico): Promise<void>;
}

/** Sem banco (testes que não tratam disto): ninguém sai da ordem. */
export const SEM_REGISTRO: ServicosFora = {
  fora: () => Promise.resolve(null),
  recusou: () => Promise.resolve(),
  atendeu: () => Promise.resolve(),
};

export async function impressaoDaChave(chave: string): Promise<string> {
  const resumo = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(chave));
  return Array.from(new Uint8Array(resumo), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 12);
}

/** 1ª recusa: 1 h; depois 2, 4, 8, 16 e, daí em diante, 24 h. */
export const prazoFora = (tentativas: number): number => Math.min(HORA_MS * 2 ** (tentativas - 1), 24 * HORA_MS);

const chaveDoRegistro = (servico: Servico) => `ia.servico.${servico}`;
const prefixoDoAviso = (servico: Servico) => `ia-servico:v1:${servico}:`;

function textoDoAviso(servico: Servico, motivo: MotivoFora): { title: string; message: string } {
  const nome = NOMES[servico];
  if (motivo === "chave") {
    return {
      title: `${nome}: chave recusada`,
      message: `O serviço ${nome} não aceita a chave configurada e deixou de ser usado. Ele volta sozinho quando a chave for trocada.`,
    };
  }
  if (motivo === "credito") {
    return {
      title: `${nome}: sem crédito`,
      message: `O serviço ${nome} recusou por falta de crédito ou limite atingido. O sistema tenta de novo sozinho, de 1 em 1 hora no começo e até 1 vez por dia.`,
    };
  }
  return {
    title: `${nome}: acesso recusado`,
    message: `O serviço ${nome} recusou o acesso por permissão ou região. O sistema tenta de novo sozinho, de 1 em 1 hora no começo e até 1 vez por dia.`,
  };
}

interface Registro {
  enabled: boolean;
  metadata: { impressao?: string; motivo?: MotivoFora; tentativas?: number; volta_em?: string | null } | null;
}

export function servicosForaNoBanco(
  db: Pick<SupabaseClient, "from">,
  agora: () => number = Date.now,
): ServicosFora {
  const lidos = new Map<Servico, Registro | null>();
  const relatar = (msg: string, servico: Servico, erro: unknown) =>
    console.warn(JSON.stringify({
      level: "warn", source: "edge", msg: `[servico-fora] ${msg}`, servico,
      error: erro instanceof Error ? erro.message : String((erro as { message?: unknown })?.message ?? erro),
    }));

  return {
    async fora(servico, chave) {
      try {
        const { data, error } = await db.from("feature_flags").select("enabled, metadata")
          .eq("key", chaveDoRegistro(servico)).maybeSingle();
        if (error) throw error;
        const linha = data as Registro | null;
        lidos.set(servico, linha);
        const m = linha?.metadata;
        if (linha?.enabled !== false || !m?.motivo || m.impressao !== await impressaoDaChave(chave)) return null;
        if (m.volta_em && Date.parse(m.volta_em) <= agora()) return null;
        return m.motivo;
      } catch (erro) {
        relatar("leitura indisponivel; o servico segue na ordem", servico, erro);
        return null;
      }
    },

    async recusou(servico, chave, motivo, httpStatus) {
      try {
        const impressao = await impressaoDaChave(chave);
        const antes = lidos.get(servico);
        const seguida = antes?.enabled === false && antes.metadata?.impressao === impressao && antes.metadata.motivo === motivo;
        const tentativas = (seguida ? antes?.metadata?.tentativas ?? 0 : 0) + 1;
        const instante = new Date(agora()).toISOString();
        const { error } = await db.from("feature_flags").upsert({
          key: chaveDoRegistro(servico),
          enabled: false,
          description: "Servico de IA fora da ordem de tentativa. Volta sozinho; enabled = true forca a volta.",
          metadata: {
            impressao, motivo, tentativas, http: httpStatus, recusou_em: instante,
            volta_em: motivo === "chave" ? null : new Date(agora() + prazoFora(tentativas)).toISOString(),
          },
          updated_at: instante,
        }, { onConflict: "key" });
        if (error) throw error;
      } catch (erro) {
        relatar("recusa nao registrada; o servico segue na ordem", servico, erro);
      }
      try {
        const { error } = await db.from("warroom_alerts").insert({
          alert_type: "warning", source: "ai-transcribe-audio", ...textoDoAviso(servico, motivo),
          dedupe_key: `${prefixoDoAviso(servico)}${motivo}:${await impressaoDaChave(chave)}`,
        });
        // 23505: este motivo já foi avisado e ainda não se resolveu.
        if (error && (error as { code?: string }).code !== "23505") throw error;
      } catch (erro) {
        relatar("aviso ao administrador nao gravado", servico, erro);
      }
    },

    async atendeu(servico) {
      const antes = lidos.get(servico);
      if (antes?.enabled !== false) return;
      try {
        const { error } = await db.from("feature_flags")
          .update({ enabled: true, updated_at: new Date(agora()).toISOString() }).eq("key", chaveDoRegistro(servico));
        if (error) throw error;
        // Aviso encerrado: fica no histórico, e uma recusa nova volta a avisar.
        const { error: erroDoAviso } = await db.from("warroom_alerts").update({ dedupe_key: null })
          .like("dedupe_key", `${prefixoDoAviso(servico)}%`);
        if (erroDoAviso) throw erroDoAviso;
      } catch (erro) {
        relatar("volta nao registrada; o servico segue na ordem", servico, erro);
      }
    },
  };
}
