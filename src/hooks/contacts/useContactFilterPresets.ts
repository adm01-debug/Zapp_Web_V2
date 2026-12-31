/**
 * CT-018 — filtros salvos da lista de contatos, guardados na conta da pessoa.
 *
 * A fonte é `saved_filters` (entity_type `contact_filters`), com RLS por
 * `user_id`. Antes ficavam no navegador e sumiam ao trocar de computador; o que
 * ainda estiver lá sobe uma vez e só sai do navegador depois de gravado.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useSavedFilters } from '@/hooks/chat/useSavedFilters';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { VALID_TAB_TYPES } from '@/components/contacts/contactTypeOrder';
import type { FilterPreset } from '@/components/contacts/FilterPresets';

export const CONTACT_FILTERS_ENTITY = 'contact_filters';
export const LOCAL_PRESETS_KEY = 'contact-filter-presets';

const FILTER_KEYS = ['type', 'company', 'jobTitle', 'tag', 'dateRange'] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Só os filtros conhecidos; `null` quando malformado ou com tipo de contato extinto. */
export function readPresetFilters(value: unknown): FilterPreset['filters'] | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const source = value as Record<string, unknown>;
  const filters: FilterPreset['filters'] = {};
  for (const key of FILTER_KEYS) {
    const v = source[key];
    if (v === undefined || v === null) continue;
    if (typeof v !== 'string') return null;
    filters[key] = v;
  }
  return filters.type === undefined || VALID_TAB_TYPES.has(filters.type) ? filters : null;
}

/** Filtros que ainda estão no navegador; `dropped` conta os que não dá para aproveitar. */
export function readLocalPresets(): { presets: FilterPreset[]; dropped: number } {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(LOCAL_PRESETS_KEY) || '[]');
    if (!Array.isArray(parsed)) return { presets: [], dropped: 0 };
    const presets = parsed.flatMap((item): FilterPreset[] => {
      const p = (item ?? {}) as Record<string, unknown>;
      const filters = readPresetFilters(p.filters);
      if (typeof p.id !== 'string' || typeof p.name !== 'string' || !filters) return [];
      return [{ id: p.id, name: p.name, isDefault: p.isDefault === true, filters }];
    });
    return { presets, dropped: parsed.length - presets.length };
  } catch {
    return { presets: [], dropped: 0 };
  }
}

async function uploadLocalPresets(presets: FilterPreset[], hasDefault: boolean): Promise<void> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Usuário não autenticado');
  const defaultId = hasDefault ? undefined : presets.find(p => p.isDefault)?.id;
  const { error } = await supabase.from('saved_filters').upsert(
    presets.map(p => ({
      // O id do navegador vira o da linha: repetir o envio não duplica.
      id: UUID.test(p.id) ? p.id : crypto.randomUUID(),
      user_id: user.id,
      entity_type: CONTACT_FILTERS_ENTITY,
      name: p.name,
      filters: p.filters as Json,
      is_default: p.id === defaultId,
      is_shared: false,
    })),
    { onConflict: 'id', ignoreDuplicates: true },
  );
  if (error) throw error;
}

export function useContactFilterPresets() {
  const queryClient = useQueryClient();
  const { filters, isLoading, isError, ...actions } = useSavedFilters(CONTACT_FILTERS_ENTITY);
  const uploadedRef = useRef(false);
  // Enquanto o que está no navegador não sobe, a lista ainda não está completa.
  const [uploading, setUploading] = useState(() => readLocalPresets().presets.length > 0);

  const presets = useMemo(() => filters.flatMap((row): FilterPreset[] => {
    const parsed = readPresetFilters(row.filters);
    return parsed ? [{ id: row.id, name: row.name, isDefault: row.is_default, filters: parsed }] : [];
  }), [filters]);

  const ready = !isLoading && !isError;
  const hasDefault = presets.some(p => p.isDefault);

  useEffect(() => {
    if (!ready || uploadedRef.current) return;
    uploadedRef.current = true;
    const local = readLocalPresets();
    if (local.presets.length + local.dropped === 0) return;
    void (async () => {
      try {
        if (local.presets.length > 0) await uploadLocalPresets(local.presets, hasDefault);
        localStorage.removeItem(LOCAL_PRESETS_KEY);
        if (local.dropped > 0) {
          toast.info(local.dropped === 1
            ? '1 filtro salvo inválido foi removido'
            : `${local.dropped} filtros salvos inválidos foram removidos`);
        }
        await queryClient.invalidateQueries({ queryKey: ['saved-filters', CONTACT_FILTERS_ENTITY] });
      } catch {
        // Continuam no navegador e sobem na próxima abertura da tela.
        toast.error('Não foi possível guardar seus filtros na conta. Eles continuam neste navegador.');
      } finally {
        setUploading(false);
      }
    })();
  }, [ready, hasDefault, queryClient]);

  return { presets, isLoading: isLoading || (uploading && !isError), isError, ...actions };
}
