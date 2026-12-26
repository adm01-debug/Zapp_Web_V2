import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  CONSULTAS_DE_CONVERSA,
  ehConsultaDeConversa,
  frasearConsultaDeConversa,
  resolverConsultaDeConversa,
} from '@/hooks/voice/consultaDeConversa';
import { getConversaEmFoco, setConversaEmFoco } from '@/lib/conversaEmFoco';

const OPCOES = { supabaseUrl: 'https://exemplo.supabase.co', authToken: 'jwt-do-usuario' };

function respostaOk(corpo: unknown): typeof fetch {
  return vi.fn(() => Promise.resolve(new Response(JSON.stringify(corpo), { status: 200 }))) as unknown as typeof fetch;
}

beforeEach(() => setConversaEmFoco(null));

describe('vocabulário', () => {
  it('só as duas que exigem a conversa em foco', () => {
    expect([...CONSULTAS_DE_CONVERSA]).toEqual(['get_conversation_summary', 'search_files_in_conversation']);
  });

  it('as que escrevem nunca entram aqui', () => {
    // assign_conversation e create_note gravam: precisam de confirmação na tela,
    // não podem sair de uma classificação de fala.
    expect(ehConsultaDeConversa('assign_conversation')).toBe(false);
    expect(ehConsultaDeConversa('create_note')).toBe(false);
    // Estas seis o servidor já resolveu — o front não deve reconsultar.
    expect(ehConsultaDeConversa('list_agents')).toBe(false);
    expect(ehConsultaDeConversa('get_queue_status')).toBe(false);
  });

  it('recusa lixo', () => {
    expect(ehConsultaDeConversa(null)).toBe(false);
    expect(ehConsultaDeConversa(7)).toBe(false);
  });
});

describe('conversa em foco', () => {
  it('publica e limpa', () => {
    expect(getConversaEmFoco()).toBeNull();
    setConversaEmFoco('c-1', 'Maria');
    expect(getConversaEmFoco()).toEqual({ contactId: 'c-1', nome: 'Maria' });
    setConversaEmFoco(null);
    expect(getConversaEmFoco()).toBeNull();
  });

  it('id sem nome vira nome nulo, não string vazia', () => {
    setConversaEmFoco('c-2');
    expect(getConversaEmFoco()).toEqual({ contactId: 'c-2', nome: null });
  });
});

describe('frase do resumo', () => {
  it('fala o resumo com o sentimento', () => {
    expect(frasearConsultaDeConversa('get_conversation_summary', {
      summary: 'Cliente quer 500 canecas para abril.',
      sentiment: 'positivo',
    })).toBe('Cliente quer 500 canecas para abril. Sentimento: positivo.');
  });

  it('sem resumo gravado diz a verdade em vez de inventar', () => {
    expect(frasearConsultaDeConversa('get_conversation_summary', { summary: '' }))
      .toBe('Esta conversa ainda não tem resumo gerado pela IA.');
    expect(frasearConsultaDeConversa('get_conversation_summary', {}))
      .toBe('Esta conversa ainda não tem resumo gerado pela IA.');
  });

  it('sentimento ausente não vira " Sentimento: ." solto', () => {
    expect(frasearConsultaDeConversa('get_conversation_summary', { summary: 'Pedido fechado.' }))
      .toBe('Pedido fechado.');
  });

  it('formato inesperado devolve null (mantém a fala do modelo)', () => {
    expect(frasearConsultaDeConversa('get_conversation_summary', [])).toBeNull();
    expect(frasearConsultaDeConversa('get_conversation_summary', 'erro')).toBeNull();
  });
});

describe('frase dos arquivos', () => {
  it('conta e cita até 3 nomes', () => {
    expect(frasearConsultaDeConversa('search_files_in_conversation', [
      { filename: 'orcamento.pdf' }, { filename: 'arte.png' }, { filename: 'nf.xml' }, { filename: 'extra.zip' },
    ])).toBe('4 arquivos nesta conversa: orcamento.pdf, arte.png e nf.xml.');
  });

  it('um arquivo usa singular', () => {
    expect(frasearConsultaDeConversa('search_files_in_conversation', [{ filename: 'nf.xml' }]))
      .toBe('1 arquivo nesta conversa: nf.xml.');
  });

  it('arquivo sem nome ainda conta, mas não vira nome vazio', () => {
    expect(frasearConsultaDeConversa('search_files_in_conversation', [{ filename: null }, { filename: '  ' }]))
      .toBe('2 arquivos nesta conversa.');
  });

  it('nenhum arquivo', () => {
    expect(frasearConsultaDeConversa('search_files_in_conversation', []))
      .toBe('Nenhum arquivo nesta conversa.');
  });
});

describe('resolução contra a edge', () => {
  it('sem conversa aberta avisa em vez de resumir conversa aleatória', async () => {
    const fetchImpl = respostaOk({ result: {} });
    const frase = await resolverConsultaDeConversa('get_conversation_summary', '', { ...OPCOES, fetchImpl });
    expect(frase).toBe('Abra a conversa primeiro: não há conversa selecionada na tela.');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('manda o contactId da conversa em foco e o token do usuário', async () => {
    setConversaEmFoco('c-9', 'Maria');
    const fetchImpl = vi.fn(() => Promise.resolve(
      new Response(JSON.stringify({ result: { summary: 'Tudo certo.' } }), { status: 200 }),
    )) as unknown as typeof fetch;

    const frase = await resolverConsultaDeConversa('get_conversation_summary', '', { ...OPCOES, fetchImpl });

    expect(frase).toBe('Tudo certo.');
    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('https://exemplo.supabase.co/functions/v1/voice-copilot-action');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer jwt-do-usuario');
    expect(JSON.parse(init.body as string)).toEqual({
      action: 'get_conversation_summary',
      params: { contactId: 'c-9' },
    });
  });

  it('repassa o termo de busca dos arquivos junto do contactId', async () => {
    const fetchImpl = vi.fn(() => Promise.resolve(
      new Response(JSON.stringify({ result: [] }), { status: 200 }),
    )) as unknown as typeof fetch;

    await resolverConsultaDeConversa('search_files_in_conversation', ' nota ', {
      ...OPCOES, fetchImpl, conversa: { contactId: 'c-3', nome: null },
    });

    const [, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(JSON.parse(init.body as string)).toEqual({
      action: 'search_files_in_conversation',
      params: { contactId: 'c-3', query: 'nota' },
    });
  });

  it('erro HTTP devolve null, não frase falsa', async () => {
    const fetchImpl = (() => Promise.resolve(new Response('nao', { status: 403 }))) as unknown as typeof fetch;
    expect(await resolverConsultaDeConversa('get_conversation_summary', '', {
      ...OPCOES, fetchImpl, conversa: { contactId: 'c-1', nome: null },
    })).toBeNull();
  });

  it('envelope sem result devolve null', async () => {
    expect(await resolverConsultaDeConversa('get_conversation_summary', '', {
      ...OPCOES, fetchImpl: respostaOk({ data: {} }), conversa: { contactId: 'c-1', nome: null },
    })).toBeNull();
  });

  it('falha de rede não derruba a voz', async () => {
    const fetchImpl = (() => Promise.reject(new Error('sem rede'))) as unknown as typeof fetch;
    expect(await resolverConsultaDeConversa('search_files_in_conversation', '', {
      ...OPCOES, fetchImpl, conversa: { contactId: 'c-1', nome: null },
    })).toBeNull();
  });

  it('timeout aborta e devolve null', async () => {
    const fetchImpl = ((_url: string, init: RequestInit) => new Promise<Response>((_res, rej) => {
      init.signal?.addEventListener('abort', () => rej(new Error('abortado')));
    })) as unknown as typeof fetch;
    expect(await resolverConsultaDeConversa('get_conversation_summary', '', {
      ...OPCOES, fetchImpl, timeoutMs: 10, conversa: { contactId: 'c-1', nome: null },
    })).toBeNull();
  });
});
