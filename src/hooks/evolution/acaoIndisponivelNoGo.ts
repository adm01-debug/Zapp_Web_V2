/**
 * E43 — ações que o provedor Evolution GO não tem no menu. Ficam fora do
 * componente para o Fast Refresh continuar valendo em `EvolutionFlavorSync`.
 */
export const ACOES_INDISPONIVEIS_NO_GO = [
  'toggle-ephemeral',
  'invite-info',
  'send-template',
  'set-presence',
  'get-settings',
] as const;
