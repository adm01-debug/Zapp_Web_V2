/**
 * Ponte para o hospedeiro: contato pelo id.
 * No Zapp é `ContactService.getById` de `src/services/contact.service`.
 * Sem `contatos` registrado, devolve `{ data: null }`.
 */
import { obterAdaptadorTarefas, type ContatoHospedeiro } from '../adapter';

export const ContactService = {
  async getById(id: string): Promise<{ data: ContatoHospedeiro | null; error: unknown }> {
    const contatos = obterAdaptadorTarefas().contatos;
    if (!contatos) return { data: null, error: null };
    return contatos.buscarPorId(id);
  },
};
