/**
 * IA-139 — texto do PDF no contexto da análise de conversa.
 *
 * O PDF entrava na análise só pelo nome. Aqui o arquivo é lido na hora da análise e o
 * texto acompanha a mensagem. Nada é gravado: não há coluna nova nem cópia do conteúdo
 * para expurgar depois.
 *
 * - Leitura com o cliente do próprio atendente: quem decide o acesso é a RLS de
 *   `messages` e a do Storage.
 * - Só arquivo guardado no nosso bucket. Link do WhatsApp aponta para arquivo cifrado.
 * - Tetos de quantidade, tamanho, páginas e tempo: análise não pode cair por causa de anexo.
 *   Falha em um PDF deixa a mensagem como estava.
 * - PDF que é só imagem (digitalizado) não tem texto e segue como hoje.
 */
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.87.1";
import { getDocumentProxy } from "npm:unpdf@3.1.1";
import { redactDocumentos } from "./redact-pii.ts";
import { CONTEXT_LIMITS } from "./schemas.ts";

const BUCKET = "whatsapp-media";
export const MAX_PDFS = 3;
export const MAX_PAGINAS = 5;
export const MAX_BYTES = 4 * 1024 * 1024;
export const MAX_TEXTO_PDF = 3000;
const PRAZO_MS = 8000;

interface Turno {
  id?: string;
  content?: string;
  created_at?: string;
}

/** Caminho no bucket, ou `null` se não for PDF nosso. */
export function caminhoDoPdf(mediaUrl: unknown, supabaseUrl: string): string | null {
  if (typeof mediaUrl !== "string") return null;
  try {
    const url = new URL(mediaUrl);
    if (url.origin !== new URL(supabaseUrl).origin) return null;
    const [, caminho] = url.pathname.match(/^\/storage\/v1\/object\/(?:public|sign|authenticated)\/whatsapp-media\/(.+\.pdf)$/i) ?? [];
    return caminho ? decodeURIComponent(caminho) : null;
  } catch {
    return null;
  }
}

/** Texto das primeiras páginas, em uma linha, até o teto. */
export async function lerTextoDoPdf(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  try {
    let texto = "";
    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGINAS) && texto.length < MAX_TEXTO_PDF; n++) {
      const { items } = await (await pdf.getPage(n)).getTextContent();
      texto += ` ${items.map((item) => "str" in item ? item.str : "").join(" ")}`;
    }
    texto = texto.replace(/\s+/g, " ").trim();
    return texto.length > MAX_TEXTO_PDF ? `${texto.slice(0, MAX_TEXTO_PDF - 1)}…` : texto;
  } finally {
    await pdf.loadingTask.destroy();
  }
}

/**
 * Acrescenta o texto dos PDFs mais novos do recorte ao `content` dos turnos. Devolve
 * quantos entraram. Nunca lança.
 */
export async function anexarTextoDePdf(
  turnos: Turno[],
  opcoes: {
    client: Pick<SupabaseClient, "from" | "storage">;
    contactId: string;
    supabaseUrl: string;
    ler?: (bytes: Uint8Array) => Promise<string>;
    agora?: () => number;
  },
): Promise<number> {
  const { client, contactId, supabaseUrl, ler = lerTextoDoPdf, agora = Date.now } = opcoes;
  const fim = agora() + PRAZO_MS;
  let lidos = 0;
  try {
    const porId = new Map(turnos.flatMap((t) => t.id ? [[t.id, t] as const] : []));
    const datas = turnos.map((t) => t.created_at).filter((d): d is string => !!d && !Number.isNaN(Date.parse(d)))
      .sort((a, b) => Date.parse(a) - Date.parse(b));
    if (porId.size === 0 || datas.length === 0) return 0;

    const { data, error } = await client
      .from("messages")
      .select("id, media_url")
      .eq("contact_id", contactId)
      .eq("message_type", "document")
      .ilike("media_url", "%.pdf%")
      .gte("created_at", datas[0])
      .lte("created_at", datas[datas.length - 1])
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) throw new Error(error.message);

    let total = turnos.reduce((soma, t) => soma + (t.content?.length ?? 0), 0);
    let tentados = 0;
    for (const linha of (data ?? []) as Array<{ id: string; media_url: string | null }>) {
      const turno = porId.get(linha.id);
      const caminho = caminhoDoPdf(linha.media_url, supabaseUrl);
      if (!turno || !caminho) continue;
      if (tentados >= MAX_PDFS || agora() >= fim) break;
      tentados += 1;
      try {
        const { data: arquivo } = await client.storage.from(BUCKET).download(caminho);
        if (!arquivo || arquivo.size > MAX_BYTES) continue;
        const texto = redactDocumentos(await ler(new Uint8Array(await arquivo.arrayBuffer())));
        if (!texto) continue;
        const antes = turno.content ?? "";
        const depois = `${antes} (texto do PDF: ${texto})`;
        if (depois.length > CONTEXT_LIMITS.maxSingleMessageChars) continue;
        if (total + depois.length - antes.length > CONTEXT_LIMITS.maxTotalChars) continue;
        turno.content = depois;
        total += depois.length - antes.length;
        lidos += 1;
      } catch (erro) {
        // PDF com senha ou corrompido. Sem nome nem conteúdo no log.
        console.warn("[pdf] não lido:", erro instanceof Error ? erro.name : "erro");
      }
    }
  } catch (erro) {
    console.warn("[pdf] busca falhou:", erro instanceof Error ? erro.message : "erro");
  }
  return lidos;
}
