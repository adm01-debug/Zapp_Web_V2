import { safeGetItem, safeSetItem } from '@/lib/safeStorage';
import { supabase } from '@/integrations/supabase/client';

/**
 * SEC-SAIDAS_DE_INFORMACAO-07: a proteção de tela era um toggle do próprio usuário, sem
 * nenhum controle do administrador e sem trilha — quem quisesse salvar a conversa só
 * desligava e usava Ctrl+P/Ctrl+S. Aqui ficam o estado persistido e o registro de cada
 * mudança em `audit_logs` (action `screen_protection_changed`), visível só para
 * admin/supervisor. O mínimo que o achado pede sem decisão de dono: saber quem desligou,
 * quando e de onde.
 */
export const SCREEN_PROTECTION_STORAGE_KEY = 'screen-protection-enabled';
export const SCREEN_PROTECTION_ACTION = 'screen_protection_changed';
export const SCREEN_PROTECTION_CHANGE_EVENT = 'screen-protection-change';

export function lerProtecaoDeTela(): boolean {
  const v = safeGetItem(SCREEN_PROTECTION_STORAGE_KEY);
  return v === null ? true : v === 'true';
}

export function gravarProtecaoDeTela(ativa: boolean): void {
  safeSetItem(SCREEN_PROTECTION_STORAGE_KEY, String(ativa));
  window.dispatchEvent(new Event(SCREEN_PROTECTION_CHANGE_EVENT));
}

/**
 * Trilha best-effort: a mudança local já aconteceu e não é desfeita se o registro falhar
 * (o objetivo é ter o rastro, não bloquear o uso). Nunca lança.
 */
export async function registrarMudancaDeProtecao(ativa: boolean, origem: string): Promise<void> {
  try {
    await supabase.from('audit_logs').insert({
      action: SCREEN_PROTECTION_ACTION,
      entity_type: 'screen_protection',
      details: {
        enabled: ativa,
        origin: origem,
        user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
      },
    });
  } catch {
    /* sem sessão/rede a trilha não sai; o estado local continua valendo */
  }
}

/** Alterna o estado, persiste e registra a mudança. Devolve o novo estado. */
export async function alternarProtecaoDeTela(origem: string): Promise<boolean> {
  const proximo = !lerProtecaoDeTela();
  gravarProtecaoDeTela(proximo);
  await registrarMudancaDeProtecao(proximo, origem);
  return proximo;
}
