import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

const { mockStorageFrom, createSignedUrl } = vi.hoisted(() => ({
  mockStorageFrom: vi.fn(),
  createSignedUrl: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { storage: { from: (...args: unknown[]) => mockStorageFrom(...args) } },
}));
vi.mock('@/config/supabase', () => ({ SUPABASE_URL: 'https://test.supabase.co' }));

import { useAvatarObjectUrl, limparCacheDeAvatar, referenciaDoAvatar } from '@/hooks/storage/useAvatarObjectUrl';

const STORAGE = 'https://test.supabase.co';
const publica = (path: string) => `${STORAGE}/storage/v1/object/public/avatars/${path}`;
const assinada = (path: string) => `${STORAGE}/storage/v1/object/sign/avatars/${path}?token=fresco`;

beforeEach(() => {
  vi.clearAllMocks();
  limparCacheDeAvatar();
  mockStorageFrom.mockImplementation((bucket: string) => ({
    createSignedUrl: (path: string, ttl: number) => createSignedUrl(bucket, path, ttl),
  }));
  createSignedUrl.mockImplementation((_bucket: string, path: string) =>
    Promise.resolve({ data: { signedUrl: assinada(path) }, error: null }),
  );
});

/**
 * Defeito medido em producao em 17/12/2026: bucket `avatars` privado desde 26/08 e
 * 3.919 de 3.922 contatos com foto guardando `/object/public/avatars/...` — foto que
 * nao abre em tela nenhuma. A leitura passa a assinar na hora de exibir.
 */
describe('useAvatarObjectUrl', () => {
  it('troca a URL publica do bucket privado por uma assinatura', async () => {
    const { result } = renderHook(() => useAvatarObjectUrl(publica('avatars/5511998971554.jpg')));
    // Enquanto assina nao devolve a URL quebrada: o Radix mostra a inicial do nome.
    expect(result.current).toBe('');
    await waitFor(() => expect(result.current).toBe(assinada('avatars/5511998971554.jpg')));
    expect(createSignedUrl).toHaveBeenCalledWith('avatars', 'avatars/5511998971554.jpg', 3600);
  });

  it('não assina o que não é objeto do bucket de avatar', async () => {
    const externa = 'https://exemplo.com.br/foto.png';
    const { result } = renderHook(() => useAvatarObjectUrl(externa));
    expect(result.current).toBe(externa);
    const outroBucket = `${STORAGE}/storage/v1/object/public/stickers/a.png`;
    const { result: r2 } = renderHook(() => useAvatarObjectUrl(outroBucket));
    expect(r2.current).toBe(outroBucket);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it('vazio, nulo e indefinido passam direto, sem chamada de API', () => {
    expect(renderHook(() => useAvatarObjectUrl('')).result.current).toBe('');
    expect(renderHook(() => useAvatarObjectUrl(null)).result.current).toBe('');
    expect(renderHook(() => useAvatarObjectUrl(undefined)).result.current).toBe('');
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it('assina UMA vez por avatar: a mesma foto em várias telas não repete a chamada', async () => {
    const url = publica('avatars/5511999990000.jpg');
    const primeiro = renderHook(() => useAvatarObjectUrl(url));
    await waitFor(() => expect(primeiro.result.current).toBe(assinada('avatars/5511999990000.jpg')));
    const segundo = renderHook(() => useAvatarObjectUrl(url));
    // Veio do cache: já nasce assinada, sem passar por string vazia.
    expect(segundo.result.current).toBe(assinada('avatars/5511999990000.jpg'));
    expect(createSignedUrl).toHaveBeenCalledTimes(1);
  });

  it('duas montagens simultâneas do mesmo avatar dividem um único request', async () => {
    const url = publica('avatars/5511988887777.jpg');
    const a = renderHook(() => useAvatarObjectUrl(url));
    const b = renderHook(() => useAvatarObjectUrl(url));
    await waitFor(() => expect(a.result.current).toBe(assinada('avatars/5511988887777.jpg')));
    await waitFor(() => expect(b.result.current).toBe(assinada('avatars/5511988887777.jpg')));
    expect(createSignedUrl).toHaveBeenCalledTimes(1);
  });

  it('falha ao assinar não devolve a URL quebrada (fail-closed: fica na inicial do nome)', async () => {
    createSignedUrl.mockResolvedValue({ data: null, error: new Error('sem permissao') });
    const { result } = renderHook(() => useAvatarObjectUrl(publica('avatars/x.jpg')));
    await waitFor(() => expect(createSignedUrl).toHaveBeenCalled());
    expect(result.current).toBe('');
  });

  it('URL já assinada passa direto: quem assinou antes não paga assinatura de novo', () => {
    const pronta = assinada('avatars/5511977776666.jpg');
    const { result } = renderHook(() => useAvatarObjectUrl(pronta));
    expect(result.current).toBe(pronta);
    expect(createSignedUrl).not.toHaveBeenCalled();
  });

  it('referenciaDoAvatar recusa travessia de caminho e outra origem', () => {
    expect(referenciaDoAvatar(publica('avatars/ok.jpg'))?.path).toBe('avatars/ok.jpg');
    expect(referenciaDoAvatar(`${STORAGE}/storage/v1/object/public/avatars/..%2f..%2fetc/passwd`)).toBe(null);
    expect(referenciaDoAvatar('https://outro.supabase.co/storage/v1/object/public/avatars/a.jpg')).toBe(null);
  });
});
