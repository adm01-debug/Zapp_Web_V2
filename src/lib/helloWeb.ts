/**
 * Links para o Hello V3, a central de chamadas do ecossistema.
 *
 * O botao de ligar de uma mensagem interativa apontava para `tel:<numero>`, que
 * entrega a ligacao ao discador do aparelho do atendente: a chamada sai de um
 * celular pessoal, ninguem grava e nada fica registrado. Apontando para o
 * Hello, a ligacao sai pela central, com gravacao e historico.
 *
 * O Hello recebe o telefone na rota
 * `/calls?tel=<numero>&origem=<sistema>&ref=<id>&nome=<nome>`
 * (Hello_V3, src/hooks/useDeepLinkTelefone.ts): ele preenche o softphone e
 * espera o clique em Ligar — nunca disca sozinho. `origem=zapp` esta na
 * whitelist de origens do Hello.
 *
 * A normalizacao aqui e propria de proposito: `src/lib/telefoneBR.ts` chega no
 * `main` pela PR do deep link de telefone (#3835) e este arquivo nao depende
 * dela. Quando as duas estiverem no `main`, vale unificar.
 */

/** Endereco do Hello em producao. `VITE_HELLO_URL` sobrepoe. */
const HELLO_URL_PADRAO = 'https://hello-v3.vercel.app';

export const helloBaseUrl = (): string => {
  const configurado = String(import.meta.env?.VITE_HELLO_URL ?? '').trim();
  let base = configurado || HELLO_URL_PADRAO;
  while (base.endsWith('/')) base = base.slice(0, -1);
  return base;
};

/**
 * Telefone em E.164 sem o `+` (`5511988887777`), ou `null` quando o numero nao
 * e um telefone brasileiro completo — fixo com 10 digitos ou celular com 11,
 * com ou sem o 55 na frente.
 */
export const normalizarTelefoneHello = (raw?: string | null): string | null => {
  const digitos = (raw ?? '').replace(/\D/g, '');
  if (digitos.length < 10) return null;
  const semPais = digitos.startsWith('55') && digitos.length > 11 ? digitos.slice(2) : digitos;
  if (semPais.length < 10 || semPais.length > 11) return null;
  return `55${semPais}`;
};

/**
 * URL que abre no Hello o softphone com o telefone informado, ou `null` quando
 * o numero esta incompleto (quem chama avisa, em vez de abrir link quebrado).
 */
export const buildHelloChamadaUrl = (
  telefone: string | null | undefined,
  opcoes: { ref?: string | null; nome?: string | null } = {},
): string | null => {
  const numero = normalizarTelefoneHello(telefone);
  if (!numero) return null;
  const params = new URLSearchParams({ tel: numero, origem: 'zapp' });
  if (opcoes.ref) params.set('ref', opcoes.ref);
  if (opcoes.nome) params.set('nome', opcoes.nome);
  return `${helloBaseUrl()}/calls?${params.toString()}`;
};
