// IA-019 ? o que pode sair para o provedor depende da FINALIDADE da chamada.
//
// A mascara de documento/cartao/credencial (redact-pii) vale para todas as
// finalidades. Este modulo decide, ANTES disso, quais fontes de dado do contato
// entram no contexto: cada fonte tem regra de quem a consome. Nada que o
// atendimento ja usava foi perdido ? `suggest_reply` continua recebendo notas e
// campos que o atendente ve na tela; o que nao tem leitor declarado (tarefa,
// dado cadastral, dado sensivel) nao sai.

import { redactDocumentos } from "./redact-pii.ts";

/** Finalidades que montam contexto de contato (nomes de `ai-routing`). */
export type ContatoFinalidade =
  | "suggest_reply"
  | "analyze_conversation"
  | "route_conversation"
  | "summarize";

/** Fontes de contexto do contato. */
export type FonteDeContextoContato =
  | "notes"
  | "custom_fields"
  | "birthdate"
  | "email"
  | "phone"
  | "address"
  | "document"
  | "last_messages"
  | "tasks";

/**
 * Allowlist por finalidade (lista fechada de proposito):
 *   suggest_reply        ? responder agora: conversa, notas e campos de atendimento.
 *   analyze_conversation ? entender a conversa: historico + nota/fato do contato.
 *   route_conversation   ? escolher fila/time: so o que indica assunto.
 *   summarize            ? resumo (pode chegar ao cliente): so o historico.
 */
export const CONTATO_ALLOWLIST: Record<ContatoFinalidade, readonly FonteDeContextoContato[]> = {
  suggest_reply: ["notes", "custom_fields", "last_messages"],
  analyze_conversation: ["notes", "custom_fields", "last_messages"],
  route_conversation: ["last_messages"],
  summarize: ["last_messages"],
};

/** Finalidade desconhecida nao ganha contexto de contato (falha fechada). */
export function fontesPermitidas(finalidade: string): readonly FonteDeContextoContato[] {
  return CONTATO_ALLOWLIST[finalidade as ContatoFinalidade] ?? [];
}

export function podeEnviar(finalidade: string, fonte: FonteDeContextoContato): boolean {
  return fontesPermitidas(finalidade).includes(fonte);
}

/**
 * Categoria de nota que e contexto de cliente: `note`/`fact`/`objection`.
 * `promise` e compromisso/tarefa da equipe e fica de fora.
 */
const CATEGORIAS_NOTA_ENVIAVEIS = new Set(["note", "fact", "objection"]);

export const NOTAS_MAX = 5;
export const NOTA_MAX_CHARS = 500;

export interface LinhaNota {
  content?: unknown;
  category?: unknown;
  is_done?: unknown;
}

/**
 * Notas que podem ir ao modelo: categoria da allowlist, sem tarefa concluida e
 * sem `promise`, cortadas em NOTA_MAX_CHARS e mascaradas. Ordem preservada.
 */
export function notasEnviaveis(
  linhas: readonly LinhaNota[] | null | undefined,
  finalidade: string,
): string[] {
  if (!podeEnviar(finalidade, "notes") || !Array.isArray(linhas)) return [];
  const out: string[] = [];
  for (const linha of linhas) {
    if (out.length >= NOTAS_MAX) break;
    if (!linha || typeof linha !== "object") continue;
    const categoria = typeof linha.category === "string" ? linha.category : "note";
    if (!CATEGORIAS_NOTA_ENVIAVEIS.has(categoria)) continue;
    if (linha.is_done === true) continue;
    const texto = typeof linha.content === "string" ? linha.content.trim() : "";
    if (!texto) continue;
    out.push(redactDocumentos(texto.slice(0, NOTA_MAX_CHARS)));
  }
  return out;
}

export interface LinhaCampoPersonalizado {
  field_name?: unknown;
  field_value?: unknown;
}

/**
 * Nome de campo cadastral/sensivel que nenhuma sugestao de resposta usa.
 * Bloqueio pelo NOME (sem depender do formato do valor).
 */
const CAMPO_PROIBIDO_RE =
  /(cpf|cnpj|documento|identidade|cartao|cart.o|credit|endere|logradouro|rua\b|avenida|cep\b|bairro|cidade|estado|nascimento|anivers|birth|sa.de|doen.a|alergia|medicament|salario|renda|banco|agencia|conta\b|pix|pagamento)/i;

/** Campos personalizados permitidos para a finalidade, valor mascarado. */
export function camposEnviaveis(
  linhas: readonly LinhaCampoPersonalizado[] | null | undefined,
  finalidade: string,
): Array<{ field_name: string; field_value: string }> {
  if (!podeEnviar(finalidade, "custom_fields") || !Array.isArray(linhas)) return [];
  const out: Array<{ field_name: string; field_value: string }> = [];
  for (const linha of linhas) {
    if (!linha || typeof linha !== "object") continue;
    const nome = typeof linha.field_name === "string" ? linha.field_name.trim() : "";
    if (!nome || CAMPO_PROIBIDO_RE.test(nome)) continue;
    const valor = linha.field_value === null || linha.field_value === undefined
      ? ""
      : String(linha.field_value).trim();
    if (!valor || valor === "null" || valor === "undefined") continue;
    out.push({ field_name: nome, field_value: redactDocumentos(valor) });
  }
  return out;
}

/** Bloco de notas/campos do prompt. Sem nada permitido = string vazia. */
export function blocoContextoContato(
  finalidade: string,
  notas: readonly LinhaNota[] | null | undefined,
  campos: readonly LinhaCampoPersonalizado[] | null | undefined,
): string {
  let bloco = "";
  const listaNotas = notasEnviaveis(notas, finalidade);
  if (listaNotas.length > 0) {
    bloco += `\n\nNOTAS DO CONTATO:\n${listaNotas.join("\n")}`;
  }
  const listaCampos = camposEnviaveis(campos, finalidade);
  if (listaCampos.length > 0) {
    bloco += `\n\nDADOS DO CONTATO:\n${listaCampos.map((c) => `${c.field_name}: ${c.field_value}`).join("\n")}`;
  }
  return bloco;
}