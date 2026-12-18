import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

const { mockStorageFrom, createSignedUrl } = vi.hoisted(() => ({
  mockStorageFrom: vi.fn(),
  createSignedUrl: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    storage: { from: (...args: unknown[]) => mockStorageFrom(...args) },
  },
}));

vi.mock('@/config/supabase', () => ({ SUPABASE_URL: 'https://test.supabase.co' }));

import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';

const STORAGE = 'https://test.supabase.co';

/**
 * ZAPP — 3.929 contatos com foto quebrada em produção: o bucket `avatars` é privado
 * (`storage.buckets.public = false`) mas `contacts.avatar_url` guarda a rota pública
 * (`/object/public/avatars/...`), que responde 400. O conserto é assinar no próprio
 * `AvatarImage`, que é por onde TODAS as telas renderizam foto — assim nenhuma tela
 * precisa saber do bucket e nenhum dado precisa ser reescrito.
 *
 * Estes testes fixam o contrato: locator do bucket privado vira assinatura; URL de fora
 * do Storage passa intacta; URL já assinada aparece de imediato (sem piscar).
 */
beforeEach(() => {
  vi.clearAllMocks();
  mockStorageFrom.mockImplementation((bucket: string) => ({
    createSignedUrl: (path: string, ttl: number) => createSignedUrl(bucket, path, ttl),
  }));
  createSignedUrl.mockImplementation((bucket: string, path: string) =>
    Promise.resolve({
      data: { signedUrl: `${STORAGE}/storage/v1/object/sign/${bucket}/${path}?token=fresco` },
      error: null,
    }),
  );
});

/**
 * Radix só troca o fallback pela imagem quando o `<img>` carrega, o que o jsdom não faz.
 * O que importa aqui é a `src` pedida ao Storage, então a asserção é sobre a assinatura
 * emitida — não sobre o nó renderizado.
 */
function renderAvatar(src: string | undefined) {
  return render(
    <Avatar>
      <AvatarImage src={src} alt="Foto do contato" />
      <AvatarFallback>ZW</AvatarFallback>
    </Avatar>,
  );
}

describe('AvatarImage — bucket avatars privado', () => {
  it('troca o locator público do bucket avatars por uma URL assinada', async () => {
    renderAvatar(`${STORAGE}/storage/v1/object/public/avatars/avatars/556892415955.jpg`);

    await waitFor(() => expect(createSignedUrl).toHaveBeenCalledTimes(1));
    expect(createSignedUrl).toHaveBeenCalledWith(
      'avatars',
      'avatars/556892415955.jpg',
      expect.any(Number),
    );
  });

  it('assina mesmo com o cache-buster ?v= que a rotina de refresh grava', async () => {
    renderAvatar(`${STORAGE}/storage/v1/object/public/avatars/avatars/5511984663906.jpg?v=1795544108224`);

    await waitFor(() => expect(createSignedUrl).toHaveBeenCalledTimes(1));
    expect(createSignedUrl).toHaveBeenCalledWith(
      'avatars',
      'avatars/5511984663906.jpg',
      expect.any(Number),
    );
  });

  it('não pede assinatura para URL que não é do Storage', async () => {
    renderAvatar('https://cdn.exemplo.com/foto.jpg');

    await waitFor(() => expect(screen.getByText('ZW')).toBeInTheDocument());
    expect(mockStorageFrom).not.toHaveBeenCalled();
  });

  it('não pede assinatura quando não há foto', async () => {
    renderAvatar(undefined);

    await waitFor(() => expect(screen.getByText('ZW')).toBeInTheDocument());
    expect(mockStorageFrom).not.toHaveBeenCalled();
  });

  it('usa a URL já assinada como semente, sem assinar de novo na primeira pintura', () => {
    renderAvatar(`${STORAGE}/storage/v1/object/sign/avatars/perfil/eu.jpg?token=emitido`);

    // A semente vale como URL de leitura: nada é pedido ao Storage nesta pintura.
    expect(createSignedUrl).not.toHaveBeenCalled();
  });
});
