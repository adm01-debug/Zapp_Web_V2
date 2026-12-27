// O Zapp ficou fora e voltou: alguém precisa saber, porque o que chegou nesse meio-tempo pode não ter
// entrado. A checagem de saúde roda a cada 5 minutos e deixa registro; um buraco nesse registro é a
// queda, e o aviso sai na primeira checagem depois dela. Em 22/12 foram 55 minutos e ninguém foi avisado.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";

/** Três checagens seguidas sem acontecer. */
export const OUTAGE_GAP_MS = 16 * 60_000;
/** Buraco maior que isto é rotina que ficou desligada, não queda. */
export const OUTAGE_MAX_MS = 48 * 60 * 60_000;

const local = (ms: number) => new Date(ms - 3 * 60 * 60_000).toISOString();

export function outageMessage(startMs: number, endMs: number): string {
  const [day, start] = [local(startMs).slice(5, 10).split("-").reverse().join("/"), local(startMs).slice(11, 16)];
  const minutes = Math.round((endMs - startMs) / 60_000);
  return `O Zapp ficou sem responder em ${day}, por volta das ${start}, por cerca de ${minutes} minutos. ` +
    "Mensagens de clientes desse período podem não ter entrado: confira no celular da empresa.";
}

/**
 * Compara a última checagem gravada com agora. Devolve quantas pessoas foram avisadas; -1 quando houve
 * queda e ninguém pôde ser avisado. Chamar ANTES de gravar a checagem atual.
 */
export async function noticeOutage(supabase: SupabaseClient, now: Date): Promise<number> {
  const { data: last, error } = await supabase.from("connection_health_logs").select("checked_at")
    .order("checked_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(`ultima checagem: ${error.code ?? "erro"}`);
  const lastMs = Date.parse(String((last as { checked_at?: string } | null)?.checked_at ?? ""));
  const gap = now.getTime() - lastMs;
  if (!(gap > OUTAGE_GAP_MS) || gap > OUTAGE_MAX_MS) return 0;

  const { data: staff, error: staffError } = await supabase.from("user_roles").select("user_id").in("role", ["admin", "supervisor"]);
  if (staffError) throw new Error(`administradores: ${staffError.code ?? "erro"}`);
  let warned = 0;
  for (const userId of new Set((staff ?? []).map((row) => (row as { user_id: string }).user_id))) {
    const { error: insertError } = await supabase.from("notifications").insert({
      user_id: userId, title: "O Zapp ficou fora do ar", type: "connection_alert",
      dedupe_key: `zapp-outage:${new Date(lastMs).toISOString()}`, message: outageMessage(lastMs, now.getTime()),
      metadata: { from: new Date(lastMs).toISOString(), to: now.toISOString() },
    });
    // 23505: esta queda já foi avisada a esta pessoa.
    if (!insertError || insertError.code === "23505") warned += 1;
  }
  return warned > 0 ? warned : -1;
}
