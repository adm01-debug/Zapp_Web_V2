import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Message } from '@/types/chat';
import { faltaCobrir, HISTORICO_PAGINA, intercalar, mapHistoricoRow, type HistoricoRow } from '@/lib/historicoWhaticket';

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock('@/components/inbox/ImagePreview', () => ({ MessageImage: ({ src }: { src: string }) => <img alt="" src={src} data-testid="imagem" /> }));
vi.mock('@/components/inbox/MediaPreview', () => ({ DocumentPreview: ({ fileName }: { fileName: string }) => <div>{fileName}</div>, VideoPreview: () => <div /> }));
vi.mock('@/components/inbox/AudioMessagePlayer', () => ({ AudioMessagePlayer: () => <div /> }));

import { HistoricoBubble } from '@/components/inbox/chat/HistoricoBubble';
import { useConversaComHistorico } from '@/hooks/chat/useConversaComHistorico';

const T0 = Date.UTC(2026, 8, 1, 12);
const em = (min: number) => new Date(T0 + min * 60_000).toISOString();
const linha = (id: string, min: number, extra: Partial<HistoricoRow> = {}): HistoricoRow => ({
  id, criada_em: em(min), ordem: 0, autor: 'cliente', atendente_nome: null, tipo: 'text', conteudo: id, arquivo_caminho: null,
  arquivo_mimetype: null, arquivo_bytes: null, aviso: null, nota_interna: false, apagada: false, possivel_repetida: false, dados: null, ...extra,
});
const hist = (id: string, min: number, extra?: Partial<HistoricoRow>) => mapHistoricoRow(linha(id, min, extra), 'c1');
const zap = (id: string, min: number): Message => ({ id, content: id, sender: 'contact', type: 'text', timestamp: new Date(em(min)), created_at: em(min) });
const ids = (ms: Message[]) => ms.map((m) => m.id);

describe('intercalar', () => {
  it('põe cada mensagem na sua data, no meio das do Zapp', () => {
    expect(ids(intercalar([zap('z1', 0), zap('z2', 10)], [hist('h0', -5), hist('h1', 5), hist('h2', 20)], false))).toEqual(['h0', 'z1', 'h1', 'z2', 'h2']);
  });

  it('segura o que é anterior à página do Zapp enquanto houver página mais antiga', () => {
    const z = [zap('z1', 0), zap('z2', 10)];
    const h = [hist('h0', -5), hist('h1', 5)];
    expect(ids(intercalar(z, h, true))).toEqual(['z1', 'h1', 'z2']);
    expect(ids(intercalar(z, h, false))).toEqual(['h0', 'z1', 'h1', 'z2']);
  });

  it('mantém a ordem de entrega das mensagens do mesmo instante', () => {
    expect(ids(intercalar([], [hist('b', 0), hist('a', 0)], false))).toEqual(['b', 'a']);
  });

  it('sabe quando o histórico ainda não cobre o trecho visível', () => {
    expect(faltaCobrir([zap('z', 0)], [hist('h', 5)], true)).toBe(true);
    expect(faltaCobrir([zap('z', 0)], [hist('h', -5)], true)).toBe(false);
    expect(faltaCobrir([zap('z', 0)], [hist('h', 5)], false)).toBe(false);
  });
});

function montar(zapp: { messages: Message[]; hasOlder?: boolean; loadOlderMessages?: () => Promise<void> }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const base = { loading: false, loadingOlder: false, hasOlder: false, error: null, loadOlderMessages: vi.fn(), ...zapp };
  return renderHook(() => useConversaComHistorico(base as never, 'c1'), { wrapper });
}

describe('useConversaComHistorico', () => {
  beforeEach(() => {
    rpc.mockReset();
  });

  it('contato novo, sem nada no Zapp, abre com o histórico', async () => {
    rpc.mockResolvedValue({ data: [linha('b', 1), linha('a', 0)], error: null });
    const { result } = montar({ messages: [] });
    await waitFor(() => expect(ids(result.current.messages)).toEqual(['a', 'b']));
    expect(result.current.hasOlder).toBe(false);
  });

  it('carrega sozinho até cobrir o trecho que o Zapp mostra e depois espera o clique', async () => {
    const pagina = (n: number) => Array.from({ length: HISTORICO_PAGINA }, (_, i) => linha(`p${n}-${i}`, 300 - n * HISTORICO_PAGINA - i));
    rpc.mockImplementation((_f: string, a: { p_antes_de: string | null }) => {
      const n = a.p_antes_de === null ? 0 : Math.round((300 - (Date.parse(a.p_antes_de) - T0) / 60_000 + 1) / HISTORICO_PAGINA);
      return Promise.resolve({ data: n < 5 ? pagina(n) : [], error: null });
    });
    const { result } = montar({ messages: [zap('z', 150)] });
    await waitFor(() => expect(result.current.messages).toHaveLength(2 * HISTORICO_PAGINA + 1));
    expect(rpc).toHaveBeenCalledTimes(2);
    await act(() => result.current.loadOlderMessages());
    await waitFor(() => expect(result.current.messages).toHaveLength(3 * HISTORICO_PAGINA + 1));
    const t = result.current.messages.map((m) => m.timestamp.getTime());
    expect(t).toEqual([...t].sort((a, b) => a - b));
  });

  it('usa primeiro as páginas antigas do próprio Zapp', async () => {
    rpc.mockResolvedValue({ data: [linha('h', -5)], error: null });
    const loadOlderMessages = vi.fn().mockResolvedValue(undefined);
    const { result } = montar({ messages: [zap('z', 0)], hasOlder: true, loadOlderMessages });
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    await act(() => result.current.loadOlderMessages());
    expect(loadOlderMessages).toHaveBeenCalledTimes(1);
    expect(ids(result.current.messages)).toEqual(['z']);
  });

  it('sem a migration no banco, a conversa fica como era', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'not found' } });
    const { result } = montar({ messages: [zap('z', 0)] });
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    await waitFor(() => expect(result.current.hasOlder).toBe(false));
    expect(ids(result.current.messages)).toEqual(['z']);
  });

  it('falha não esconde que há histórico: o botão continua e tenta de novo', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: '57014', message: 'timeout' } }).mockResolvedValue({ data: [linha('h', -5)], error: null });
    const { result } = montar({ messages: [zap('z', 0)] });
    await waitFor(() => expect(result.current.hasOlder).toBe(true));
    await act(() => result.current.loadOlderMessages());
    await waitFor(() => expect(ids(result.current.messages)).toEqual(['h', 'z']));
  });
});

describe('HistoricoBubble', () => {
  const ver = (extra: Partial<HistoricoRow>) =>
    render(<HistoricoBubble message={hist('Bom dia', 0, extra)} mostrarNome contactName="Cliente" registerRef={() => undefined} />);

  it('mostra quem atendeu, ou a equipe quando o WhaTicket não informou', () => {
    ver({ autor: 'atendente', atendente_nome: 'Ana - Compras' });
    expect(screen.getByText('Ana - Compras')).toBeInTheDocument();
    ver({ autor: 'atendente' });
    expect(screen.getByText('Equipe Promo')).toBeInTheDocument();
  });

  it('mensagem apagada e nota interna aparecem com o conteúdo inteiro', () => {
    ver({ apagada: true, conteudo: 'preço antigo' });
    expect(screen.getByText('preço antigo')).toBeInTheDocument();
    expect(screen.getByText('apagada no WhatsApp')).toBeInTheDocument();
    ver({ nota_interna: true, autor: 'atendente', conteudo: 'ligar amanhã' });
    expect(screen.getByText('ligar amanhã')).toBeInTheDocument();
    expect(screen.getByText('Nota interna')).toBeInTheDocument();
  });

  it('abre o arquivo da pasta privada do histórico, sem repetir o marcador', () => {
    ver({ tipo: 'image', conteudo: '[Imagem]', arquivo_caminho: 'ab/abc.jpg', arquivo_mimetype: 'image/jpeg' });
    expect(screen.getByTestId('imagem').getAttribute('src')).toMatch(/\/whaticket-historico\/ab\/abc\.jpg$/);
    expect(screen.queryByText('[Imagem]')).toBeNull();
    ver({ tipo: 'document', conteudo: '[Documento]', arquivo_caminho: 'ab/abd.pdf', arquivo_mimetype: 'application/pdf' });
    expect(screen.getByText('Documento de 01-09-2026.pdf')).toBeInTheDocument();
  });

  it('diz quando o arquivo não existe ou ainda não chegou', () => {
    ver({ tipo: 'audio', conteudo: '[Áudio]', aviso: 'Arquivo não fornecido pelo WhaTicket' });
    expect(screen.getByText('Arquivo não fornecido pelo WhaTicket')).toBeInTheDocument();
    ver({ tipo: 'audio', conteudo: '[Áudio]', arquivo_mimetype: 'audio/ogg' });
    expect(screen.getByText('Arquivo ainda em transferência do WhaTicket')).toBeInTheDocument();
  });

  it('contato compartilhado mostra nome e telefone', () => {
    ver({ tipo: 'contact', conteudo: '[Contato]', dados: { contatos: [{ nome: 'Fulano', telefone: '+55 11 90000-0000' }] } });
    expect(screen.getByText('Fulano · +55 11 90000-0000')).toBeInTheDocument();
  });
});

describe('o que veio de outras fontes', () => {
  const abrir = (extra: Partial<HistoricoRow>) =>
    render(<HistoricoBubble message={hist('m', 0, extra)} mostrarNome={false} contactName="Ana" registerRef={() => {}} />);

  it('mostra a mensagem respondida, as reações e o nome original do documento', () => {
    abrir({
      tipo: 'document', conteudo: '[Documento]', arquivo_caminho: 'a/b.pdf', arquivo_mimetype: 'application/pdf', arquivo_bytes: 9,
      dados: { complemento: { citada_texto: 'segue o layout?', citada_autor: 'atendente', nome_arquivo: 'LAYOUT CANECA.pdf', reacoes: [{ emoji: '👍', equipe: false }] } },
    });
    expect(screen.getByTestId('historico-citada')).toHaveTextContent('Equipesegue o layout?');
    expect(screen.getByText('LAYOUT CANECA.pdf')).toBeInTheDocument();
    expect(screen.getByTitle('Reação do contato')).toHaveTextContent('👍');
  });

  it('mostra Bitrix24 como origem da conversa que só ele guardou', () => {
    abrir({ dados: { fonte: 'bitrix' } });
    expect(screen.getByText('Histórico Bitrix24')).toBeInTheDocument();
  });

  it('diz de qual sistema veio e avisa quando só restou o endereço do arquivo', () => {
    abrir({ tipo: 'image', conteudo: '[Imagem]', aviso: 'Arquivo não disponível: a Poli guardou só o endereço, e ele foi apagado', dados: { fonte: 'poli' } });
    expect(screen.getByText('Histórico Poli')).toBeInTheDocument();
    expect(screen.getByText(/Arquivo não disponível/)).toBeInTheDocument();
    expect(screen.queryByTestId('imagem')).toBeNull();
  });

  it('documento que não foi recuperado ainda diz o nome que tinha', () => {
    abrir({ tipo: 'document', conteudo: '[Documento]', aviso: 'Arquivo não encontrado', dados: { complemento: { nome_arquivo: 'LAYOUT CANECA.pdf' } } });
    expect(screen.getByText('LAYOUT CANECA.pdf')).toBeInTheDocument();
    expect(screen.getByText('Arquivo não encontrado')).toBeInTheDocument();
  });

  it('texto recuperado toma o lugar do aviso de não entregue', () => {
    abrir({ tipo: 'indisponivel', conteudo: '', aviso: 'Mensagem não entregue', dados: { complemento: { texto: 'bom dia' } } });
    expect(screen.getByText('bom dia')).toBeInTheDocument();
    expect(screen.queryByText('Mensagem não entregue')).toBeNull();
  });

  it('visualização única recuperada aparece e mantém o aviso', () => {
    abrir({ tipo: 'indisponivel', conteudo: '', aviso: 'Mídia de visualização única', arquivo_caminho: 'a/b.jpg', arquivo_mimetype: 'image/jpeg' });
    expect(screen.getByTestId('imagem')).toBeInTheDocument();
    expect(screen.getByText('Mídia de visualização única')).toBeInTheDocument();
  });

  it('não atribui a ninguém quando a fonte não diz quem enviou', () => {
    abrir({ autor: 'atendente', atendente_nome: 'Ana', tipo: 'indisponivel', conteudo: '', aviso: 'Sem conteúdo', dados: { fonte: 'poli', complemento: { sem_remetente: true } } });
    expect(screen.getByText('Remetente não informado')).toBeInTheDocument();
    expect(screen.queryByText('Ana')).toBeNull();
  });

  it('em grupo, diz quem falou', () => {
    render(<HistoricoBubble message={hist('m', 0, { dados: { fonte: 'zappweb', participante: 'Bruno' } })} mostrarNome contactName="Grupo Logística" registerRef={() => {}} />);
    expect(screen.getByText('Bruno')).toBeInTheDocument();
    expect(screen.queryByText('Grupo Logística')).toBeNull();
  });

  it('sem complemento, nada muda', () => {
    abrir({});
    expect(screen.queryByTestId('historico-citada')).toBeNull();
    expect(screen.queryByTestId('historico-reacoes')).toBeNull();
    expect(screen.getByText('Histórico WhaTicket')).toBeInTheDocument();
  });
});
