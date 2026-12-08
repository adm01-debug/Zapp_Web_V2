/**
 * F79 — garante o bloco de texto do rascunho (auxiliar do `draft.create` e do `confirm`).
 *
 * Vive fora de `blocks.ts` de proposito: aquele arquivo so tem handlers roteados, e o
 * contrato F54 exige que a guarda de dono venha ANTES da primeira escrita de cada um.
 * Esta funcao e chamada por caminhos que JA resolveram o escopo (dono do dispatch).
 */

import { type ActionContext, DispatchError } from '../index.ts';

/**
 * Garante UM bloco de texto no rascunho, com o texto que o operador escreveu.
 *
 * F79: `multiplix_confirm_dispatch` exige ao menos um bloco
 * (`multiplix_confirm_no_blocks`, provado em 20261001341230_f51) e materializa o
 * envio de `multiplix_blocks` — nao do `message_template`. Como o `draft.create`
 * so gravava `message_template`, todo rascunho nascia sem a mensagem: a previa e
 * a validacao vinham vazias e "Salvar e iniciar agora" falhava SEMPRE no confirm.
 * O bloco e a fonte da verdade; o `message_template` da tabela e o espelho.
 *
 * Idempotente: so cria quando o disparo nao tem bloco nenhum, o que tambem
 * conserta rascunhos antigos criados antes desta correcao — no `draft.create` e,
 * de novo, no `confirm` (rascunho antigo retomado da lista pode nao ter passado
 * por nenhum `blocks.upsert` depois do conserto).
 */
export async function ensureDispatchTextBlock(
  ctx: ActionContext,
  dispatchId: string,
  text: string,
): Promise<void> {
  const { data: existing, error: readError } = await ctx.supabase
    .from('multiplix_blocks')
    .select('id')
    .eq('dispatch_id', dispatchId)
    .limit(1);
  if (readError) {
    throw new DispatchError('MULTIPLIX_BLOCKS_ENSURE', readError.message ?? 'blocks lookup failed', 502);
  }
  if (Array.isArray(existing) && existing.length > 0) return;

  const { error } = await ctx.supabase.from('multiplix_blocks').insert({
    dispatch_id: dispatchId,
    block_type: 'text',
    block_order: 1,
    content: { text },
    content_version: 1,
    personalization_mode: null,
    asset_id: null,
  });
  if (error) {
    throw new DispatchError('MULTIPLIX_BLOCKS_ENSURE', error.message ?? 'block insert failed', 502);
  }
}
