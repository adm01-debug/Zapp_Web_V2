// Histórico de tentativas de pareamento por QR (public.qr_attempts).
//
// Cada geração/desfecho de QR vira uma linha: pending (QR gerado), connected
// (pareado), expired (QR venceu sem leitura) ou error (falha ao gerar). Só o
// service_role escreve (as edges); admin/supervisor leem pela RLS. O purge de
// 30 dias já roda no cron `purge-qr-attempts`.
//
// Mesma regra de `connection-audit.ts`: NUNCA lança — o histórico é
// observabilidade e não pode derrubar o pareamento. `error_message` é sempre uma
// frase fixa por código (sem texto cru do provedor, token, telefone ou PII).
import { Logger } from "./validation.ts";

export type QrAttemptStatus = "pending" | "connected" | "expired" | "error";

/** Subconjunto estrutural do client service-role usado aqui (cobre o client real e os dublês). */
export interface QrAttemptsDb {
  from(table: string): {
    insert(values: unknown): PromiseLike<{ error: unknown }>;
    select(columns: string): {
      eq(column: string, value: unknown): {
        maybeSingle(): PromiseLike<{ data: { id?: unknown } | null; error: unknown }>;
      };
    };
  };
}

/** Limite da coluna (`char_length(error_message) between 1 and 500`). */
export const QR_ERROR_MESSAGE_MAX = 500;

const QR_ERROR_MESSAGES: Record<string, string> = {
  go_unreachable: "O servidor WhatsApp não respondeu ao gerar o QR Code.",
  go_error: "O servidor WhatsApp recusou a conexão.",
  instance_token_invalid: "A credencial da instância foi recusada pelo servidor WhatsApp.",
  instance_token_missing: "A credencial da instância não foi encontrada.",
  instance_not_found: "A instância não foi encontrada no servidor WhatsApp.",
  no_qr: "O servidor WhatsApp não gerou um QR Code novo.",
  provider_error: "O servidor WhatsApp recusou a conexão.",
};

/** Frase fixa em PT-BR para o código de falha; desconhecido cai numa mensagem genérica. */
export function qrErrorMessage(code: string): string {
  return QR_ERROR_MESSAGES[code] ?? "Falha ao gerar o QR Code.";
}

/** Grava uma tentativa para a conexão `connectionId`. Nunca lança. */
export async function recordQrAttempt(
  db: QrAttemptsDb,
  connectionId: string,
  status: QrAttemptStatus,
  errorMessage?: string,
): Promise<void> {
  try {
    const row: Record<string, unknown> = { connection_id: connectionId, status };
    if (status === "error") {
      row.error_message = (errorMessage || qrErrorMessage("")).slice(0, QR_ERROR_MESSAGE_MAX);
    }
    const { error } = await db.from("qr_attempts").insert(row);
    if (error) throw error;
  } catch (err) {
    new Logger("qr-attempts").error("Falha ao gravar tentativa de QR", {
      status,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

/** Resolve a conexão pelo `instance_id` e grava a tentativa. Nunca lança. */
export async function recordQrAttemptForInstance(
  db: QrAttemptsDb,
  instance: string,
  status: QrAttemptStatus,
  errorMessage?: string,
): Promise<void> {
  try {
    const { data, error } = await db.from("whatsapp_connections").select("id").eq("instance_id", instance).maybeSingle();
    if (error || !data || typeof data.id !== "string") return;
    await recordQrAttempt(db, data.id, status, errorMessage);
  } catch (err) {
    new Logger("qr-attempts").error("Falha ao resolver conexão para tentativa de QR", {
      status,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
