import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

/**
 * X107 — catálogo "Filtros" do construtor de segmentos: busca por nome.
 *
 *   A. a busca filtra pelo rótulo e esconde o resto;
 *   B. ignora acento e maiúscula;
 *   C. sem resultado mostra o vazio e nenhuma categoria;
 *   D. com a busca aplicada, o clique ainda adiciona a condição ao grupo ativo;
 *   E. Ctrl+Z digitado na busca não desfaz a condição do construtor.
 */

vi.mock('@/hooks/talkx/useTalkxAi', () => ({
  useTalkxAi: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('@/hooks/integrations/useTalkXSegments', async () => {
  const real = await vi.importActual<typeof import('@/hooks/integrations/useTalkXSegments')>(
    '@/hooks/integrations/useTalkXSegments',
  );
  return { ...real, useAudienceEstimate: () => ({ data: undefined, isFetching: false }) };
});

import { TalkXSegmentBuilder } from '../TalkXSegmentBuilder';
import { createBuilderState } from '../segmentBuilderReducer';

const INICIAL = createBuilderState({ name: 'Base ativa', description: '', rules: { groups: [{ id: 'g1', match: 'and', rules: [] }], join: 'or' } });

function renderBuilder() {
  return render(<TalkXSegmentBuilder initial={INICIAL} isNew saving={false} onSave={vi.fn()} onCancel={vi.fn()} />);
}

const busca = () => screen.getByRole('searchbox', { name: 'Buscar filtro' });
const buscar = (texto: string) => fireEvent.change(busca(), { target: { value: texto } });

describe('TalkXSegmentBuilder · catálogo de filtros (X107)', () => {
  it('A: buscar "cid" mostra Cidade e esconde Empresa', () => {
    renderBuilder();
    expect(screen.getByRole('button', { name: 'Empresa' })).toBeInTheDocument();
    buscar('cid');
    expect(screen.getByRole('button', { name: 'Cidade' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Empresa' })).not.toBeInTheDocument();
    // Categoria sem resultado some.
    expect(screen.queryByText('LGPD')).not.toBeInTheDocument();
  });

  it('B: ignora acento e maiúscula', () => {
    renderBuilder();
    buscar('ULTIMA');
    expect(screen.getByRole('button', { name: 'Última interação' })).toBeInTheDocument();
    buscar('cadastro');
    expect(screen.getByRole('button', { name: 'Data de cadastro' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Última interação' })).not.toBeInTheDocument();
  });

  it('C: sem resultado mostra "Nenhum filtro encontrado" e nenhuma categoria', () => {
    renderBuilder();
    buscar('zzz');
    expect(screen.getByRole('status')).toHaveTextContent('Nenhum filtro encontrado');
    for (const titulo of ['Básicos', 'Comportamento', 'Comercial', 'LGPD']) {
      expect(screen.queryByText(titulo)).not.toBeInTheDocument();
    }
  });

  it('D: com a busca aplicada, clicar no filtro adiciona a condição ao grupo ativo', () => {
    renderBuilder();
    expect(screen.queryByLabelText('Campo da condição')).not.toBeInTheDocument();
    buscar('cidade');
    fireEvent.click(screen.getByRole('button', { name: 'Cidade' }));
    expect(screen.getAllByLabelText('Campo da condição')).toHaveLength(1);
  });

  it('E: Ctrl+Z com foco na busca não remove a condição recém-adicionada', () => {
    renderBuilder();
    fireEvent.click(screen.getByRole('button', { name: 'Cidade' }));
    expect(screen.getAllByLabelText('Campo da condição')).toHaveLength(1);

    buscar('emp');
    fireEvent.keyDown(busca(), { key: 'z', ctrlKey: true });
    expect(screen.getAllByLabelText('Campo da condição')).toHaveLength(1);

    // Fora da busca o atalho continua desfazendo a condição.
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
    expect(screen.queryByLabelText('Campo da condição')).not.toBeInTheDocument();
  });
});
