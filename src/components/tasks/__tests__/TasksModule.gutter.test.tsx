/**
 * E15: `tasks` é layout:'full' (navigation.service.ts) e o ViewContainer devolve
 * os filhos sem o wrapper `p-[var(--layout-gutter)]`. Sem gutter próprio, o
 * cabeçalho, os KPIs, a toolbar e os modos Lista/Agenda/Quadro encostavam na
 * borda. O módulo agora aplica o gutter na raiz (laterais e topo) e no fim do
 * contêiner rolável de cada modo (para a última linha não colar no rodapé).
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import {
  makeQueryClient,
  makeTaskRow,
  makeWrapper,
  resetSupabaseMock,
  setSelectResult,
} from '@/test/mocks/tarefas';

import { TasksModule } from '@/components/tasks/TasksModule';
import { TooltipProvider } from '@/components/ui/tooltip';

function renderModule() {
  const qc = makeQueryClient();
  const Wrapper = makeWrapper(qc);
  return render(
    <MemoryRouter>
      <TooltipProvider>
        <Wrapper>
          <TasksModule />
        </Wrapper>
      </TooltipProvider>
    </MemoryRouter>,
  );
}

function classes(el: HTMLElement) {
  return el.className.split(/\s+/);
}

describe('TasksModule — gutter interno em layout full (E15)', () => {
  beforeEach(() => {
    cleanup();
    resetSupabaseMock();
    localStorage.clear();
    window.history.replaceState(null, '', '/');
    setSelectResult({ data: [makeTaskRow()], error: null });
  });

  it('a raiz aplica o gutter lateral e de topo (compacto no celular, --layout-gutter a partir de md)', async () => {
    renderModule();
    const raiz = await screen.findByTestId('tasks-module');
    expect(classes(raiz)).toEqual(expect.arrayContaining([
      'px-4',
      'pt-2',
      'md:px-[var(--layout-gutter)]',
      'md:pt-[var(--layout-gutter)]',
    ]));
  });

  it('o contêiner rolável de Lista e de Agenda tem o gutter no fim, dentro do módulo', async () => {
    renderModule();
    await waitFor(() => {
      expect(screen.getByTestId('tasks-mode').getAttribute('data-mode')).toBe('list');
    });
    const conteudoLista = await screen.findByTestId('tasks-mode-content');
    expect(classes(conteudoLista)).toEqual(
      expect.arrayContaining(['overflow-auto', 'pb-4', 'md:pb-[var(--layout-gutter)]']),
    );
    expect(screen.getByTestId('tasks-module').contains(conteudoLista)).toBe(true);

    fireEvent.click(screen.getByText('Agenda'));
    await waitFor(() => {
      expect(screen.getByTestId('tasks-mode').getAttribute('data-mode')).toBe('agenda');
    });
    await waitFor(() => {
      const conteudoAgenda = screen.getByTestId('tasks-mode-content');
      expect(classes(conteudoAgenda)).toEqual(
        expect.arrayContaining(['pb-4', 'md:pb-[var(--layout-gutter)]']),
      );
    });
  });
});
