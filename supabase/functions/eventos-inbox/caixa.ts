/**
 * Caixa de entrada da malha de eventos do ecossistema (kit promo-tarefas 0.19.1).
 *
 * Duas responsabilidades, separadas de proposito:
 *
 *  1. `criarCaixaSupabase` — exatamente a caixa do kit (`_shared/promo-tarefas/eventos.ts`):
 *     grava o envelope em `evento_inbox` pela RPC `eventos_receber`, que devolve
 *     true (novo) / false (repetido). Copiado sem mudanca de comportamento.
 *
 *  2. `comEspelhoDeColaboradores` — o efeito do Zapp. O DP V3 e o dono do colaborador;
 *     o Zapp guarda ESPELHO (`external_collaborators`) e so com o espelho preenchido o
 *     aviso a colaborador tem destino no WhatsApp. Sem este efeito o evento entrava na
 *     caixa e nada acontecia, e o canal ficava preso esperando cadastro manual.
 *
 * Regras do efeito:
 *  - so `colaborador.criado|atualizado|desligado` agem; qualquer outro tipo grava e para;
 *  - a RPC e idempotente (upsert por `dp_colaborador_id`), entao reentrega nao duplica;
 *  - o kit grava a caixa ANTES de devolver 200: se o espelho falhar a resposta e 500 e o
 *    despachante reentrega;
 *  - dado pessoal: entram nome, e-mail e telefone do recorte publico do DP. CPF, salario,
 *    endereco, conta e PIX nao vem no recorte e nunca sao inferidos aqui.
 */
import type {
  CaixaDeEntrada,
  Envelope,
} from "../_shared/promo-tarefas/eventos.ts";

export type ClienteRpc = {
  rpc(
    fn: string,
    args: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: unknown }>;
};

const TIPOS_DE_COLABORADOR = new Set([
  "colaborador.criado",
  "colaborador.atualizado",
  "colaborador.desligado",
]);

/** Caixa do kit, escrita direto no supabase-js do sistema. */
export function criarCaixaSupabase(cliente: ClienteRpc): CaixaDeEntrada {
  return {
    async receber(e) {
      const { data, error } = await cliente.rpc("eventos_receber", {
        p_evento_id: e.evento_id,
        p_tipo: e.tipo,
        p_origem: e.origem,
        p_ocorrido_em: e.ocorrido_em ?? null,
        p_ids: e.ids,
        p_dados: e.dados,
      });
      if (error) throw error;
      return data === true;
    },
  };
}

function texto(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const t = valor.trim();
  return t.length > 0 ? t : null;
}

/**
 * Telefone colhido do evento, no formato de `external_collaborators.phone_e164`
 * (12 a 15 digitos, sem `+`). Sem telefone no recorte o campo fica nulo e o envio
 * pula o destinatario — nunca se adivinha numero a partir do e-mail.
 */
export function telefoneDoEvento(
  dados: Record<string, unknown>,
): string | null {
  const cru = dados.telefone ?? dados.phone ?? dados.whatsapp ??
    dados.celular ?? dados.telefone_celular;
  const s = texto(cru);
  if (!s) return null;
  const digitos = s.replace(/\D/g, "");
  return digitos.length >= 12 && digitos.length <= 15 ? digitos : null;
}

export interface ColaboradorEspelhado {
  dp_colaborador_id: string;
  email: string;
  full_name: string | null;
  phone_e164: string | null;
  active: boolean;
}

/** Traduz o envelope do DP para a linha do espelho. `null` = evento sem dado suficiente. */
export function colaboradorDoEnvelope(
  e: Envelope,
): ColaboradorEspelhado | null {
  if (!TIPOS_DE_COLABORADOR.has(e.tipo)) return null;
  const dados = (e.dados ?? {}) as Record<string, unknown>;
  const dpId = texto(e.ids?.dp_colaborador_id) ?? texto(dados.colaborador_id);
  const email = texto(dados.email_corporativo);
  if (!dpId || !email) return null;
  return {
    dp_colaborador_id: dpId,
    email,
    full_name: texto(dados.nome_social) ?? texto(dados.nome),
    phone_e164: telefoneDoEvento(dados),
    active: e.tipo !== "colaborador.desligado",
  };
}

/**
 * Envolve a caixa do kit com o espelho de colaboradores. O retorno continua significando
 * "evento novo" (`true`) ou repetido (`false`): evento repetido nao reaplica efeito.
 */
export function comEspelhoDeColaboradores(
  caixa: CaixaDeEntrada,
  cliente: ClienteRpc,
): CaixaDeEntrada {
  return {
    async receber(e) {
      const novo = await caixa.receber(e);
      if (!novo) return false;
      const linha = colaboradorDoEnvelope(e);
      if (!linha) return true;
      const { error } = await cliente.rpc("external_sync_colaborador", {
        p_dp_colaborador_id: linha.dp_colaborador_id,
        p_email: linha.email,
        p_full_name: linha.full_name,
        p_phone_e164: linha.phone_e164,
        p_active: linha.active,
      });
      if (error) throw error;
      return true;
    },
  };
}
