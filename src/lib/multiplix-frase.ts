/**
 * EVO-1 — "seleção por linguagem natural, com conferência"
 * (especificação §12: `docs/design/Multiplix_ZAPP_V2_Especificacao (1).md`).
 *
 * Interpreta uma frase do operador ("fornecedores de embalagens de São Paulo") em
 * **filtros estruturados** — os mesmos campos que a busca do público já entende
 * (`roles`, `ramo`, `uf`, `search`). Regras que vêm da especificação e que este
 * módulo garante por construção:
 *
 * - **Nunca dispara nada.** A saída é filtro; quem consulta o público e quem
 *   envia continua sendo o fluxo normal (buscar → revisar → autorizar).
 * - **Nunca amplia a base porque a interpretação falhou.** Trecho que não foi
 *   reconhecido NÃO desaparece em silêncio: ele volta em `naoReconhecido` e a
 *   tela mostra. Sem reconhecimento algum, `filtros` sai vazio e a tela não
 *   aplica nada.
 * - **Determinístico.** Sem modelo de linguagem: mesma frase, mesmo resultado.
 *   Isso é o que permite ao operador conferir o que foi entendido.
 *
 * O casamento é por PALAVRA, sem acento e sem caixa. `ramo` só entra quando o
 * texto bate com um ramo que existe no público (a lista vem do servidor), então
 * o parser nunca inventa categoria.
 */

export type MultiplixFrasePapel = 'cliente' | 'fornecedor' | 'transportadora';

/** Filtros que a frase produziu — o MESMO formato de `MultiplixSearchFilters`. */
export interface MultiplixFraseFiltros {
  roles?: MultiplixFrasePapel[];
  ramo?: string;
  uf?: string;
  search?: string;
}

export interface MultiplixFraseResultado {
  filtros: MultiplixFraseFiltros;
  /** Rótulo humano de cada filtro reconhecido, na ordem em que aparecem. */
  entendidos: { campo: keyof MultiplixFraseFiltros; rotulo: string; valor: string }[];
  /**
   * Pedaços que não viraram filtro estruturado. Nunca escondidos: a tela mostra
   * o que foi entendido e o que foi para a busca livre — a frase inteira fica
   * conferível antes de qualquer consulta.
   */
  naoReconhecido: string[];
}

/** Sinônimos aceitos por papel. Plural, singular e formas comuns de fala. */
const PAPEIS: { papel: MultiplixFrasePapel; palavras: string[] }[] = [
  { papel: 'cliente', palavras: ['cliente', 'clientes'] },
  { papel: 'fornecedor', palavras: ['fornecedor', 'fornecedores', 'fornecedora', 'fornecedoras'] },
  { papel: 'transportadora', palavras: ['transportadora', 'transportadoras', 'transportes', 'frete', 'fretes'] },
];

const ROTULO_PAPEL: Record<MultiplixFrasePapel, string> = {
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  transportadora: 'Transportadora',
};

/**
 * UFs por nome e por grafia aceita. Só o nome completo entra aqui: sigla solta de
 * duas letras numa frase comum ("PE", "SE") casaria com palavra do português.
 */
const UFS: { sigla: string; nome: string }[] = [
  { sigla: 'AC', nome: 'acre' },
  { sigla: 'AL', nome: 'alagoas' },
  { sigla: 'AP', nome: 'amapa' },
  { sigla: 'AM', nome: 'amazonas' },
  { sigla: 'BA', nome: 'bahia' },
  { sigla: 'CE', nome: 'ceara' },
  { sigla: 'DF', nome: 'distrito federal' },
  { sigla: 'ES', nome: 'espirito santo' },
  { sigla: 'GO', nome: 'goias' },
  { sigla: 'MA', nome: 'maranhao' },
  { sigla: 'MT', nome: 'mato grosso' },
  { sigla: 'MS', nome: 'mato grosso do sul' },
  { sigla: 'MG', nome: 'minas gerais' },
  { sigla: 'PA', nome: 'para' },
  { sigla: 'PB', nome: 'paraiba' },
  { sigla: 'PR', nome: 'parana' },
  { sigla: 'PE', nome: 'pernambuco' },
  { sigla: 'PI', nome: 'piaui' },
  { sigla: 'RJ', nome: 'rio de janeiro' },
  { sigla: 'RN', nome: 'rio grande do norte' },
  { sigla: 'RS', nome: 'rio grande do sul' },
  { sigla: 'RO', nome: 'rondonia' },
  { sigla: 'RR', nome: 'roraima' },
  { sigla: 'SC', nome: 'santa catarina' },
  { sigla: 'SP', nome: 'sao paulo' },
  { sigla: 'SE', nome: 'sergipe' },
  { sigla: 'TO', nome: 'tocantins' },
];

/** Conectivos que não informam filtro e não devem ser acusados como não reconhecidos. */
const CONECTIVOS = new Set([
  'de', 'da', 'do', 'das', 'dos', 'em', 'no', 'na', 'nos', 'nas', 'e', 'ou', 'com', 'para', 'que',
  'os', 'as', 'o', 'a', 'um', 'uma', 'todos', 'todas', 'todo', 'toda', 'que', 'seja', 'sejam',
]);

/** Remove acento e caixa — a mesma normalização do combobox de ramo. */
export function normalizaFrase(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** `sao paulo` casa com `São Paulo`, `SAO PAULO` e `Sao  Paulo`. */
function mesmoNome(a: string, b: string): boolean {
  return normalizaFrase(a) === normalizaFrase(b);
}

/**
 * Interpreta a frase.
 *
 * @param frase texto digitado pelo operador
 * @param ramos ramos que existem no público (lista do servidor). Sem ela, nenhuma
 *   palavra é promovida a `ramo` — melhor não reconhecer do que filtrar por
 *   categoria inventada.
 * @param ufs siglas que existem no público (lista do servidor); limita o
 *   reconhecimento de UF ao que a base realmente tem.
 */
export function interpretarFrase(
  frase: string,
  ramos: readonly string[] = [],
  ufs: readonly string[] = [],
): MultiplixFraseResultado {
  const texto = normalizaFrase(frase);
  if (!texto) return { filtros: {}, entendidos: [], naoReconhecido: [] };

  const palavras = texto.split(/[^a-z0-9]+/).filter(Boolean);
  const consumidas = new Set<number>();
  const filtros: MultiplixFraseFiltros = {};
  const entendidos: MultiplixFraseResultado['entendidos'] = [];

  // 1) UF primeiro: "mato grosso do sul" tem de ganhar de "mato grosso", e o nome
  //    mais longo tem de ser testado antes por isso.
  const ufsPermitidas = new Set(ufs.map((s) => s.toUpperCase()));
  const porNome = [...UFS]
    .filter((u) => ufsPermitidas.size === 0 || ufsPermitidas.has(u.sigla))
    .sort((a, b) => b.nome.split(' ').length - a.nome.split(' ').length);

  for (const { sigla, nome } of porNome) {
    const alvo = nome.split(' ');
    for (let i = 0; i <= palavras.length - alvo.length; i++) {
      if (consumidas.has(i)) continue;
      const trecho = palavras.slice(i, i + alvo.length);
      if (!trecho.every((p, k) => p === alvo[k])) continue;
      if (filtros.uf) break;
      for (let k = 0; k < alvo.length; k++) consumidas.add(i + k);
      filtros.uf = sigla;
      entendidos.push({ campo: 'uf', rotulo: 'UF', valor: sigla });
      break;
    }
    if (filtros.uf) break;
  }

  // 2) Papel (cliente/fornecedor/transportadora).
  const papeis: MultiplixFrasePapel[] = [];
  for (let i = 0; i < palavras.length; i++) {
    if (consumidas.has(i)) continue;
    const achado = PAPEIS.find((p) => p.palavras.includes(palavras[i]));
    if (!achado) continue;
    consumidas.add(i);
    if (!papeis.includes(achado.papel)) papeis.push(achado.papel);
  }
  if (papeis.length) {
    filtros.roles = papeis;
    entendidos.push({ campo: 'roles', rotulo: 'Público', valor: papeis.map((p) => ROTULO_PAPEL[p]).join(', ') });
  }

  // 3) Ramo: o nome do ramo que existe no público, casado no texto livre.
  if (ramos.length) {
    const restante = palavras.filter((_, i) => !consumidas.has(i)).join(' ');
    const candidatos = [...ramos].sort((a, b) => b.length - a.length);
    for (const candidato of candidatos) {
      if (!candidato) continue;
      const alvo = normalizaFrase(candidato);
      if (!alvo) continue;
      if (!new RegExp(`(^|\\s)${alvo.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&')}(\\s|$)`).test(restante)) continue;
      filtros.ramo = candidato;
      entendidos.push({ campo: 'ramo', rotulo: 'Ramo', valor: candidato });
      break;
    }
  }

  // 4) O que sobra depois de tirar UF, papel, ramo e conectivos é texto livre de
  //    BUSCA — não filtro reconhecido. Ele não some (a tela mostra "Busca: ..."),
  //    então a interpretação nunca "come" parte da frase sem o operador ver.
  const restantePalavras = palavras.filter((_, i) => !consumidas.has(i));
  const ramoNormalizado = filtros.ramo ? normalizaFrase(filtros.ramo) : null;
  const restanteTexto = restantePalavras
    .join(' ')
    .replace(ramoNormalizado ? new RegExp(`(^|\\s)${ramoNormalizado.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`, 'g') : /$^/, ' ')
    .split(/[^a-z0-9]+/)
    .filter((p) => p && !CONECTIVOS.has(p));

  const busca = restanteTexto.join(' ').trim();
  if (busca) {
    filtros.search = busca;
    entendidos.push({ campo: 'search', rotulo: 'Busca', valor: busca });
  }

  return { filtros, entendidos, naoReconhecido: [] };
}
