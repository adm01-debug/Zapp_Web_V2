import { beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';

const banco = vi.hoisted(() => ({ leituras: 0, linha: { user_id: 'u1', sound_volume: 70, onboarding_completed: false } as Record<string, unknown> }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => { banco.leituras += 1; return { data: { ...banco.linha }, error: null }; } }) }) }) },
}));
vi.mock('@/hooks/auth/useAuth', () => ({ useAuth: () => ({ user: null }) }));

import { configuracoesQuery, esquecerConfiguracoes } from '../configuracoesDoUsuario';
import { seedAppBootstrapCaches, type AppBootstrapData } from '@/hooks/system/useAppBootstrap';

const boot = (volume: number) => ({
  profile: null, roles: [], permissions: [], role_permissions: [], global_settings: [], departments: [],
  user_settings: { user_id: 'u1', sound_volume: volume }, unread_notifications: 0, fetched_at: '',
}) as AppBootstrapData;

describe('linha de user_settings compartilhada', () => {
  let cliente: QueryClient;
  beforeEach(() => { cliente = new QueryClient(); banco.leituras = 0; banco.linha.sound_volume = 70; });

  it('o boot já traz a linha: ninguém consulta de novo', async () => {
    seedAppBootstrapCaches(cliente, 'u1', boot(55));
    const linhas = await Promise.all([1, 2, 3].map(() => cliente.fetchQuery(configuracoesQuery('u1'))));
    expect(linhas.map((l) => l?.sound_volume)).toEqual([55, 55, 55]);
    expect(banco.leituras).toBe(0);
  });

  it('depois de gravar, a leitura vai ao banco e um boot revalidado não repõe o valor antigo', async () => {
    seedAppBootstrapCaches(cliente, 'u1', boot(55));
    banco.linha.sound_volume = 90;
    await esquecerConfiguracoes(cliente, 'u1');
    expect((await cliente.fetchQuery(configuracoesQuery('u1')))?.sound_volume).toBe(90);
    seedAppBootstrapCaches(cliente, 'u1', boot(55));
    expect((await cliente.fetchQuery(configuracoesQuery('u1')))?.sound_volume).toBe(90);
  });

  it('a linha de um usuário não serve a outro', async () => {
    seedAppBootstrapCaches(cliente, 'u1', boot(55));
    await cliente.fetchQuery(configuracoesQuery('u2'));
    expect(banco.leituras).toBe(1);
  });
});
