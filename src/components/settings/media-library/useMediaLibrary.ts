import { useState, useEffect, useCallback, useRef } from 'react';
import { getLogger } from '@/lib/logger';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { toast } from 'sonner';
import { audioMemeCategoryEmojis } from '@/lib/audioMemeCategories';

const log = getLogger('useMediaLibrary');

// ═══════════════════════════════════════════════════════════
// Types
// ═══════════════════════════════════════════════════════════

export interface MediaItem {
  id: string;
  name: string;
  category: string;
  is_favorite: boolean;
  use_count: number;
  created_at: string;
  uploaded_by: string | null;
  image_url?: string;
  audio_url?: string;
  duration_seconds?: number | null;
}

export type MediaType = 'stickers' | 'audio_memes' | 'custom_emojis';

export const MAX_UPLOAD_SIZE_MB = 10;
export const MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024;

// ═══════════════════════════════════════════════════════════
// Category definitions
// ═══════════════════════════════════════════════════════════

export const STICKER_CATEGORIES: Record<string, string> = {
  memes: '😂', reações: '👍', amor: '❤️', festas: '🎉',
  animais: '🐱', comida: '🍕', esportes: '⚽', trabalho: '💼', outros: '📦',
};

/** Categorias de áudio-meme: fonte única em `@/lib/audioMemeCategories`. */
export const AUDIO_CATEGORIES: Record<string, string> = audioMemeCategoryEmojis();

export const EMOJI_CATEGORIES: Record<string, string> = {
  custom: '⭐', team: '👥', brand: '🏢', fun: '🎮', outros: '📦',
};

export function getCategoriesForType(type: MediaType): Record<string, string> {
  switch (type) {
    case 'stickers': return STICKER_CATEGORIES;
    case 'audio_memes': return AUDIO_CATEGORIES;
    case 'custom_emojis': return EMOJI_CATEGORIES;
  }
}

export function getUrlField(type: MediaType): 'image_url' | 'audio_url' {
  return type === 'audio_memes' ? 'audio_url' : 'image_url';
}

export function getBucket(type: MediaType): string {
  switch (type) {
    case 'stickers': return 'stickers';
    case 'audio_memes': return 'audio-memes';
    case 'custom_emojis': return 'custom-emojis';
  }
}

export function extractStoragePath(url: string, bucket: string): { bucket: string; path: string } | null {
  try {
    const u = new URL(url);
    const patterns = [
      `/storage/v1/object/public/${bucket}/`,
      `/storage/v1/object/sign/${bucket}/`,
      `/storage/v1/render/image/public/${bucket}/`,
    ];
    for (const pattern of patterns) {
      const idx = u.pathname.indexOf(pattern);
      if (idx !== -1) {
        let path = u.pathname.substring(idx + pattern.length);
        path = decodeURIComponent(path);
        return { bucket, path };
      }
    }
    return null;
  } catch {
    return null;
  }
}

// ═══════════════════════════════════════════════════════════
// Hook (CRUD operations — upload logic in useMediaUpload.ts)
// ═══════════════════════════════════════════════════════════

export function useMediaLibrary(type: MediaType) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [reclassifying, setReclassifying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const categories = getCategoriesForType(type);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      // #344 (R2-INB-051): um `select('*').limit(1000)` fixava o catálogo na janela das 1000
      // entradas mais novas — busca, categorias, favoritos e os contadores de StatsCards liam só
      // esse recorte e nada na tela alcançava o resto. A leitura percorre TODAS as páginas
      // (`fetchAllRows`), com o `id` como desempate estável da ordenação por data; o erro de
      // leitura sobe pelo toast em vez de virar silenciosamente um catálogo menor.
      const { rows, error, incomplete } = await fetchAllRows<MediaItem>(async (from, to) => {
        const { data, error: pageError } = await supabase
          .from(type)
          .select('*')
          // ZAPP-14: arquivado sai do catálogo e continua no bucket e na tabela.
          .is('archived_at', null)
          .order('created_at', { ascending: false })
          .order('id')
          .range(from, to);
        return { data: (data as MediaItem[] | null) ?? null, error: pageError ?? null };
      });
      if (error) { log.error(`Error fetching ${type}:`, error); toast.error(`Erro ao carregar ${type === 'stickers' ? 'figurinhas' : type === 'audio_memes' ? 'áudios' : 'emojis'}`); return; }
      if (incomplete) log.warn(`Leitura de ${type} parou no teto de páginas: catálogo carregado é uma amostra`);
      setItems(rows);
    } catch (err) { log.error(`Unexpected error fetching ${type}:`, err); setItems([]); }
    finally { setLoading(false); }
  }, [type]);

  useEffect(() => { fetchItems(); return () => { audioRef.current?.pause(); audioRef.current = null; }; }, [fetchItems]);
  useEffect(() => { setSelected(new Set()); }, [filterCategory, search]);

  const filtered = items.filter(item => {
    const matchSearch = !search || item.name?.toLowerCase().includes(search.toLowerCase()) || item.category?.toLowerCase().includes(search.toLowerCase());
    const matchCategory = filterCategory === 'all' || item.category === filterCategory;
    return matchSearch && matchCategory;
  });

  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) { next.delete(id); } else { next.add(id); }
      return next;
    });
  };
  const toggleSelectAll = () => {
    if (selected.size === filtered.length) { setSelected(new Set()); } else { setSelected(new Set(filtered.map(i => i.id))); }
  };

  const handleToggleFavorite = async (item: MediaItem) => {
    const newValue = !item.is_favorite;
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, is_favorite: newValue } : i));
    const { error } = await supabase.from(type).update({ is_favorite: newValue }).eq('id', item.id);
    if (error) { setItems(prev => prev.map(i => i.id === item.id ? { ...i, is_favorite: !newValue } : i)); toast.error('Erro ao atualizar favorito'); }
  };

  // ZAPP-14: a biblioteca não apaga nada. Arquivar marca `archived_at` pela RPC
  // `archive_media_item` (único caminho, com auditoria); o objeto continua no bucket e a
  // linha continua na tabela. Nenhuma escrita direta e nenhum `storage.remove` daqui.
  const arquivarItens = async (alvos: MediaItem[]): Promise<MediaItem[]> => {
    const falharam: MediaItem[] = [];
    for (const item of alvos) {
      const { error } = await supabase.rpc('archive_media_item', { p_table: type, p_id: item.id });
      if (error) { log.error(`Erro ao arquivar item ${item.id} de ${type}:`, error); falharam.push(item); }
    }
    return falharam;
  };

  const handleBulkDelete = async () => {
    const toDelete = items.filter(i => selected.has(i.id));
    if (toDelete.length === 0) return;
    const falharam = await arquivarItens(toDelete);
    const arquivados = toDelete.filter(i => !falharam.some(f => f.id === i.id));
    if (arquivados.length > 0) {
      const arquivadosIds = new Set(arquivados.map(i => i.id));
      setItems(prev => prev.filter(i => !arquivadosIds.has(i.id)));
    }
    // Só o que falhou continua selecionado: a nova tentativa conclui (arquivar é idempotente).
    setSelected(new Set(falharam.map(i => i.id)));
    // O resumo reflete o que realmente saiu — nunca "N itens arquivados" com falha.
    if (falharam.length === 0) { toast.success(`${arquivados.length} itens arquivados`); return; }
    if (arquivados.length === 0) { toast.error(`Nenhum item foi arquivado (${falharam.length} falharam)`); return; }
    toast.info(`${arquivados.length} de ${toDelete.length} itens arquivados (${falharam.length} falharam)`);
  };

  const handleBulkCategoryChange = async (newCategory: string) => {
    const ids = [...selected];
    if (ids.length === 0) return;
    const oldItems = items.filter(i => selected.has(i.id)).map(i => ({ id: i.id, category: i.category }));
    setItems(prev => prev.map(i => selected.has(i.id) ? { ...i, category: newCategory } : i));
    const { error } = await supabase.from(type).update({ category: newCategory }).in('id', ids);
    if (error) { setItems(prev => prev.map(i => { const old = oldItems.find(o => o.id === i.id); return old ? { ...i, category: old.category } : i; })); toast.error('Erro ao alterar categorias'); return; }
    toast.success(`${ids.length} itens movidos para "${newCategory}"`);
  };

  const handleBulkReclassify = async () => {
    const toReclassify = items.filter(i => selected.has(i.id));
    if (toReclassify.length === 0) return;
    setReclassifying(true);
    let updated = 0, errors = 0;
    // Itens que falharam (classificador indisponível ou gravação recusada):
    // continuam selecionados para o operador tentar de novo.
    const failed = new Set<string>();
    const fnName = type === 'audio_memes' ? 'classify-audio-meme' : type === 'stickers' ? 'classify-sticker' : 'classify-emoji';
    for (const item of toReclassify) {
      try {
        const body = type === 'audio_memes' ? { audio_url: item.audio_url || '', file_name: item.name || '' } : { image_url: item.image_url || '' };
        const { data, error } = await supabase.functions.invoke(fnName, { body });
        // R2-INB-053: quando a Edge Function falha, o cliente Supabase resolve o
        // invoke com { data: null, error } em vez de lançar. Sem ler o `error`,
        // a falha some (contava como "sem mudança") e a seleção era limpa.
        if (error) { errors++; failed.add(item.id); continue; }
        // IA-132: o classificador devolve, além de `category`, o ESTADO da
        // classificação. Estado diferente de 'ok' NÃO é conclusão — provedor fora
        // do ar, entrada vazia, imagem recusada ou categoria fora da lista — e
        // gravar `outros` aí seria tomar falha técnica por categoria concluída.
        // O item conta como erro e continua selecionado para nova tentativa.
        // Resposta SEM o campo `state` (ex.: `classify-audio-meme`) mantém o
        // comportamento seguro anterior.
        const resposta = data as { category?: string; state?: string } | null;
        if (resposta?.state !== undefined && resposta.state !== 'ok') { errors++; failed.add(item.id); continue; }
        const categoria = resposta?.category;
        if (categoria && categoria !== item.category) {
          const { error: updateError } = await supabase.from(type).update({ category: categoria }).eq('id', item.id);
          if (!updateError) { setItems(prev => prev.map(i => i.id === item.id ? { ...i, category: categoria } : i)); updated++; }
          else { errors++; failed.add(item.id); }
        }
      } catch { errors++; failed.add(item.id); }
    }
    setReclassifying(false);
    // Só os que falharam ficam selecionados; os demais (reclassificados ou já
    // corretos) saem da seleção.
    setSelected(failed);
    const msg = `${updated}/${toReclassify.length} itens reclassificados com IA`;
    if (errors > 0) { toast.info(`${msg} (${errors} erros)`); } else { toast.success(msg); }
  };

  const handleSingleCategoryChange = async (item: MediaItem, newCategory: string) => {
    const oldCategory = item.category;
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, category: newCategory } : i));
    const { error } = await supabase.from(type).update({ category: newCategory }).eq('id', item.id);
    if (error) { setItems(prev => prev.map(i => i.id === item.id ? { ...i, category: oldCategory } : i)); toast.error('Erro ao alterar categoria'); }
  };

  const handleRename = async (item: MediaItem) => {
    const trimmed = editName.trim();
    if (!trimmed) { toast.error('O nome não pode ser vazio'); return; }
    const oldName = item.name;
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, name: trimmed } : i));
    const { error } = await supabase.from(type).update({ name: trimmed }).eq('id', item.id);
    if (error) { setItems(prev => prev.map(i => i.id === item.id ? { ...i, name: oldName } : i)); toast.error('Erro ao renomear'); return; }
    setEditingId(null);
    toast.success('Nome atualizado');
  };

  const handleDelete = async (item: MediaItem) => {
    const falharam = await arquivarItens([item]);
    if (falharam.length > 0) { toast.error('Não foi possível arquivar o item'); return; }
    setItems(prev => prev.filter(i => i.id !== item.id));
    toast.success('Item arquivado');
  };

  const handlePreview = (item: MediaItem) => {
    if (type !== 'audio_memes') return;
    if (playingId === item.id) { audioRef.current?.pause(); setPlayingId(null); return; }
    audioRef.current?.pause();
    audioRef.current = null;
    if (!item.audio_url) { toast.error('URL do áudio não encontrada'); return; }
    // E37 — isenta do controle de volume de mídia (`mediaVolumeStore`): prévia da
    // BIBLIOTECA do admin (gestão de arquivo, fora do escopo do plano), não da conversa.
    const audio = new Audio(item.audio_url);
    audio.onended = () => setPlayingId(null);
    audio.onerror = () => { setPlayingId(null); toast.error('Erro ao reproduzir áudio'); };
    audio.play().catch(() => { setPlayingId(null); toast.error('Erro ao reproduzir áudio'); });
    audioRef.current = audio;
    setPlayingId(item.id);
  };

  const existingCategories = [...new Set(items.map(i => i.category))].sort((a, b) => a.localeCompare(b));

  return {
    items, loading, search, setSearch,
    filterCategory, setFilterCategory,
    selected, setSelected,
    editingId, setEditingId,
    editName, setEditName,
    playingId, reclassifying,
    audioRef,
    categories, filtered, existingCategories,
    fetchItems, toggleSelect, toggleSelectAll,
    handleToggleFavorite, handleBulkDelete, handleBulkCategoryChange,
    handleBulkReclassify, handleSingleCategoryChange,
    handleRename, handleDelete, handlePreview,
  };
}
