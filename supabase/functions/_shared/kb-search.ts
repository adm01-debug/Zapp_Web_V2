/**
 * IA-084 — pré-processamento único da consulta da base de conhecimento.
 *
 * A RPC `search_knowledge_base` passa o texto a `websearch_to_tsquery`, que liga
 * as palavras com AND: "Oi, qual o prazo de entrega para São Paulo?" exigia
 * "oi" no artigo e não achava nada. Aqui a consulta vira só as palavras
 * significativas unidas por " or ". Acentos são mantidos — o stemmer
 * 'portuguese' do índice não os remove.
 *
 * Antes este pré-processamento existia só em `chatbot-l1` (IA-089): as outras
 * duas funções que consultam a base (`ai-suggest-reply`,
 * `automation-suggest-reply`) mandavam a mensagem bruta e reproduziam o mesmo
 * bug. E o split por pontuação fragmentava SKU com separador ("CAM-001" virava
 * "cam" + "001", com o "-" lido como negação pelo websearch_to_tsquery).
 */
export const KB_STOPWORDS = new Set([
  // saudação/cortesia — casariam artigo sem relação com a pergunta
  'ola', 'olá', 'bom', 'boa', 'bons', 'boas', 'dia', 'tarde', 'noite', 'tudo', 'bem', 'beleza',
  'obrigado', 'obrigada', 'favor', 'gentileza', 'tchau', 'att',
  // palavras de função e de pergunta (≥3 letras; as menores já caem pelo tamanho)
  'que', 'qual', 'quais', 'quem', 'como', 'quando', 'onde', 'quanto', 'quanta', 'quantos', 'quantas',
  'porque', 'por', 'para', 'pra', 'pro', 'com', 'sem', 'sobre', 'entre', 'até', 'ate', 'desde',
  'uma', 'uns', 'umas', 'dos', 'das', 'nos', 'nas', 'num', 'numa', 'pelo', 'pela', 'pelos', 'pelas',
  'este', 'esta', 'estes', 'estas', 'esse', 'essa', 'esses', 'essas', 'isso', 'isto', 'aquele', 'aquela', 'aqui', 'ali',
  'meu', 'minha', 'meus', 'minhas', 'seu', 'sua', 'seus', 'suas', 'nosso', 'nossa', 'voce', 'você', 'vocês', 'voces', 'vcs',
  'ele', 'ela', 'eles', 'elas', 'mim', 'comigo', 'lhe',
  'ser', 'sou', 'são', 'sao', 'foi', 'era', 'estar', 'estou', 'está', 'estão', 'tem', 'ter', 'tenho', 'têm',
  'tinha', 'haver', 'fazer', 'faz', 'pode', 'posso', 'podem', 'poderia', 'quero', 'queria', 'gostaria', 'preciso', 'saber',
  'mais', 'menos', 'muito', 'muita', 'pouco', 'também', 'tambem', 'já', 'ainda', 'então', 'entao', 'mas', 'não', 'nao',
  'sim', 'só', 'aí', 'lá', 'agora', 'hoje', 'algum', 'alguma', 'todo', 'toda', 'todos', 'todas',
  // o próprio operador do websearch_to_tsquery
  'or', 'and',
]);

export const KB_MIN_TERM_LENGTH = 3;
export const KB_MAX_TERMS = 12;

/** Token único, preservando separador interno entre alfanuméricos (CAM-001, SKU/12, v2.1). */
const KB_TOKEN = /[\p{L}\p{N}]+(?:[._/-][\p{L}\p{N}]+)*/gu;

/** Monta a consulta da base: termos significativos unidos por " or ". "" = nada a buscar. */
export function buildKbSearchQuery(message: string): string {
  if (!message) return "";
  const terms: string[] = [];
  const seen = new Set<string>();
  for (const raw of message.normalize('NFC').toLowerCase().match(KB_TOKEN) ?? []) {
    // Código com dígito e separador interno (SKU, versão) vai como frase entre
    // aspas: sem isso o "-" seria lido como negação e as metades ("cam", "001")
    // virariam termos independentes unidos por OR.
    const ehCodigo = /\d/.test(raw) && /[._/-]/.test(raw);
    if (!ehCodigo && (raw.length < KB_MIN_TERM_LENGTH || KB_STOPWORDS.has(raw))) continue;
    if (seen.has(raw)) continue;
    seen.add(raw);
    terms.push(ehCodigo ? `"${raw}"` : raw);
    if (terms.length >= KB_MAX_TERMS) break;
  }
  return terms.join(' or ');
}
