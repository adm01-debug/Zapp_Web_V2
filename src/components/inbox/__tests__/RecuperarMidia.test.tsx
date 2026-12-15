import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

/**
 * Mídia vencida volta pela tela (GAP de UI da edge `recover-message-media`).
 *
 * Em produção havia 629 mídias com a URL efêmera do CDN do WhatsApp — 628 delas
 * documentos — e a edge que as recupera NUNCA tinha sido chamada por ninguém
 * (`grep -rn recover-message-media src/` = nada). O "Tentar de novo" do preview
 * só re-resolvia URL do Storage, o que para uma URL de CDN é um no-op.
 *
 * Estes testes renderizam os componentes REAIS e provam o caminho inteiro:
 * a falha aparece na tela, o botão chama a edge com o `message_id`, e a URL
 * permanente devolvida assume o lugar da vencida. Sem `messageId` o
 * comportamento antigo fica intacto.
 */
const invoke = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: { invoke: (...args: unknown[]) => invoke(...args) },
    storage: { from: vi.fn(() => ({ createSignedUrl: vi.fn(() => Promise.resolve({ data: { signedUrl: null } })) })) },
  },
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('@/lib/logger', () => ({ log: { warn: vi.fn(), error: vi.fn(), debug: vi.fn(), info: vi.fn() } }));
vi.mock('@/hooks/system/useDownloadPermission', () => ({ useDownloadPermission: () => ({ canDownload: true }) }));

// Props só de animação não vão para o DOM (evita aviso do React e atributo inválido).
const SO_DE_ANIMACAO = /^(while|initial|animate|exit|transition|drag|layout|variants)/;
function limpar(props: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(props).filter(([k]) => !SO_DE_ANIMACAO.test(k)));
}
vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>();
  return {
    ...actual,
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    useReducedMotion: vi.fn(() => null),
    motion: {
      div: ({ children, ...p }: Record<string, unknown> & { children?: React.ReactNode }) => <div {...limpar(p)}>{children}</div>,
      img: (p: Record<string, unknown>) => <img {...limpar(p)} alt={String(p.alt ?? '')} />,
      button: ({ children, ...p }: Record<string, unknown> & { children?: React.ReactNode }) => <button {...limpar(p)}>{children}</button>,
      span: ({ children, ...p }: Record<string, unknown> & { children?: React.ReactNode }) => <span {...limpar(p)}>{children}</span>,
    },
  };
});

import { DocumentPreview, VideoPreview } from '../MediaPreview';
import { MessageImage } from '../ImagePreview';

const ID = '11111111-2222-3333-4444-555555555555';
const URL_CDN_VENCIDA = 'https://mmg.whatsapp.net/v/t62.7119-24/documento.pdf?oe=1';
const URL_PERMANENTE = 'https://projeto.supabase.co/storage/v1/object/public/whatsapp-media/documento.pdf';

beforeEach(() => {
  invoke.mockReset();
  invoke.mockResolvedValue({ data: { status: 'ok', media_url: URL_PERMANENTE }, error: null });
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('CDN expirado'))));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('documento com URL do CDN vencida (628 casos em produção)', () => {
  it('download que falha mostra o aviso e o botão de recuperar', async () => {
    render(<DocumentPreview url={URL_CDN_VENCIDA} fileName="contrato.pdf" isSent={false} messageId={ID} />);

    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Baixar contrato.pdf' }));

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Arquivo indisponível'));
    expect(screen.getByRole('button', { name: 'Recuperar arquivo' })).toBeTruthy();
  });

  it('o botão chama a edge com o message_id e o aviso sai quando o arquivo volta', async () => {
    render(<DocumentPreview url={URL_CDN_VENCIDA} fileName="contrato.pdf" isSent={false} messageId={ID} />);
    fireEvent.click(screen.getByRole('button', { name: 'Baixar contrato.pdf' }));
    await waitFor(() => screen.getByRole('button', { name: 'Recuperar arquivo' }));

    fireEvent.click(screen.getByRole('button', { name: 'Recuperar arquivo' }));

    await waitFor(() => expect(invoke).toHaveBeenCalledWith('recover-message-media', { body: { message_id: ID } }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  it('recuperação indisponível mantém o aviso — nada de falso sucesso', async () => {
    invoke.mockResolvedValue({ data: { status: 'indisponivel' }, error: null });
    render(<DocumentPreview url={URL_CDN_VENCIDA} fileName="contrato.pdf" isSent={false} messageId={ID} />);
    fireEvent.click(screen.getByRole('button', { name: 'Baixar contrato.pdf' }));
    await waitFor(() => screen.getByRole('button', { name: 'Recuperar arquivo' }));

    fireEvent.click(screen.getByRole('button', { name: 'Recuperar arquivo' }));

    await waitFor(() => expect(invoke).toHaveBeenCalled());
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Recuperar arquivo' })).toBeTruthy();
  });

  it('sem messageId o cartão avisa do erro mas não oferece recuperação', async () => {
    render(<DocumentPreview url={URL_CDN_VENCIDA} fileName="contrato.pdf" isSent={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Baixar contrato.pdf' }));

    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Recuperar arquivo' })).toBeNull();
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe('imagem com URL do CDN vencida', () => {
  it('erro de carregamento troca o esqueleto eterno por aviso com ação', () => {
    const { container } = render(<MessageImage src={URL_CDN_VENCIDA} messageId={ID} />);

    fireEvent.error(container.querySelector('img')!);

    expect(screen.getByRole('alert').textContent).toContain('Mídia indisponível');
    expect(screen.getByRole('button', { name: 'Recuperar mídia' })).toBeTruthy();
  });

  it('recuperada, a imagem volta apontando para a URL permanente', async () => {
    const { container } = render(<MessageImage src={URL_CDN_VENCIDA} messageId={ID} />);
    fireEvent.error(container.querySelector('img')!);

    fireEvent.click(screen.getByRole('button', { name: 'Recuperar mídia' }));

    await waitFor(() => expect(invoke).toHaveBeenCalledWith('recover-message-media', { body: { message_id: ID } }));
    await waitFor(() => expect(container.querySelector('img')?.getAttribute('src')).toBe(URL_PERMANENTE));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('sem messageId o aviso aparece sem botão de recuperar', () => {
    const { container } = render(<MessageImage src={URL_CDN_VENCIDA} />);

    fireEvent.error(container.querySelector('img')!);

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Recuperar mídia' })).toBeNull();
  });
});

describe('vídeo com URL do CDN vencida', () => {
  it('o aviso ganha "Recuperar mídia" ao lado de "Tentar de novo"', () => {
    const { container } = render(<VideoPreview url={URL_CDN_VENCIDA} isSent={false} messageId={ID} />);

    fireEvent.error(container.querySelector('video')!);

    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Recuperar mídia' })).toBeTruthy();
  });

  it('sem messageId segue exatamente como antes: só "Tentar de novo"', () => {
    const { container } = render(<VideoPreview url={URL_CDN_VENCIDA} isSent={false} />);

    fireEvent.error(container.querySelector('video')!);

    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Recuperar mídia' })).toBeNull();
  });

  it('recuperado, o vídeo volta apontando para a URL permanente', async () => {
    const { container } = render(<VideoPreview url={URL_CDN_VENCIDA} isSent={false} messageId={ID} />);
    fireEvent.error(container.querySelector('video')!);

    fireEvent.click(screen.getByRole('button', { name: 'Recuperar mídia' }));

    await waitFor(() => expect(invoke).toHaveBeenCalledWith('recover-message-media', { body: { message_id: ID } }));
    await waitFor(() => expect(container.querySelector('video')?.getAttribute('src')).toBe(URL_PERMANENTE));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
