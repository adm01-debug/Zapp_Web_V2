/**
 * Safe localStorage wrapper that handles exceptions (quota exceeded, private mode, etc.)
 */
import { getLogger } from '@/lib/logger';

const log = getLogger('SafeStorage');

export function safeGetItem(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetItem(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    log.warn(`Failed to write key "${key}"`);
    return false;
  }
}

export function safeRemoveItem(key: string): boolean {
  try {
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

/** Parse JSON from localStorage safely */
export function safeGetJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Stringify and store JSON safely */
export function safeSetJSON(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    log.warn(`Failed to write key "${key}"`);
    return false;
  }
}

/**
 * Adapter de Storage para o cliente Supabase.
 *
 * E003: quando o navegador bloqueia o `localStorage` (modo privado antigo, cota
 * estourada, iframe sem permissao), `window.localStorage` lanca no simples
 * acesso. O cliente Supabase nao trata isso e a sessao "vaza" entre contas que
 * dividem o mesmo navegador. Aqui a sessao do Supabase cai para memoria: o app
 * continua funcionando na aba e nada fica gravado para a proxima pessoa.
 *
 * O valor antigo que nao pode ser lido/gravado e removido, para o cliente nao
 * reencontrar um token obsoleto na proxima tentativa.
 */
export interface SupabaseStorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const memoria = new Map<string, string>();

function obterLocalStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export const supabaseStorage: SupabaseStorageAdapter = {
  getItem: (key) => {
    // Memoria primeiro: quando a escrita no disco falhou o valor so existe ali
    // e o disco continua velho (token anterior) ate a remocao terminar.
    const emMemoria = memoria.get(key);
    if (emMemoria !== undefined) return emMemoria;
    const ls = obterLocalStorage();
    if (!ls) return null;
    try {
      return ls.getItem(key);
    } catch {
      return memoria.get(key) ?? null;
    }
  },
  setItem: (key, value) => {
    const ls = obterLocalStorage();
    if (!ls) {
      memoria.set(key, value);
      return;
    }
    try {
      ls.setItem(key, value);
    } catch {
      log.warn('storage do navegador indisponivel; sessao mantida so nesta aba');
      memoria.set(key, value);
      try {
        ls.removeItem(key);
      } catch {
        // nada a fazer: storage totalmente bloqueado
      }
    }
  },
  removeItem: (key) => {
    memoria.delete(key);
    const ls = obterLocalStorage();
    if (!ls) return;
    try {
      ls.removeItem(key);
    } catch {
      // nada a fazer: storage totalmente bloqueado
    }
  },
};
