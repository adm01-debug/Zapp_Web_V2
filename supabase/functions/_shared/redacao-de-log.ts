// IA-059 — redação de conteúdo sensível para log/telemetria.
//
// Aceite da etapa: "Testes de telemetria não encontram segredos ou conteúdo pessoal
// desnecessário."
//
// POR QUE UM REDATOR ÚNICO, E NÃO UM PADRÃO POR FUNÇÃO
// O projeto já tem redação em seis funções, cada uma do seu jeito. Dois (ou sete)
// padrões conviventes fazem o desvio vencer: basta um ponto esquecer para o segredo
// sair. Aqui a regra é UMA, aplicada na CONSTRUÇÃO do que vai para o log, para que o
// erro de rede, o erro do Postgres e a exceção de validação cheguem já redigidos.
//
// O QUE A REDAÇÃO **NÃO** DEVE FAZER
// Não pode virar "apagamos tudo": um log em que nada é legível não serve para
// diagnosticar e a equipe volta a gravar o valor cru para conseguir depurar. Por isso
// o texto comum sobrevive, e o corte é declarado (`[+N]`) em vez de silencioso.

/** Texto que substitui o valor sensível. Declarado, para o leitor saber que HAVIA algo. */
const MARCA = "[REDACTED]";

/** Teto de caracteres do que vai para o log. Longo demais é vazamento por tamanho. */
const LIMITE_PADRAO = 300;

/**
 * Mínimo de dígitos do miolo de um JWT para valer como JWT.
 * Evita marcar "eyJ" no meio de um texto comum.
 */
const MIN_JWT = 8;

const PADROES: Array<[RegExp, string]> = [
  // Cabeçalho de autorização: o token inteiro sai, o esquema fica (ajuda a depurar).
  [/(Bearer)\s+[A-Za-z0-9._~+/-]+=*/gi, `$1 ${MARCA}`],
  // JWT (o formato do `supabase.auth` e dos tokens de sessão).
  [new RegExp(`\\beyJ[A-Za-z0-9_-]{${MIN_JWT},}\\.[A-Za-z0-9_-]{${MIN_JWT},}\\.[A-Za-z0-9_-]+`, "g"), MARCA],
  // Chaves de provedor de IA.
  [/\bsk-[A-Za-z0-9_-]{8,}\b/g, MARCA],
  // Chaves do Supabase (`sbp_`/`sb_secret_`) e o formato antigo `sb_...`.
  [/\bsb(?:p|_secret)?_[A-Za-z0-9_-]{12,}\b/g, MARCA],
  // Segredo em parâmetro de URL/querystring: preserva o NOME do parâmetro.
  [/([?&](?:token|access_token|refresh_token|api_?key|apikey|key|password|senha|secret)=)[^&\s"']+/gi, `$1${MARCA}`],
  // Objeto ou caminho de arquivo base64 (o classificador de visão manda data URL).
  [/data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]{16,}/gi, `data:;base64,${MARCA}`],
  // E-mail.
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, MARCA],
  // CPF e CNPJ formatados: exige a pontuação, para não mutilar número solto de id/tempo.
  [/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, MARCA],
  [/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, MARCA],
  // Telefone brasileiro FORMATADO (com +55 ou parênteses). Sem formas ambiguas, para
  // não apagar id numérico nem timestamp — o que atrapalharia quem for depurar.
  [/(?:\+?55[\s.-]?)?\(?\d{2}\)[\s.-]?9?\d{4}[\s.-]?\d{4}\b/g, MARCA],
  [/\+\d{1,3}[\s.-]?\d{2,3}[\s.-]?\d{4,5}[\s.-]?\d{4}\b/g, MARCA],
  // Valor da linha no erro do Postgres: `(phone)=(5511987654321)`. O telefone ali vem
  // CRU (sem pontuação), então os padrões formatados acima não o pegam. O nome da coluna
  // fica (é o que depura); só o valor entre parênteses sai.
  [/\(\s*[A-Za-z_][A-Za-z0-9_]*\s*\)=\(([^)]*)\)/g, `=(${MARCA})`],
];

/**
 * Redige um valor para ir a log/telemetria e o limita de tamanho.
 *
 * Aceita `unknown` de propósito: quem chama está numa cláusula `catch` e não sabe o
 * que veio. Devolver `string` sempre (nunca `undefined`) é o que impede o `undefined`
 * de virar `"undefined"` no log.
 */
export function redigirParaLog(valor: unknown, limite: number = LIMITE_PADRAO): string {
  const texto = paraTexto(valor).normalize("NFC");
  let saida = texto;
  for (const [padrao, troca] of PADROES) {
    saida = saida.replace(padrao, troca);
  }
  return cortar(saida, limite);
}

/** Redige um erro (ou qualquer coisa lançada), com o resultado do `redigirParaLog`. */
export function redigirErro(erro: unknown, limite: number = LIMITE_PADRAO): string {
  if (erro instanceof Error) {
    // `name`/`message` são os campos que carregam URL, corpo e valor da linha.
    const nome = erro.name || "Error";
    return redigirParaLog(`${nome}: ${erro.message}`, limite);
  }
  return redigirParaLog(erro, limite);
}

function paraTexto(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "string") return valor;
  if (valor instanceof Error) return `${valor.name || "Error"}: ${valor.message}`;
  if (typeof valor === "object") {
    try {
      return JSON.stringify(valor) ?? String(valor);
    } catch {
      return "[objeto não serializável]";
    }
  }
  return String(valor);
}

/** Corte DECLARADO: o leitor precisa saber que existe mais, e quanto. */
function cortar(texto: string, limite: number): string {
  if (limite <= 0 || texto.length <= limite) return texto;
  const resto = texto.length - limite;
  return `${texto.slice(0, limite)}[+${resto}]`;
}
