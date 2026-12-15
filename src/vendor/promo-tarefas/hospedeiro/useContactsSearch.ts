/**
 * Ponte para o hospedeiro: busca de contatos por nome/telefone.
 * No Zapp é o `useContactsSearch` de `src/hooks/crm/useContactsSearch`.
 * Sem `contatos` registrado, a busca devolve lista vazia.
 */
import { obterAdaptadorTarefas, type BuscaDeContatos } from '../adapter';

const VAZIA: BuscaDeContatos = { contacts: [], loading: false, handleSearchChange: () => {} };
function useBuscaVazia(): BuscaDeContatos {
  return VAZIA;
}

export function useContactsSearch(): BuscaDeContatos {
  // O adaptador é registrado uma vez na entrada do app: o hook escolhido é o
  // mesmo em todo render (regra dos hooks preservada).
  const useBusca = obterAdaptadorTarefas().contatos?.useBusca ?? useBuscaVazia;
  return useBusca();
}
