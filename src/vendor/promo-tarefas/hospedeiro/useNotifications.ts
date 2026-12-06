/**
 * Forma da notificação de alarme que o módulo lê (no Zapp: `public.notifications`,
 * tipo de `src/hooks/system/useNotifications`). Só os campos usados aqui.
 */
export interface Notification {
  id: string;
  is_read: boolean;
  metadata: Record<string, unknown>;
  type?: string;
  title?: string;
  message?: string;
  user_id?: string;
  created_at?: string;
  read_at?: string | null;
}
