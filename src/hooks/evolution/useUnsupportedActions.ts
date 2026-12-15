import { useSyncExternalStore } from 'react';

/**
 * Ações da Edge `evolution-api` que a Evolution GO (provedor padrão) não tem.
 * O front não sabe qual provedor está no ar; a Edge responde `notSupported`
 * (ver `isEvolutionNotSupported`). Depois da primeira resposta dessas, a ação
 * é marcada aqui e a tela esconde a entrada — o mesmo que o "Sincronizar
 * histórico" já faz em `ConnectionsView`, agora compartilhado entre telas.
 *
 * A chave é só a ação: o provedor vale para o deploy inteiro, não por conexão.
 * Fica guardado na sessão da aba (sessionStorage); fechar a aba zera.
 */
const ACOES = ['toggle-ephemeral', 'invite-info', 'send-template', 'set-presence', 'get-settings'] as const;
export type AcaoEvolutionGo = typeof ACOES[number];

const CHAVE = 'zapp:evolution-acoes-nao-suportadas';

let marcadas: ReadonlySet<AcaoEvolutionGo> | null = null;
const ouvintes = new Set<() => void>();

function lerMarcadas(): ReadonlySet<AcaoEvolutionGo> {
  if (marcadas) return marcadas;
  let salvas: AcaoEvolutionGo[] = [];
  try {
    const bruto = typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(CHAVE);
    const lido: unknown = bruto ? JSON.parse(bruto) : [];
    if (Array.isArray(lido)) salvas = lido.filter((x): x is AcaoEvolutionGo => (ACOES as readonly unknown[]).includes(x));
  } catch {
    // sessionStorage bloqueado ou valor corrompido: começa vazio.
  }
  marcadas = new Set(salvas);
  return marcadas;
}

/** Marca a ação como inexistente nesta conexão (resposta `notSupported`). */
export function markUnsupported(acao: AcaoEvolutionGo): void {
  const atual = lerMarcadas();
  if (atual.has(acao)) return;
  marcadas = new Set([...atual, acao]);
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(CHAVE, JSON.stringify([...marcadas]));
  } catch {
    // Sem sessionStorage: vale só até recarregar a página.
  }
  ouvintes.forEach((ouvir) => ouvir());
}

/**
 * E43 — marca em bloco as ações que o provedor NO AR não tem.
 *
 * Antes, a marca nascia só do erro: em aba nova, o primeiro clique em cada
 * botão falhava antes de ele sumir. O provedor é decisão de deploy (o mesmo
 * para todas as conexões) e a Edge o anuncia em `evolution-api/maintenance-status`;
 * quem chama passa a lista aqui ANTES do primeiro render. Idempotente.
 *
 * Recebe `unknown` de propósito: o corpo vem de uma chamada HTTP e uma lista
 * corrompida não pode ligar marca inexistente.
 */
export function markUnsupportedMany(acoes: readonly unknown[]): void {
  const validas = acoes.filter((x): x is AcaoEvolutionGo => (ACOES as readonly unknown[]).includes(x));
  if (validas.length === 0) return;
  const atual = lerMarcadas();
  const faltando = validas.filter((acao) => !atual.has(acao));
  if (faltando.length === 0) return;
  marcadas = new Set([...atual, ...faltando]);
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(CHAVE, JSON.stringify([...marcadas]));
  } catch {
    // Sem sessionStorage: vale só até recarregar a página.
  }
  ouvintes.forEach((ouvir) => ouvir());
}

function assinar(ouvir: () => void): () => void {
  ouvintes.add(ouvir);
  return () => { ouvintes.delete(ouvir); };
}

/** `true` depois que a Edge respondeu `notSupported` para a ação. */
export function useIsUnsupported(acao: AcaoEvolutionGo): boolean {
  return useSyncExternalStore(assinar, () => lerMarcadas().has(acao), () => false);
}

/** Só para testes: esquece as marcas em memória (o sessionStorage é limpo pelo teste). */
export function __resetUnsupportedForTests(): void {
  marcadas = null;
  ouvintes.forEach((ouvir) => ouvir());
}
