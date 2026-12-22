/**
 * FID-45 — persistência do cartão do produto na mensagem enviada.
 *
 * O cartão vive em `messages.media_meta.product_card`. A mensagem nasce pela
 * RPC de enfileiramento (que não conhece media_meta), então o cartão é anexado
 * logo depois do envio confirmado: lê o media_meta atual, mescla a chave
 * (preservando `outbound_delivery_payload` e qualquer outro dado existente) e
 * grava via UPDATE autenticado — a policy "Users can update messages from their
 * assigned contacts" já permite ao agente atualizar mensagens do seu contato, e
 * a guarda de colunas imutáveis não cobre media_meta.
 *
 * Nunca lança: o cartão é enriquecimento visual e não pode transformar um envio
 * que deu certo em erro para o usuário. Falha vira log e `false`.
 */
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { getLogger } from '@/lib/logger';
import { buildProductCardMeta, type ProductCardData } from '@/lib/productCard';

const log = getLogger('CatalogProductCard');

function objetoJson(valor: unknown): Record<string, unknown> {
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return {};
  return valor as Record<string, unknown>;
}

/**
 * Anexa `product_card` ao `media_meta` da mensagem `messageId`.
 * Devolve `true` só quando o UPDATE realmente gravou a linha.
 */
export async function attachProductCardToMessage(messageId: string, card: ProductCardData): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('messages')
      .select('media_meta')
      .eq('id', messageId)
      .maybeSingle();
    if (error) throw error;
    if (!data) return false;

    const mesclado = { ...objetoJson(data.media_meta), ...buildProductCardMeta(card) };
    const { data: atualizada, error: erroUpdate } = await supabase
      .from('messages')
      .update({ media_meta: mesclado as Json })
      .eq('id', messageId)
      .select('id');
    if (erroUpdate) throw erroUpdate;
    return Array.isArray(atualizada) && atualizada.length > 0;
  } catch (err) {
    log.warn('Falha ao anexar cartão do produto à mensagem', {
      messageId,
      error: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}
