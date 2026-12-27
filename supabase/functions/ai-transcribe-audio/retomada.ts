/**
 * Áudios que ficaram `unavailable` (nenhum serviço podia atender) voltam aos poucos quando algum volta.
 *
 * Sem rotina nova: cada transcrição automática que dá certo prova que há serviço e puxa mais alguns
 * áudios parados. A retomada não puxa outra, para não virar corrente.
 *
 * Gasta com serviço pago, então nasce DESLIGADA. Liga em `feature_flags`:
 *   key = 'ia.transcricao.retomada', enabled = true, metadata = { "por_dia": 150, "por_vez": 2 }
 * A contagem do dia (São Paulo) fica no mesmo `metadata`; a gravação condicionada ao `updated_at` lido
 * deixa só uma retomada andar por vez e segura o teto do dia mesmo com áudios chegando juntos.
 */
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";

export const CHAVE_DA_RETOMADA = "ia.transcricao.retomada";
/** Cabeçalho que marca a chamada de retomada. Só vale no caminho de serviço. */
export const CABECALHO_DA_RETOMADA = "x-transcricao-retomada";
const POR_DIA = 150;
const POR_VEZ = 2;

const inteiro = (v: unknown, padrao: number) =>
  typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : padrao;

export interface RetomadaDeps {
  db: Pick<SupabaseClient, "from">;
  /** Chama a própria função para uma mensagem; `true` se respondeu 2xx. */
  transcrever: (audio: { messageId: string; audioUrl: string }) => Promise<boolean>;
  agora?: () => Date;
  sorteio?: () => number;
}

/** Devolve quantos áudios foram retomados. Lança só em erro de banco. */
export async function retomarParados({ db, transcrever, agora = () => new Date(), sorteio = Math.random }: RetomadaDeps): Promise<number> {
  const { data: linha, error } = await db.from("feature_flags").select("enabled, metadata, updated_at")
    .eq("key", CHAVE_DA_RETOMADA).maybeSingle();
  if (error) throw error;
  const flag = linha as { enabled: boolean; metadata: Record<string, unknown> | null; updated_at: string } | null;
  if (flag?.enabled !== true) return 0;

  const m = flag.metadata ?? {};
  const hoje = agora().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const feitas = m.dia === hoje ? inteiro(m.feitas, 0) : 0;
  const cabem = Math.min(inteiro(m.por_vez, POR_VEZ), inteiro(m.por_dia, POR_DIA) - feitas);
  if (cabem <= 0) return 0;

  const parados = () => db.from("messages");
  const { count, error: erroDaConta } = await parados().select("id", { count: "exact", head: true })
    .eq("message_type", "audio").eq("transcription_status", "unavailable").is("transcription", null).not("media_url", "is", null);
  if (erroDaConta) throw erroDaConta;
  if (!count) return 0;

  const { data: vez, error: erroDaVez } = await db.from("feature_flags")
    .update({ metadata: { ...m, dia: hoje, feitas: feitas + Math.min(cabem, count) }, updated_at: agora().toISOString() })
    .eq("key", CHAVE_DA_RETOMADA).eq("updated_at", flag.updated_at).select("key");
  if (erroDaVez) throw erroDaVez;
  if (!Array.isArray(vez) || vez.length === 0) return 0; // outra retomada pegou a vez

  // Ponto sorteado: um áudio que nenhum serviço de agora aceita não prende a fila para os outros.
  const inicio = Math.floor(sorteio() * Math.max(1, count - cabem + 1));
  const { data: lote, error: erroDoLote } = await parados().select("id, media_url")
    .eq("message_type", "audio").eq("transcription_status", "unavailable").is("transcription", null).not("media_url", "is", null)
    .order("created_at", { ascending: false }).range(inicio, inicio + cabem - 1);
  if (erroDoLote) throw erroDoLote;

  let retomados = 0;
  for (const audio of (lote ?? []) as { id: string; media_url: string }[]) {
    // Mesma trava do webhook: só uma chamada paga por mensagem.
    const { data: minha, error: erroDaTrava } = await parados().update({ transcription_status: "processing" })
      .eq("id", audio.id).eq("transcription_status", "unavailable").is("transcription", null).select("id");
    if (erroDaTrava) throw erroDaTrava;
    if (!Array.isArray(minha) || minha.length === 0) continue;
    const ok = await transcrever({ messageId: audio.id, audioUrl: audio.media_url }).catch(() => false);
    if (ok) { retomados += 1; continue; }
    // A função grava o estado real; isto só não deixa a mensagem presa em `processing`.
    await parados().update({ transcription_status: "failed" }).eq("id", audio.id).eq("transcription_status", "processing");
  }
  return retomados;
}
