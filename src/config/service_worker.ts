/**
 * Single source of truth for capabilities that require an active Service Worker.
 *
 * Keep these disabled while VitePWA is intentionally absent from vite.config.ts
 * and useServiceWorker removes legacy registrations.
 */
// L-15 / L-21 — `public/sw.js` não existe e `useServiceWorker` remove registros antigos.
// Enquanto isso for verdade, o catálogo in-app marca push/SW como `disabled` e o cartão
// de alertas do navegador mostra "indisponível". Reativar = criar o SW, guardar a inscrição
// push (VAPID) numa tabela e ter uma edge que envie — nada disso existe hoje.
export const SERVICE_WORKER_ENABLED = false;
export const PUSH_NOTIFICATIONS_ENABLED = SERVICE_WORKER_ENABLED;
