import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  ACOES_DE_ESCRITA,
  descreverEscrita,
  ehAcaoDeEscrita,
  executarEscrita,
  montarEscritaPendente,
  type EscritaPendente,
} from '@/hooks/voice/acaoDeEscritaDeVoz';
import { setConversaEmFoco } from '@/lib/conversaEmFoco';

const OPCOES = { supabaseUrl: 'https://exemplo.supabase.co', authToken: 'jwt-do-usuario' };
const CONVERSA = { contactId: 'c-7', nome: 'Maria Silva' };

beforeEach(() => setConversaEmFoco(null));

describe('vocabulário', () => {
  it('só as duas que gravam', () => {
    expect([...ACOES_DE_ESCRITA]).toEqual(['assign_conversation', 'create_note']);
  });

  it('não aceita as de leitura (já resolvidas em outro caminho)', () => {
    expect(ehAcaoDeEscrita('get_conversation_summary')).toBe(false);
    expect(ehAcaoDeEscrita('list_agents')).toBe(false);
    expect(ehAcaoDeEscrita(null)).toBe(false);
  });
});

describe('montagem da intenção (não grava nada)', () => {
  it('sem conversa aberta recusa e explica', () => {
    const r = montarEscritaPendente('create_note', 'cliente pediu desconto');
    expect(r).toEqual({ ok: false, motivo: 'Abra a conversa primeiro: não há conversa selecionada na tela.' });
  });

  it('sem destino entendido recusa, cada ação com a sua frase', () => {
    expect(montarEscritaPendente('assign_conversation', '   ', CONVERSA)).toEqual({
      ok: false, motivo: 'Não entendi para qual agente transferir. Repita dizendo o nome.',
    });
    expect(montarEscritaPendente('create_note', '', CONVERSA)).toEqual({
      ok: false, motivo: 'Não entendi o texto da nota. Repita ditando o conteúdo.',
    });
  });

  it('usa a conversa em foco publicada pelo inbox', () => {
    setConversaEmFoco('c-1', 'João');
    const r = montarEscritaPendente('assign_conversation', ' Ana ');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.pendente).toEqual({
      fonte: 'assign_conversation', contactId: 'c-1', nomeDaConversa: 'João', alvo: 'Ana',
    });
  });

  it('corta nome de agente longo e nota longa nos seus tetos', () => {
    const agente = montarEscritaPendente('assign_conversation', 'x'.repeat(500), CONVERSA);
    const nota = montarEscritaPendente('create_note', 'y'.repeat(5000), CONVERSA);
    expect(agente.ok && agente.pendente.alvo.length).toBe(120);
    expect(nota.ok && nota.pendente.alvo.length).toBe(2000);
  });
});

describe('a pergunta mostrada e falada', () => {
  it('transferência diz conversa e destino', () => {
    expect(descreverEscrita({
      fonte: 'assign_conversation', contactId: 'c-1', nomeDaConversa: 'Maria Silva', alvo: 'Ana',
    })).toBe('Transferir a conversa de Maria Silva para Ana?');
  });

  it('nota mostra o texto que vai ser gravado, entre aspas', () => {
    expect(descreverEscrita({
      fonte: 'create_note', contactId: 'c-1', nomeDaConversa: 'Maria Silva', alvo: 'pediu 10% de desconto',
    })).toBe('Gravar esta nota na conversa de Maria Silva: "pediu 10% de desconto"?');
  });

  it('sem nome da conversa não vira " de null"', () => {
    expect(descreverEscrita({
      fonte: 'assign_conversation', contactId: 'c-1', nomeDaConversa: null, alvo: 'Ana',
    })).toBe('Transferir a conversa para Ana?');
  });
});

describe('execução (só depois do confirmar)', () => {
  const PENDENTE_TRANSFER: EscritaPendente = {
    fonte: 'assign_conversation', contactId: 'c-7', nomeDaConversa: 'Maria', alvo: 'Ana',
  };
  const PENDENTE_NOTA: EscritaPendente = {
    fonte: 'create_note', contactId: 'c-7', nomeDaConversa: 'Maria', alvo: 'pediu desconto',
  };

  it('transferência manda contactId e agentName', async () => {
    const fetchImpl = vi.fn(() => Promise.resolve(
      new Response(JSON.stringify({ result: { success: true, message: 'Conversa transferida.' } }), { status: 200 }),
    )) as unknown as typeof fetch;

    const d = await executarEscrita(PENDENTE_TRANSFER, { ...OPCOES, fetchImpl });

    expect(d).toEqual({ ok: true, mensagem: 'Conversa transferida.' });
    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('https://exemplo.supabase.co/functions/v1/voice-copilot-action');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer jwt-do-usuario');
    expect(JSON.parse(init.body as string)).toEqual({
      action: 'assign_conversation', params: { contactId: 'c-7', agentName: 'Ana' },
    });
  });

  it('nota manda contactId e content', async () => {
    const fetchImpl = vi.fn(() => Promise.resolve(
      new Response(JSON.stringify({ result: { success: true, message: 'Nota criada com sucesso.' } }), { status: 200 }),
    )) as unknown as typeof fetch;

    await executarEscrita(PENDENTE_NOTA, { ...OPCOES, fetchImpl });

    const [, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(JSON.parse(init.body as string)).toEqual({
      action: 'create_note', params: { contactId: 'c-7', content: 'pediu desconto' },
    });
  });

  it('recusa da edge chega com a mensagem dela, sem fingir sucesso', async () => {
    const fetchImpl = (() => Promise.resolve(new Response(
      JSON.stringify({ result: { success: false, message: 'Agente "Ana" não encontrado.' } }), { status: 200 },
    ))) as unknown as typeof fetch;
    expect(await executarEscrita(PENDENTE_TRANSFER, { ...OPCOES, fetchImpl }))
      .toEqual({ ok: false, mensagem: 'Agente "Ana" não encontrado.' });
  });

  it('envelope estranho NAO conta como gravado', async () => {
    const fetchImpl = (() => Promise.resolve(new Response(JSON.stringify({ data: 1 }), { status: 200 }))) as unknown as typeof fetch;
    expect(await executarEscrita(PENDENTE_NOTA, { ...OPCOES, fetchImpl })).toEqual({
      ok: false, mensagem: 'Não consegui confirmar se gravou. Verifique na conversa.',
    });
  });

  it('erro HTTP diz que o servidor recusou', async () => {
    const fetchImpl = (() => Promise.resolve(new Response('nao', { status: 403 }))) as unknown as typeof fetch;
    expect(await executarEscrita(PENDENTE_NOTA, { ...OPCOES, fetchImpl })).toEqual({
      ok: false, mensagem: 'Não consegui gravar: o servidor recusou a operação.',
    });
  });

  it('falha de rede afirma que nada foi gravado', async () => {
    const fetchImpl = (() => Promise.reject(new Error('sem rede'))) as unknown as typeof fetch;
    expect(await executarEscrita(PENDENTE_NOTA, { ...OPCOES, fetchImpl })).toEqual({
      ok: false, mensagem: 'Falha de rede. Nada foi gravado.',
    });
  });

  it('timeout cancela e afirma que nada foi gravado', async () => {
    const fetchImpl = ((_u: string, init: RequestInit) => new Promise<Response>((_r, rej) => {
      init.signal?.addEventListener('abort', () => {
        const e = new Error('abortado'); e.name = 'AbortError'; rej(e);
      });
    })) as unknown as typeof fetch;
    expect(await executarEscrita(PENDENTE_NOTA, { ...OPCOES, fetchImpl, timeoutMs: 10 })).toEqual({
      ok: false, mensagem: 'Demorou demais e eu cancelei. Nada foi gravado.',
    });
  });

  it('sucesso sem mensagem da edge ainda confirma', async () => {
    const fetchImpl = (() => Promise.resolve(new Response(
      JSON.stringify({ result: { success: true } }), { status: 200 },
    ))) as unknown as typeof fetch;
    expect(await executarEscrita(PENDENTE_NOTA, { ...OPCOES, fetchImpl })).toEqual({ ok: true, mensagem: 'Pronto.' });
  });
});
