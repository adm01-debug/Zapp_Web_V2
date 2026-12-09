/**
 * useConversationMemory — memória viva da conversa (leitura).
 *
 * Lê `conversation_memory` do contato. É a MESMA fonte e a MESMA cadeia de
 * consulta que `useNextBestAction` já usa (select → eq → maybeSingle); sem
 * Realtime (o painel relê ao montar).
 *
 * A escrita mora em `useSalvarConversationMemory`. Daqui sai o `rowId` que ela
 * usa para decidir entre `insert` e `update` — e ele só é devolvido quando o
 * `contact_id` da linha lida é o contato pedido, para uma resposta atrasada de
 * outro contato nunca virar alvo de UPDATE.
 *
 * `status` distingue "não há memória" (empty) de "não foi possível ler"
 * (error): sem essa distinção, uma falha de RLS/rede apareceria para o
 * atendente como se o contato não tivesse memória nenhuma.
 */
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';

/**
 * IA-091 — item de memória com origem. `origem` diz quem registrou (pessoa ou
 * IA); `natureza` separa o que o cliente declarou, o que é hipótese e o que foi
 * confirmado. Item legado (string pura no jsonb) é lido como declarado por
 * pessoa, sem autor conhecido.
 */
export type MemoryItemOrigem = 'humano' | 'ia';
export type MemoryItemNatureza = 'declarado' | 'hipotese' | 'confirmado';

export interface MemoryItem {
  texto: string;
  origem: MemoryItemOrigem;
  natureza: MemoryItemNatureza;
  /** `profiles.id` de quem registrou; `null` em item legado ou autor não resolvido. */
  autorProfileId: string | null;
  /** Quando foi registrado (ISO); `null` em item legado. */
  em: string | null;
  /** Só na tela: item acrescentado nesta edição, ainda sem autor carimbado. Não vai ao banco. */
  novo?: boolean;
}

export interface ConversationMemoryData {
  facts: MemoryItem[];
  objectionsHandled: MemoryItem[];
  promisesMade: MemoryItem[];
  pendingItems: MemoryItem[];
  commercialSummary: string | null;
  cumulativeSummary: string | null;
  updatedAt: string | null;
}

export type ConversationMemoryStatus = 'loading' | 'ok' | 'empty' | 'error';

function legado(texto: string): MemoryItem {
  return { texto, origem: 'humano', natureza: 'declarado', autorProfileId: null, em: null };
}

/** Item no formato IA-091 (`{ texto, origem, natureza, autor_profile_id, em }`). */
function toMemoryItem(obj: Record<string, unknown>): MemoryItem | null {
  // O banco (`sincronizar_promessas_da_memoria`) lê `texto` e, na falta, `text`.
  const bruto = obj.texto ?? obj.text;
  if (typeof bruto !== 'string') return null;
  const texto = bruto.trim();
  if (!texto) return null;
  return {
    texto,
    // Valor desconhecido cai no padrão seguro: nunca promove a "confirmado".
    origem: obj.origem === 'ia' ? 'ia' : 'humano',
    natureza: obj.natureza === 'hipotese' || obj.natureza === 'confirmado' ? obj.natureza : obj.origem === 'ia' ? 'hipotese' : 'declarado',
    autorProfileId: typeof obj.autor_profile_id === 'string' ? obj.autor_profile_id : null,
    em: typeof obj.em === 'string' ? obj.em : null,
  };
}

/**
 * jsonb pode guardar qualquer coisa: string vira item legado (trim), objeto no
 * formato IA-091 vira item com origem, primitivo vira texto e qualquer outro
 * objeto/array vira JSON — nunca `String(obj)` = "[object Object]", que
 * apagaria o dado registrado. Vazio/nulo é descartado.
 *
 * `soTexto` espelha a regra do banco em `sincronizar_promessas_da_memoria`
 * (contador do banner "Importar promessas" não pode divergir do que o banco
 * importa): só entram string e objeto com `texto`/`text`; número, booleano,
 * array e objeto sem texto são ignorados.
 */
export function toMemoryItemList(value: unknown, opcoes: { soTexto?: boolean } = {}): MemoryItem[] {
  if (!Array.isArray(value)) return [];
  const out: MemoryItem[] = [];
  for (const item of value) {
    if (item === null || item === undefined) continue;
    const ehObjeto = typeof item === 'object' && !Array.isArray(item);
    if (ehObjeto) {
      const parsed = toMemoryItem(item as Record<string, unknown>);
      if (parsed) { out.push(parsed); continue; }
    }
    if (opcoes.soTexto) {
      if (typeof item === 'string') {
        const t = item.trim();
        if (t) out.push(legado(t));
      } else if (ehObjeto) {
        // `texto` presente e não-string (ex.: número) o banco lê como texto.
        const o = item as Record<string, unknown>;
        const bruto = o.texto ?? o.text;
        if (bruto !== null && bruto !== undefined && typeof bruto !== 'string') {
          out.push(legado(typeof bruto === 'number' || typeof bruto === 'boolean' ? String(bruto) : JSON.stringify(bruto)));
        }
      }
      continue;
    }
    const text = typeof item === 'string'
      ? item.trim()
      : typeof item === 'number' || typeof item === 'boolean'
        ? String(item)
        : JSON.stringify(item);
    if (text) out.push(legado(text));
  }
  return out;
}

/** Texto de um item cru do jsonb (string legada ou objeto IA-091). */
export function memoryItemText(item: unknown): string {
  if (typeof item === 'string') return item;
  if (item && typeof item === 'object' && typeof (item as { texto?: unknown }).texto === 'string') {
    return (item as { texto: string }).texto;
  }
  return item === null || item === undefined ? '' : typeof item === 'object' ? JSON.stringify(item) : String(item);
}

function toText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text ? text : null;
}

export function parseConversationMemory(row: unknown): ConversationMemoryData | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  return {
    facts: toMemoryItemList(r.facts),
    objectionsHandled: toMemoryItemList(r.objections_handled),
    promisesMade: toMemoryItemList(r.promises_made, { soTexto: true }),
    pendingItems: toMemoryItemList(r.pending_items),
    commercialSummary: toText(r.commercial_summary),
    cumulativeSummary: toText(r.cumulative_summary),
    updatedAt: typeof r.updated_at === 'string' ? r.updated_at : null,
  };
}

/** Memória sem nenhum conteúdo é o mesmo que não ter memória. */
export function hasMemoryContent(memory: ConversationMemoryData): boolean {
  return (
    memory.facts.length > 0 ||
    memory.objectionsHandled.length > 0 ||
    memory.promisesMade.length > 0 ||
    memory.pendingItems.length > 0 ||
    memory.commercialSummary !== null ||
    memory.cumulativeSummary !== null
  );
}

export function useConversationMemory(contactId: string) {
  const [memory, setMemory] = useState<ConversationMemoryData | null>(null);
  const [status, setStatus] = useState<ConversationMemoryStatus>('loading');
  const [rowId, setRowId] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);

  /** Reconsulta o banco — usado pelo "Tentar novamente" e depois de salvar. */
  const recarregar = useCallback(() => setTentativa((n) => n + 1), []);

  useEffect(() => {
    if (!contactId) return;
    let cancelled = false;

    const load = async () => {
      // Dentro do `load` de proposito: `setState` direto no corpo do efeito cai
      // na regra react-hooks/set-state-in-effect.
      setStatus('loading');
      const { data, error } = await supabase
        .from('conversation_memory')
        .select('id, contact_id, facts, objections_handled, promises_made, pending_items, commercial_summary, cumulative_summary, updated_at')
        .eq('contact_id', contactId)
        .maybeSingle();

      if (cancelled) return;

      if (error) {
        log.error('Error fetching conversation memory:', error);
        setMemory(null);
        setRowId(null);
        setStatus('error');
        return;
      }

      const linha = (data ?? null) as { id?: unknown; contact_id?: unknown } | null;
      // Só é "nossa linha" se o contato dela é o contato pedido.
      const idProprio =
        typeof linha?.id === 'string' && linha?.contact_id === contactId ? linha.id : null;

      const parsed = parseConversationMemory(data);
      setRowId(idProprio);
      setMemory(parsed);
      setStatus(parsed && hasMemoryContent(parsed) ? 'ok' : 'empty');
    };

    void load();
    return () => { cancelled = true; };
  }, [contactId, tentativa]);

  return { memory, status, loading: status === 'loading', rowId, recarregar };
}
