import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';

/**
 * F60 — capacidades DECLARADAS da conexão (`whatsapp_connections.capabilities`).
 *
 * Regra da coluna (COMMENT da migration 20261002671230 e `connectionCapabilityDenial`
 * no worker `multiplix-send`): chave ausente = NÃO DECLARADO, e só o `false`
 * explícito (ou um `max_chars` numérico) recusa o item. Por isso cada capacidade
 * tem 3 estados e o save faz MERGE sobre o jsonb lido: chave que a tela não edita
 * (ex.: `hourly_limit` legado) é preservada.
 */
export const CAPABILITY_KEYS = [
  { cap: 'ptt', label: 'Áudio / nota de voz' },
  { cap: 'image', label: 'Imagem' },
  { cap: 'video', label: 'Vídeo' },
  { cap: 'document', label: 'Documento' },
] as const;

export type CapabilityName = (typeof CAPABILITY_KEYS)[number]['cap'];
export type CapabilityState = 'unset' | 'yes' | 'no';
export type CapabilityStates = Record<CapabilityName, CapabilityState>;

export function readCapabilityState(value: unknown): CapabilityState {
  if (value === true) return 'yes';
  if (value === false) return 'no';
  return 'unset';
}

/** Aplica o formulário sobre o jsonb atual, sem perder chave desconhecida. */
export function mergeCapabilities(
  current: Record<string, unknown>,
  states: CapabilityStates,
  maxChars: number | null,
): Record<string, unknown> {
  const next = { ...current };
  for (const { cap } of CAPABILITY_KEYS) {
    if (states[cap] === 'unset') delete next[cap];
    else next[cap] = states[cap] === 'yes';
  }
  if (maxChars === null) delete next.max_chars;
  else next.max_chars = maxChars;
  return next;
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? { ...(value as Record<string, unknown>) } : {};
}

export type SaveCapabilitiesResult = 'saved' | 'denied' | 'error';

/**
 * Lê o jsonb atual da conexão ao montar (o diálogo só monta quando abre, então
 * cada abertura lê o valor mais novo) e grava o merge. 0 linhas no update = RLS
 * sem permissão (`denied`), nunca "salvo".
 */
export function useConnectionCapabilities(connectionId: string) {
  const [current, setCurrent] = useState<Record<string, unknown> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void supabase
      .from('whatsapp_connections')
      .select('capabilities')
      .eq('id', connectionId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data) setLoadError('Não foi possível ler as capacidades desta conexão.');
        else setCurrent(asObject(data.capabilities));
      });
    return () => { cancelled = true; };
  }, [connectionId]);

  const save = useCallback(async (states: CapabilityStates, maxChars: number | null): Promise<SaveCapabilitiesResult> => {
    if (!current) return 'error';
    const next = mergeCapabilities(current, states, maxChars);
    const { data, error } = await supabase
      .from('whatsapp_connections')
      .update({ capabilities: next as Json })
      .eq('id', connectionId)
      .select('id');
    if (error) return 'error';
    if (!data || data.length === 0) return 'denied';
    setCurrent(next);
    return 'saved';
  }, [current, connectionId]);

  return { current, loading: current === null && loadError === null, loadError, save };
}
