import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

const { mockStorageFrom, createSignedUrl } = vi.hoisted(() => ({
  mockStorageFrom: vi.fn(),
  createSignedUrl: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { storage: { from: (...args: unknown[]) => mockStorageFrom(...args) } },
}));
vi.mock('@/config/supabase', () => ({ SUPABASE_URL: 'https://test.supabase.co' }));

// O Radix so monta o <img> depois que a imagem carrega de verdade, e no jsdom o
// onload nunca dispara. Trocar a primitiva por <img> puro deixa a fiacao visivel:
// o que importa aqui e QUAL src chega nela.
vi.mock('@radix-ui/react-avatar', () => ({
  Root: ({ children, ...props }: Record<string, unknown> & { children?: React.ReactNode }) => (
    <div {...props}>{children}</div>
  ),
  Image: Object.assign(
    ({ ...props }: Record<string, unknown>) => <img alt="avatar" {...props} />,
    { displayName: 'AvatarImage' },
  ),
  Fallback: ({ children, ...props }: Record<string, unknown> & { children?: React.ReactNode }) => (
    <span {...props}>{children}</span>
  ),
}));

import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { limparCacheDeAvatar } from '@/hooks/storage/useAvatarObjectUrl';

const STORAGE = 'https://test.supabase.co';
const publica = (path: string) => `${STORAGE}/storage/v1/object/public/avatars/${path}`;
const assinada = (path: string) => `${STORAGE}/storage/v1/object/sign/avatars/${path}?token=fresco`;

beforeEach(() => {
  vi.clearAllMocks();
  limparCacheDeAvatar();
  mockStorageFrom.mockImplementation(() => ({
    createSignedUrl: (path: string, ttl: number) => createSignedUrl('avatars', path, ttl),
  }));
  createSignedUrl.mockImplementation((_b: string, path: string) =>
    Promise.resolve({ data: { signedUrl: assinada(path) }, error: null }),
  );
});

/**
 * 3.919 contatos guardam URL `/object/public/avatars/...` num bucket privado desde
 * 26/08/2026. Como TODO avatar do app passa por este componente, resolver aqui
 * conserta inbox, filas, transferência, admin e grupos de uma vez.
 */
describe('AvatarImage com objeto de bucket privado', () => {
  it('a foto do contato chega assinada no <img>', async () => {
    render(
      <Avatar>
        <AvatarImage src={publica('avatars/5511998971554.jpg')} />
        <AvatarFallback>JP</AvatarFallback>
      </Avatar>,
    );
    await waitFor(() =>
      expect(screen.getByRole('img')).toHaveAttribute('src', assinada('avatars/5511998971554.jpg')),
    );
  });

  it('enquanto assina não renderiza src quebrado (fica a inicial do nome)', () => {
    render(
      <Avatar>
        <AvatarImage src={publica('avatars/5511999990000.jpg')} />
        <AvatarFallback>JP</AvatarFallback>
      </Avatar>,
    );
    expect(screen.getByRole('img')).not.toHaveAttribute('src');
    expect(screen.getByText('JP')).toBeInTheDocument();
  });

  it('src de fora do bucket de avatar continua intacto e não gasta assinatura', () => {
    const externa = 'https://exemplo.com.br/foto.png';
    render(
      <Avatar>
        <AvatarImage src={externa} />
      </Avatar>,
    );
    expect(screen.getByRole('img')).toHaveAttribute('src', externa);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });
});
