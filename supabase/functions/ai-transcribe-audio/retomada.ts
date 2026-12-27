/**
 * Áudios de cliente que ficaram sem texto (`unavailable` ou `failed`) voltam aos poucos.
 *
 * Sem rotina nova: cada transcrição automática que dá certo prova que há serviço e puxa mais alguns
 * áudios antigos. O áudio novo tem preferência: a retomada para se houver algum chegando.
 *
 * Gasta com serviço pago, então nasce DESLIGADA. Liga em `feature_flags`:
 *   key = 'ia.transcricao.retomada', enabled = true
 *   metadata (opcional) = { "por_dia": 500, "por_vez": 8, "teto_usd": 4, "usd_por_hora": 0.116, "parar_em": 50 }
 * No mesmo `metadata` ficam o relatório por dia (`dias`, São Paulo), as falhas por áudio e a trava que
 * deixa uma retomada por vez. Chegou no teto de gasto, ou em `parar_em` áudios no total (a prova dos
 * primeiros), desliga sozinha. O administrador recebe esse aviso e um resumo por dia, só com números.
 *
 * Só usa o DeepSeek, o serviço cujo preço o teto conhece.
 */
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";

export const CHAVE_DA_RETOMADA = "ia.transcricao.retomada";
/** Cabeçalho que marca a chamada de retomada. Só vale no caminho de serviço. */
export const CABECALHO_DA_RETOMADA = "x-transcricao-retomada";
const PADRAO = { por_dia: 500, por_vez: 8, teto_usd: 4, usd_por_hora: 0.116 };
/** Chamada que não disse a duração (falhou no meio) entra no gasto como 1 minuto. */
const SEGUNDOS_SE_NAO_SOUBER = 60;
const TRAVA_MS = 5 * 60_000;
/** Teto da rodada: a função roda em segundo plano e tem tempo limitado. */
const RODADA_MS = 60_000;
/** Em andamento há mais tempo que isto = a função foi encerrada no meio. Uma chamada leva até 80 s. */
const PRESO_MS = 10 * 60_000;
const CHEGANDO_MS = 3 * 60_000;
const PARADOS = ["unavailable", "failed"];
/** Áudio que falha tantas vezes na retomada sai da busca, mesmo com o serviço atendendo os outros. */
const TENTATIVAS = 3;

export interface RetomadaDeps {
  db: Pick<SupabaseClient, "from">;
  /** Chama a própria função para uma mensagem. `http: null` = não respondeu. */
  transcrever: (audio: { messageId: string; audioUrl: string }) => Promise<{ http: number | null; segundos: number | null }>;
  agora?: () => number;
  sorteio?: () => number;
}

/** Um dia do relatório. `feitas - com_texto` = quantos continuaram sem texto. */
interface Dia { feitas: number; com_texto: number; segundos: number; usd: number }
const DIA_VAZIO: Dia = { feitas: 0, com_texto: 0, segundos: 0, usd: 0 };

const resumo = (d: Dia) =>
  `${d.feitas} áudios antigos refeitos, ${Math.round(d.segundos / 60)} minutos, US$ ${d.usd.toFixed(2)}; ${d.feitas - d.com_texto} ficaram sem texto.`;

async function avisar(db: Pick<SupabaseClient, "from">, tipo: "info" | "warning", chave: string, title: string, message: string) {
  const { error } = await db.from("warroom_alerts").insert({
    alert_type: tipo, source: "ai-transcribe-audio", title, message, dedupe_key: `ia-transcricao-retomada:${chave}`,
  });
  // 23505: já avisado.
  if (error && (error as { code?: string }).code !== "23505") throw error;
}

/** Devolve quantos áudios ganharam texto. Lança só em erro de banco. */
export async function retomarParados({ db, transcrever, agora = Date.now, sorteio = Math.random }: RetomadaDeps): Promise<number> {
  const flags = () => db.from("feature_flags");
  const mensagens = () => db.from("messages");
  const inicio = agora();
  const iso = (ms: number) => new Date(ms).toISOString();

  const { data: linha, error } = await flags().select("enabled, metadata, updated_at").eq("key", CHAVE_DA_RETOMADA).maybeSingle();
  if (error) throw error;
  const flag = linha as { enabled: boolean; metadata: Record<string, unknown> | null; updated_at: string } | null;
  if (flag?.enabled !== true) return 0;

  let m = flag.metadata ?? {};
  const numero = (campo: string, padrao: number) => {
    const v = m[campo];
    return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : padrao;
  };
  const teto = () => numero("teto_usd", PADRAO.teto_usd);
  const hoje = new Date(inicio).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const dias: Record<string, Dia> = structuredClone((m.dias as Record<string, Dia> | undefined) ?? {});
  const doDia = dias[hoje] ??= { ...DIA_VAZIO };
  const total = () => Object.values(dias).reduce((t, d) => ({
    feitas: t.feitas + d.feitas, com_texto: t.com_texto + d.com_texto, segundos: t.segundos + d.segundos, usd: t.usd + d.usd,
  }), DIA_VAZIO);
  const falhas: Record<string, number> = { ...(m.falhas as Record<string, number> | undefined) };
  const pararEm = () => numero("parar_em", Infinity);
  const cabem = Math.min(
    numero("por_vez", PADRAO.por_vez), numero("por_dia", PADRAO.por_dia) - doDia.feitas, pararEm() - total().feitas,
  );
  if (cabem < 1 || total().usd >= teto()) return 0;
  if (typeof m.ocupada_ate === "string" && Date.parse(m.ocupada_ate) > inicio) return 0;

  // Pega a vez: a gravação só vale se ninguém mexeu na linha desde a leitura.
  const estado = (ocupada: string | null) => ({ ...m, dias, falhas, ocupada_ate: ocupada });
  const { data: vez, error: erroDaVez } = await flags()
    .update({ metadata: estado(iso(inicio + TRAVA_MS)), updated_at: iso(inicio) })
    .eq("key", CHAVE_DA_RETOMADA).eq("enabled", true).eq("updated_at", flag.updated_at).select("key");
  if (erroDaVez) throw erroDaVez;
  if (!Array.isArray(vez) || vez.length === 0) return 0;

  /** Grava relatório e falhas, mesmo se desligaram no meio. `false` = desligada: para. */
  const gravar = async (ocupada: string | null): Promise<boolean> => {
    // Relê a configuração: um limite mudado no meio da rodada não pode ser desfeito por esta gravação.
    const { data: atual, error: erroAoReler } = await flags().select("metadata").eq("key", CHAVE_DA_RETOMADA).maybeSingle();
    if (erroAoReler) throw erroAoReler;
    m = (atual as { metadata?: Record<string, unknown> } | null)?.metadata ?? m;
    const { data, error: erro } = await flags().update({ metadata: estado(ocupada), updated_at: iso(agora()) })
      .eq("key", CHAVE_DA_RETOMADA).select("enabled");
    if (erro) throw erro;
    return (data as { enabled?: boolean }[] | null)?.[0]?.enabled === true;
  };

  let comTexto = 0;
  try {
    const ontem = Object.keys(dias).filter((d) => d < hoje && dias[d].feitas > 0).sort().at(-1);
    if (ontem) await avisar(db, "info", `dia:${ontem}`, `Áudios antigos: resumo de ${ontem.split("-").reverse().join("/")}`, resumo(dias[ontem]));

    const { error: erroDosPresos } = await mensagens().update({ transcription_status: "failed" })
      .eq("message_type", "audio").eq("sender", "contact").eq("transcription_status", "processing")
      .is("transcription", null).lt("updated_at", iso(agora() - PRESO_MS));
    if (erroDosPresos) throw erroDosPresos;

    const { count, error: erroDaConta } = await mensagens().select("id", { count: "exact", head: true })
      .eq("message_type", "audio").eq("sender", "contact").in("transcription_status", PARADOS)
      .is("transcription", null).not("media_url", "is", null);
    if (erroDaConta) throw erroDaConta;
    if (!count) return 0;

    // Ponto sorteado: um áudio que falha sempre não prende a fila para os outros.
    const de = Math.floor(sorteio() * Math.max(1, count - cabem + 1));
    const { data: lote, error: erroDoLote } = await mensagens().select("id, media_url")
      .eq("message_type", "audio").eq("sender", "contact").in("transcription_status", PARADOS)
      .is("transcription", null).not("media_url", "is", null)
      .order("created_at", { ascending: false }).range(de, de + cabem - 1);
    if (erroDoLote) throw erroDoLote;

    for (const audio of (lote ?? []) as { id: string; media_url: string }[]) {
      if (total().usd >= teto() || total().feitas >= pararEm() || agora() - inicio > RODADA_MS) break;
      const { count: chegando, error: erroChegando } = await mensagens().select("id", { count: "exact", head: true })
        .eq("message_type", "audio").eq("sender", "contact").in("transcription_status", ["pending", "processing"])
        .is("transcription", null).gte("created_at", iso(agora() - CHEGANDO_MS));
      if (erroChegando) throw erroChegando;
      if (chegando) break;

      // Mesma trava do webhook: só uma chamada paga por mensagem.
      const { data: minha, error: erroDaTrava } = await mensagens().update({ transcription_status: "processing" })
        .eq("id", audio.id).in("transcription_status", PARADOS).is("transcription", null).select("id");
      if (erroDaTrava) throw erroDaTrava;
      if (!Array.isArray(minha) || minha.length === 0) continue;

      const { http, segundos } = await transcrever({ messageId: audio.id, audioUrl: audio.media_url })
        .catch(() => ({ http: null, segundos: null }));
      const duracao = segundos ?? SEGUNDOS_SE_NAO_SOUBER;
      doDia.feitas += 1;
      doDia.segundos += duracao;
      doDia.usd = Number((doDia.usd + (duracao / 3600) * numero("usd_por_hora", PADRAO.usd_por_hora)).toFixed(6));
      // Recusa do arquivo (400, 413) é definitiva; o resto volta a ser tentado. Só mexe no que ficou preso.
      const doArquivo = http !== null && http >= 400 && http < 500 && http !== 401 && http !== 403 && http !== 429;
      await mensagens().update({ transcription_status: doArquivo ? "rejected" : "failed" })
        .eq("id", audio.id).eq("transcription_status", "processing");
      const { data: depois, error: erroDepois } = await mensagens().select("transcription_status, transcription").eq("id", audio.id).maybeSingle();
      if (erroDepois) throw erroDepois;
      const { transcription_status: ficou, transcription: texto } = (depois ?? {}) as { transcription_status?: string; transcription?: string | null };
      // Áudio sem fala termina `completed` com texto vazio: não volta, mas conta como sem texto.
      if (ficou === "completed" && texto?.trim()) { comTexto += 1; doDia.com_texto += 1; }
      if (ficou === "failed") falhas[audio.id] = (falhas[audio.id] ?? 0) + 1;
      else if (ficou !== "unavailable") delete falhas[audio.id]; // sem serviço não é culpa do áudio
      if (falhas[audio.id] >= TENTATIVAS) {
        await mensagens().update({ transcription_status: "rejected" }).eq("id", audio.id).eq("transcription_status", "failed");
        delete falhas[audio.id];
      }
      const segue = await gravar(iso(agora() + TRAVA_MS));
      // Serviço falhando: insistir agora só gasta.
      if (!segue || (ficou !== "completed" && ficou !== "rejected")) break;
    }
  } finally {
    await gravar(null);
  }

  const fim = total();
  const motivo = fim.usd >= teto() ? `teto de US$ ${teto().toFixed(2)} atingido` : fim.feitas >= pararEm() ? `prova de ${pararEm()} áudios concluída` : null;
  if (motivo) {
    const { error: erroAoParar } = await flags().update({ enabled: false }).eq("key", CHAVE_DA_RETOMADA);
    if (erroAoParar) throw erroAoParar;
    await avisar(db, "warning", `parou:${teto()}:${pararEm()}`, `Áudios antigos: ${motivo}`, `A transcrição dos áudios antigos parou. Até aqui: ${resumo(fim)} Os áudios novos continuam normalmente.`);
  }
  return comTexto;
}
