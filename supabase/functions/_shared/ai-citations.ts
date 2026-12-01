/**
 * IA-087 — validação de citações da base de conhecimento.
 *
 * O modelo só pode citar artigo que RECEBEU no prompt. A citação chega como o
 * id exato do artigo (o valor após `KB:` no bloco injetado) e só vale se estiver
 * no conjunto injetado nesta chamada; título livre, id inventado ou tipo errado
 * viram `null`. O título devolvido é o do banco, não o texto do modelo.
 *
 * `version` é o `updated_at` do artigo — substituto técnico até existir versão
 * com aprovação de verdade (IA-082). Não é versionamento real.
 *
 * Helper puro (sem Deno/npm/fetch): testável isolado.
 */
export interface InjectedArticle {
  id: string;
  title: string;
  version: string | null;
}

export interface ValidCitation {
  id: string;
  title: string;
  version: string | null;
}

/** Chave do Map de artigos injetados: id sem espaços e em minúsculas. */
export function citationKey(id: string): string {
  return id.trim().toLowerCase();
}

/** Bloco de cabeçalho do artigo no prompt: `[KB:<id> v:<versão|sem-versao>]`. */
export function citationTag(article: InjectedArticle): string {
  return `[KB:${article.id} v:${article.version ?? "sem-versao"}]`;
}

/**
 * O modelo "não citou": ausente, null, string vazia ou a string "null"/"none"
 * (o JSON pede `null`, mas o modelo às vezes devolve o literal). Ausência não é
 * citação inválida — só id/tipo que não bate com o injetado é.
 */
export function isCitationAbsent(raw: unknown): boolean {
  if (raw === null || raw === undefined) return true;
  if (typeof raw !== "string") return false;
  return ["", "null", "none"].includes(citationKey(raw));
}

export function validateCitation(raw: unknown, injected: Map<string, InjectedArticle>): ValidCitation | null {
  if (typeof raw !== "string") return null;
  const key = citationKey(raw);
  if (!key) return null;
  const article = injected.get(key);
  if (!article) return null;
  return { id: article.id, title: article.title, version: article.version };
}
