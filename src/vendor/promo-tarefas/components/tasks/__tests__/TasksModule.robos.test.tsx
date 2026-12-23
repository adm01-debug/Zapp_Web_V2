/**
 * RG-02 — a aba "Robôs" dentro do módulo.
 *
 * O que estes testes travam:
 *
 * 1. A aba é CAPACIDADE OPCIONAL, igual a "Regras": hospedeiro que não registra
 *    `robos` continua com Lista/Quadro/Agenda e os mesmos atalhos.
 * 2. As duas capacidades são independentes — registrar só `robos` dá 4 modos, e
 *    as duas dão 5. O Zapp hoje não registra nenhuma das duas.
 * 3. O robô é do QUADRO à vista (`tarefa_robos.quadro_id`), não do time: é o
 *    quadro que a policy de leitura exige.
 * 4. Na aba de configuração não entram QuickAdd nem barra de filtros.
 * 5. Modo salvo "robos" cai na Lista onde a capacidade não existe, em vez de
 *    deixar o módulo num modo que não desenha nada.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TooltipProvider } from '@/components/ui/tooltip';
import { registrarAdaptadorTarefas, type FonteDeTarefas } from '../../../adapter';
import type { ConfigQuadros } from '../../../hooks/tasks/colunasPorTime';
import type { FonteDeRegras } from '../../../adapters/supabaseRegrasTarefa';
import type { FonteDeRobos, LinhaRobo } from '../../../adapters/supabaseRobosTarefa';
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

const ROBO: LinhaRobo = {
  id: 'b1', sistema: 'finance', quadro_id: 'q-pagar', nome: 'Cobrar parado',
  gatilho: 'prazo_vencido', coluna_id: null, campo: null, evento: null, regra_id: null,
  chave_negocio: null, condicao: [], acoes: [{ acao: 'comentar', texto: 'Parado' }],
  ativo: true, versao: 1, criado_em: '2026-12-20T00:00:00Z', atualizado_em: '2026-12-20T00:00:00Z',
};

function registrar(capacidades: { robos?: boolean; regras?: boolean }) {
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
  const listarRobos = vi.fn(async () => [ROBO]);
  const robos: FonteDeRobos = {
    listar: listarRobos,
    salvar: vi.fn(async () => ({ ok: true as const, id: 'b1' })),
    ligar: vi.fn(async () => ({ ok: true as const, ativo: false })),
    execucoes: vi.fn(async () => []),
    passos: vi.fn(async () => []),
    modelosAviso: vi.fn(async () => []),
    podeConfigurar: vi.fn(async () => true),
  };
  const regras: FonteDeRegras = {
    listar: vi.fn(async () => []),
    salvar: vi.fn(async () => ({ ok: true as const, id: 'r1' })),
    remover: vi.fn(async () => ({ ok: true as const, desligada: true })),
    podeConfigurar: vi.fn(async () => true),
  };
  registrarAdaptadorTarefas({
    fonte,
    useUsuarioId: () => 'ana',
    ...(capacidades.robos ? { robos } : {}),
    ...(capacidades.regras ? { regras } : {}),
  });
  return { listarRobos };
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

describe('RG-02 — aba Robôs no módulo', () => {
  it('sem nenhuma das capacidades, os modos continuam sendo três', async () => {
    registrar({});
    renderModulo();
    const modos = await screen.findByTestId('tasks-mode');
    expect(modos.querySelectorAll('button')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'Robôs' })).toBeNull();
  });

  it('só com robôs, aparece o 4º botão — as capacidades são independentes', async () => {
    registrar({ robos: true });
    renderModulo();
    const modos = await screen.findByTestId('tasks-mode');
    expect(modos.querySelectorAll('button')).toHaveLength(4);
    expect(screen.getByRole('button', { name: 'Robôs' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Regras' })).toBeNull();
  });

  it('com as duas, são cinco modos e Robôs é o último', async () => {
    registrar({ robos: true, regras: true });
    renderModulo();
    const botoes = (await screen.findByTestId('tasks-mode')).querySelectorAll('button');
    expect(botoes).toHaveLength(5);
    expect(botoes[4].textContent).toContain('Robôs');
  });

  it('a aba abre os robôs do quadro à vista, pelo quadro e não pelo time', async () => {
    const { listarRobos } = registrar({ robos: true });
    renderModulo();

    fireEvent.click(await screen.findByRole('button', { name: 'Robôs' }));

    expect(await screen.findByText('Cobrar parado')).toBeTruthy();
    expect(screen.getByTestId('tasks-mode').getAttribute('data-mode')).toBe('robos');
    expect(listarRobos).toHaveBeenCalledWith({ quadroId: 'q-pagar', somenteAtivos: false });
  });

  it('a aba de configuração não mostra QuickAdd nem barra de filtros', async () => {
    registrar({ robos: true });
    renderModulo();

    await screen.findByTestId('tasks-capture-row');
    fireEvent.click(screen.getByRole('button', { name: 'Robôs' }));

    await screen.findByText('Cobrar parado');
    expect(screen.queryByTestId('tasks-capture-row')).toBeNull();
    expect(screen.queryByTestId('tasks-filter-bar-slot')).toBeNull();
  });

  it('modo salvo "robos" cai na Lista quando o hospedeiro não tem a capacidade', async () => {
    localStorage.setItem('tasks-mode', 'robos');
    registrar({});
    renderModulo();
    expect((await screen.findByTestId('tasks-mode')).getAttribute('data-mode')).toBe('list');
  });
});
