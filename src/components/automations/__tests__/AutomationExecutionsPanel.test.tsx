import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * `public.automation_executions` existia sem leitor nenhum no repositório:
 * `run_automations` (SECURITY DEFINER) grava uma linha por disparo — com o que foi
 * planejado, aplicado e pulado — e nada no produto mostrava o resultado. A varredura
 * de cobertura de 26/12/2026 a classificou como `roadmap` em `docs/DB-INVENTORY.md`.
 *
 * Estes testes travam os QUATRO estados do painel no comportamento real, com a
 * consulta do Supabase controlada pelo teste: carregando, erro, vazio e lista.
 * Nenhum mock de dado de produção e nenhum caminho inventado.
 */

const hoisted = vi.hoisted(() => ({
  resposta: { data: [] as unknown[] | null, error: null as unknown },
  chamadas: [] as Array<Record<string, unknown>>,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) => {
      hoisted.chamadas.push({ tabela });
      const encadeado = {
        select: () => encadeado,
        order: () => encadeado,
        limit: () => encadeado,
        eq: (coluna: string, valor: unknown) => { hoisted.chamadas.push({ eq: coluna, valor }); return encadeado; },
        then: (aceita: (r: unknown) => unknown) => Promise.resolve(hoisted.resposta).then(aceita),
      };
      return encadeado;
    },
  },
}));

import { AutomationExecutionsPanel } from '../AutomationExecutionsPanel';

function montar(props: Parameters<typeof AutomationExecutionsPanel>[0] = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AutomationExecutionsPanel {...props} />
    </QueryClientProvider>,
  );
}

function execucao(over: Record<string, unknown> = {}) {
  return {
    id: 'exec-1',
    automation_id: 'auto-1',
    contact_id: 'c1',
    trigger_type: 'new_message',
    event_key: 'msg:123',
    matched_keyword: null,
    actions_planned: [{ type: 'send_message' }, { type: 'add_tag' }],
    actions_applied: [{ type: 'send_message' }],
    actions_skipped: [{ type: 'add_tag' }],
    error: null,
    created_at: '2026-12-26T12:00:00.000Z',
    ...over,
  };
}

describe('AutomationExecutionsPanel — os quatro estados', () => {
  beforeEach(() => {
    hoisted.resposta = { data: [], error: null };
    hoisted.chamadas = [];
  });

  it('carregando: mostra esqueleto antes da resposta', () => {
    montar();
    expect(screen.getByTestId('execucoes-carregando')).toBeInTheDocument();
  });

  it('vazio: diz que nenhum disparo foi registrado, sem inventar linha', async () => {
    montar();
    await waitFor(() => expect(screen.getByTestId('execucoes-vazio')).toBeInTheDocument());
    expect(screen.getByText('Nenhum disparo registrado')).toBeInTheDocument();
    expect(screen.queryByTestId('execucao-item')).not.toBeInTheDocument();
  });

  it('vazio com automação nomeada: cita o nome em vez do texto genérico', async () => {
    montar({ automationName: 'Boas-vindas' });
    await waitFor(() => expect(screen.getByTestId('execucoes-vazio')).toBeInTheDocument());
    expect(screen.getByText('A automação "Boas-vindas" ainda não disparou.')).toBeInTheDocument();
  });

  it('erro: mostra a mensagem do banco e um botão de tentar de novo', async () => {
    hoisted.resposta = { data: null, error: new Error('permission denied for table automation_executions') };
    montar();
    await waitFor(() => expect(screen.getByTestId('execucoes-erro')).toBeInTheDocument());
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('permission denied for table automation_executions')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /tentar de novo/i })).toBeInTheDocument();
  });

  it('lista: uma linha por disparo, com aplicadas, puladas e planejadas', async () => {
    hoisted.resposta = { data: [execucao()], error: null };
    montar();
    await waitFor(() => expect(screen.getByTestId('execucoes-lista')).toBeInTheDocument());
    expect(screen.getAllByTestId('execucao-item')).toHaveLength(1);
    expect(screen.getByText('1 aplicada(s)')).toBeInTheDocument();
    expect(screen.getByText('1 pulada(s)')).toBeInTheDocument();
    expect(screen.getByText('de 2 planejada(s)')).toBeInTheDocument();
    expect(screen.getByText('1 disparo')).toBeInTheDocument();
  });

  it('lista: o erro do disparo aparece e conta no selo de falhas', async () => {
    hoisted.resposta = { data: [execucao({ id: 'e1', error: 'contato sem telefone' }), execucao({ id: 'e2' })], error: null };
    montar();
    await waitFor(() => expect(screen.getByTestId('execucoes-lista')).toBeInTheDocument());
    expect(screen.getByText('contato sem telefone')).toBeInTheDocument();
    expect(screen.getByText('1 com erro')).toBeInTheDocument();
    expect(screen.getByText('2 disparos')).toBeInTheDocument();
  });

  it('mostra de quem foi o disparo, o que foi feito e por que algo não foi', async () => {
    hoisted.resposta = { data: [execucao({
      contact: { name: 'Maria', phone: '5511988887777' },
      actions_applied: ['send_message:3f1c', 'close_conversation'],
      actions_skipped: ['add_tag: tag nao informada', 'nova_acao: acao desconhecida'],
    })], error: null };
    montar();
    await waitFor(() => expect(screen.getByTestId('execucao-contato')).toHaveTextContent('Maria'));
    expect(screen.getByText('Feito: Enviar Mensagem, Fechar Conversa')).toBeInTheDocument();
    expect(screen.getByText('Não feito: Adicionar Tag: tag nao informada; nova_acao: acao desconhecida')).toBeInTheDocument();
  });

  it('contato escondido pela permissão não quebra a linha', async () => {
    hoisted.resposta = { data: [execucao({ contact: null })], error: null };
    montar();
    await waitFor(() => expect(screen.getByTestId('execucao-item')).toBeInTheDocument());
    expect(screen.queryByTestId('execucao-contato')).not.toBeInTheDocument();
    expect(screen.queryByText(/^Feito:/)).not.toBeInTheDocument();
  });

  it('palavra-chave casada aparece no lugar da chave do evento', async () => {
    hoisted.resposta = { data: [execucao({ matched_keyword: 'orçamento' })], error: null };
    montar();
    await waitFor(() => expect(screen.getByTestId('execucoes-lista')).toBeInTheDocument());
    expect(screen.getByText('palavra-chave: orçamento')).toBeInTheDocument();
    expect(screen.queryByText('msg:123')).not.toBeInTheDocument();
  });

  it('com automationId, filtra a consulta por automation_id', async () => {
    hoisted.resposta = { data: [], error: null };
    montar({ automationId: 'auto-9' });
    await waitFor(() => expect(screen.getByTestId('execucoes-vazio')).toBeInTheDocument());
    expect(hoisted.chamadas).toContainEqual({ tabela: 'automation_executions' });
    expect(hoisted.chamadas).toContainEqual({ eq: 'automation_id', valor: 'auto-9' });
  });

  it('sem automationId, nao filtra por automation_id', async () => {
    montar();
    await waitFor(() => expect(screen.getByTestId('execucoes-vazio')).toBeInTheDocument());
    expect(hoisted.chamadas.some((c) => c.eq === 'automation_id')).toBe(false);
  });
});
