import { useEffect, useMemo, useReducer } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { SUPABASE_URL } from '@/config/supabase';
import { parseSupabaseStorageObjectUrl } from '@/lib/storage_object_reference';
import { log } from '@/lib/logger';

// Medido em producao em 17/12/2026: o bucket `avatars` nasceu privado em 26/08
// (`storage.buckets.public = false`, nunca alterado), mas quem grava a foto usa
// `getPublicUrl()` — `batch-fetch-avatars/index.ts:123` e
// `_shared/evolution-helpers.ts:422`. Resultado: 3.919 dos 3.922 contatos com foto
// guardam uma URL `/object/public/avatars/...`, que bucket privado nao serve, e
// 4.931 arquivos no storage nao aparecem em tela nenhuma.
//
// A correcao de leitura fica aqui, num ponto so: o `AvatarImage` troca essa URL
// durável por uma assinatura na hora de exibir. Nao normaliza o dado gravado — a
// policy `avatars authenticated read` ja autoriza a assinatura, entao ler resolve
// sem UPDATE em 3.919 linhas de producao.
export const AVATAR_BUCKET = 'avatars';
export const AVATAR_TTL_SEGUNDOS = 3600;

const ORIGENS_DO_STORAGE = [new URL(SUPABASE_URL).origin] as const;
// Margem para a assinatura nao vencer com o `<img>` ja montado.
const MARGEM_DE_RENOVACAO_MS = 60_000;

interface Assinatura {
  url: string;
  expiraEm: number;
}

// Uma assinatura por avatar, nao uma por render: uma lista de 50 contatos mostra
// os mesmos rostos em varias telas (inbox, fila, transferencia) e cada `<Avatar>`
// monta o hook de novo. Sem este cache, rolar a lista vira N chamadas de
// createSignedUrl por tela.
const cache = new Map<string, Assinatura>();
const emVoo = new Map<string, Promise<string>>();

/** Só para teste: zera o cache entre casos. */
export function limparCacheDeAvatar(): void {
  cache.clear();
  emVoo.clear();
}

/**
 * URL que JA e uma assinatura valida: quem assinou antes (ex. `useAdminData`, que ja
 * sabia do bucket privado) entrega a foto pronta. Reassinar seria uma chamada a toa.
 */
function jaAssinada(src: string): boolean {
  try {
    const url = new URL(src);
    return url.pathname.startsWith('/storage/v1/object/sign/') && url.searchParams.has('token');
  } catch {
    return false;
  }
}

/** Referência durável do objeto quando `src` aponta para o bucket de avatar. */
export function referenciaDoAvatar(src: string): { bucket: string; path: string } | null {
  if (jaAssinada(src)) return null;
  return parseSupabaseStorageObjectUrl(src, [AVATAR_BUCKET], ORIGENS_DO_STORAGE);
}

// Leitura pura: o render chama isto, entao nao mexe no cache (quem regrava e `assinar`).
function emCache(chave: string): string | null {
  const guardada = cache.get(chave);
  if (!guardada) return null;
  if (guardada.expiraEm - MARGEM_DE_RENOVACAO_MS <= Date.now()) return null;
  return guardada.url;
}

function assinar(chave: string, path: string): Promise<string> {
  const jaPedida = emVoo.get(chave);
  if (jaPedida) return jaPedida;
  const pedido = (async () => {
    const { data, error } = await supabase.storage
      .from(AVATAR_BUCKET)
      .createSignedUrl(path, AVATAR_TTL_SEGUNDOS);
    if (error || !data?.signedUrl) {
      throw error ?? new Error('avatar sem assinatura');
    }
    cache.set(chave, { url: data.signedUrl, expiraEm: Date.now() + AVATAR_TTL_SEGUNDOS * 1000 });
    return data.signedUrl;
  })().finally(() => {
    emVoo.delete(chave);
  });
  emVoo.set(chave, pedido);
  return pedido;
}

/**
 * Devolve a URL que o `<img>` deve usar.
 * - `src` que não é objeto do bucket de avatar volta igual (gravatar, data:, vazio);
 * - `src` do bucket de avatar vira assinatura; enquanto assina, devolve string vazia
 *   para o Radix mostrar a inicial do nome em vez de uma imagem quebrada.
 */
export function useAvatarObjectUrl(src?: string | null): string {
  const fonte = typeof src === 'string' ? src.trim() : '';
  const referencia = useMemo(() => (fonte ? referenciaDoAvatar(fonte) : null), [fonte]);
  // O cache e a fonte da verdade; este contador so pede um render novo quando ele enche.
  const [, redesenhar] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    if (!referencia || emCache(fonte)) return;
    let vivo = true;
    assinar(fonte, referencia.path)
      .then(() => { if (vivo) redesenhar(); })
      .catch((erro) => {
        log.warn('Falha ao assinar avatar do storage', erro);
        if (vivo) redesenhar();
      });
    return () => { vivo = false; };
  }, [fonte, referencia]);

  if (!referencia) return fonte;
  // Sem assinatura ainda (assinando ou falhou): string vazia, nunca a URL que nao abre.
  return emCache(fonte) ?? '';
}
