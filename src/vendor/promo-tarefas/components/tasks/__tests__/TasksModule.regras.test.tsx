/**
 * RG-01 — a aba "Regras" dentro do módulo.
 *
 * O que estes testes travam:
 *
 * 1. A aba é CAPACIDADE OPCIONAL: hospedeiro que não registra `regras` no
 *    adaptador continua com Lista/Quadro/Agenda e o mesmo atalho 1/2/3. Sem
 *    isso, o Zapp (que ainda não registra) ganharia um botão que abre o vazio.
 * 2. Quem registra vê o 4º botão e, ao abrir, vê a tela de regras — a lista do
 *    time do quadro à vista, que é de onde `regras_tarefa.time_id` sai.
 * 3. Na aba de configuração não entram QuickAdd nem barra de filtros: filtrar
 *    tarefa não quer dizer nada numa lista de regras.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';
import { registrarAdaptadorTarefas, type FonteDeTarefas } from '../../../adapter';
import type { ConfigQuadros } from '../../../hooks/tasks/colunasPorTime';
import type { FonteDeRegras, LinhaRegra } from '../../../adapters/supabaseRegrasTarefa';
import { TasksModule } from '../TasksModule';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }));

const CONFIG: ConfigQuadros = {
  quadros: [
    { id: 'q-pagar', sistema: 'finance', time_id: 'financeiro', nome: 'Contas a Pagar', ativo: true, slug: 'contas-a-pagar', posicao: 0 },
  ],
  colunas: [
    { id: 'c-hoje', quadro_id: 'q-pagar', nome: 'Para pagar hoje', status: 'todo', posicao: 0, limite_cartoes: null, ativo: true },
  ],
};

const REGRA: LinhaRegra = {
  id: 'r1', sistema: 'finance', nome: 'Pagar fornecedor', evento: 'pagamento.solicitado',
  condicao: [], tipo: 'pagar_fornecedor', titulo_modelo: 'Pagar {fornecedor}', descricao_modelo: null,
  time_id: 'financeiro', quadro_id: null, coluna_id: null, responsavel: { tipo: 'fila' },
  sla_horas_uteis: null, prazo_campo: null, checklist_modelo: [], chave_negocio: null,
  conclusao: 'manual', evento_conclusao: null, prioridade: 'medium', campos_travados: [],
  ativa: true, criado_em: '2026-12-20T00:00:00Z', atualizado_em: '2026-12-20T00:00:00Z',
};

function registrar(comRegras: boolean) {
  const fonte: FonteDeTarefas = {
    listar: vi.fn(async () => []),
    listarParaBadge: vi.fn(async () => []),
    inserir: vi.fn(async () => 'novo'),
    atualizar: vi.fn(async () => {}),
    atualizarContando: vi.fn(async () => 1),
    gravarPosicoes: vi.fn(async () => {}),
    assinarMudancas: vi.fn(() => () => {}),
    listarQuadros: vi.fn(async (): Promise<ConfigQuadros> => CONFIG),
  };
  const listarRegras = vi.fn(async () => [REGRA]);
  const regras: FonteDeRegras = {
    listar: listarRegras,
    salvar: vi.fn(async () => ({ ok: true as const, id: 'r1' })),
    remover: vi.fn(async () => ({ ok: true as const, desligada: true })),
    podeConfigurar: vi.fn(async () => true),
  };
  registrarAdaptadorTarefas({
    fonte,
    useUsuarioId: () => 'ana',
    ...(comRegras ? { regras } : {}),
  });
  return { listarRegras };
}

function renderModulo() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <MemoryRouter>
      <TooltipProvider>
        <QueryClientProvider client={qc}>
          <TasksModule />
        </QueryClientProvider>
      </TooltipProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.setItem('tasks-mode', 'list');
  window.history.replaceState(null, '', '/tarefas');
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});
afterEach(() => { cleanup(); localStorage.clear(); });

describe('RG-01 — aba Regras no módulo', () => {
  it('sem a capacidade, os modos continuam sendo três', async () => {
    registrar(false);
    renderModulo();
    const modos = await screen.findByTestId('tasks-mode');
    expect(modos.querySelectorAll('button')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Regras' })).toBeNull();
  });

  it('com a capacidade, o 4º botão abre a lista de regras do time do quadro', async () => {
    const { listarRegras } = registrar(true);
    renderModulo();

    const modos = await screen.findByTestId('tasks-mode');
    expect(modos.querySelectorAll('button')).toHaveLength(4);

    fireEvent.click(screen.getByRole('button', { name: 'Regras' }));

    expect(await screen.findByText('Pagar fornecedor')).toBeTruthy();
    expect(screen.getByTestId('tasks-mode').getAttribute('data-mode')).toBe('regras');
    // O time vem do quadro à vista, não de um filtro qualquer.
    expect(listarRegras).toHaveBeenCalledWith({ timeId: 'financeiro', somenteAtivas: false });
  });

  it('a aba de configuração não mostra QuickAdd nem barra de filtros', async () => {
    registrar(true);
    renderModulo();

    await screen.findByTestId('tasks-capture-row');
    fireEvent.click(screen.getByRole('button', { name: 'Regras' }));

    await screen.findByText('Pagar fornecedor');
    expect(screen.queryByTestId('tasks-capture-row')).toBeNull();
    expect(screen.queryByTestId('tasks-filter-bar-slot')).toBeNull();
  });

  it('modo salvo "regras" cai na Lista quando o hospedeiro não tem a capacidade', async () => {
    localStorage.setItem('tasks-mode', 'regras');
    registrar(false);
    renderModulo();
    expect((await screen.findByTestId('tasks-mode')).getAttribute('data-mode')).toBe('list');
  });
});
