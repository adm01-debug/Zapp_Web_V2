import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

const toast = vi.hoisted(() => ({ info: vi.fn(), success: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

import { FilterPresets, type FilterPreset } from '../FilterPresets';

const STORAGE_KEY = 'contact-filter-presets';
const preset = (id: string, filters: FilterPreset['filters']): FilterPreset => ({ id, name: `Preset ${id}`, filters });

function stored(): FilterPreset[] {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') as FilterPreset[];
}

describe('FilterPresets — presets inválidos saem no load (etapas 33 e 83)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('remove preset com tipo extinto ou malformado, regrava e avisa', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([
      preset('ok', { type: 'cliente' }),
      preset('extinto', { type: 'sicoob_gifts' }),
      { id: 'sem-filtros', name: 'x' },
      preset('sem-tipo', { company: 'ACME' }),
    ]));

    render(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{}} />);

    expect(stored().map(p => p.id)).toEqual(['ok', 'sem-tipo']);
    expect(toast.info).toHaveBeenCalledWith('2 filtros salvos inválidos foram removidos');
    expect(screen.getByRole('button', { name: /Filtros Salvos/ })).toHaveTextContent('2');
  });

  it('não regrava nem avisa quando todos os presets são válidos', () => {
    const raw = JSON.stringify([preset('ok', { type: 'all', tag: 'vip' })]);
    localStorage.setItem(STORAGE_KEY, raw);

    render(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{}} />);

    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
    expect(toast.info).not.toHaveBeenCalled();
  });

  it('JSON corrompido não quebra a barra', () => {
    localStorage.setItem(STORAGE_KEY, '{nao-e-json');
    render(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{}} />);
    expect(screen.getByRole('button', { name: /Filtros Salvos/ })).toBeInTheDocument();
  });

  it('aplica o preset salvo ao clicar nele', () => {
    const saved = preset('ok', { type: 'cliente' });
    localStorage.setItem(STORAGE_KEY, JSON.stringify([saved]));
    const onApplyPreset = vi.fn();

    render(<FilterPresets onApplyPreset={onApplyPreset} currentFilters={{}} />);
    fireEvent.click(screen.getByRole('button', { name: /Filtros Salvos/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Preset ok/ }));

    expect(onApplyPreset).toHaveBeenCalledWith(saved);
  });
});

// CT-018 — gestão completa do preset: renomear, atualizar com os filtros atuais e
// definir padrão (aplicado sozinho quando a lista abre).
describe('FilterPresets — renomear, atualizar e padrão (CT-018)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  function abrirAcoes(nome: string) {
    const gatilho = screen.getByRole('button', { name: `Ações do filtro ${nome}` });
    fireEvent.pointerDown(gatilho);
    fireEvent.pointerUp(gatilho);
    fireEvent.click(gatilho);
  }

  it('renomeia sem mexer nos filtros', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([preset('ok', { tag: 'vip' })]));
    render(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{}} />);
    fireEvent.click(screen.getByRole('button', { name: /Filtros Salvos/ }));

    abrirAcoes('Preset ok');
    fireEvent.click(screen.getByRole('menuitem', { name: /Renomear/ }));

    const campo = screen.getByLabelText('Novo nome do filtro Preset ok');
    fireEvent.change(campo, { target: { value: '  VIP quente  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar novo nome' }));

    expect(stored()[0]).toMatchObject({ id: 'ok', name: 'VIP quente', filters: { tag: 'vip' } });
    expect(toast.success).toHaveBeenCalledWith('Filtro renomeado para "VIP quente"');
  });

  it('renomear para vazio não apaga o nome antigo', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([preset('ok', { tag: 'vip' })]));
    render(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{}} />);
    fireEvent.click(screen.getByRole('button', { name: /Filtros Salvos/ }));

    abrirAcoes('Preset ok');
    fireEvent.click(screen.getByRole('menuitem', { name: /Renomear/ }));
    fireEvent.change(screen.getByLabelText('Novo nome do filtro Preset ok'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar novo nome' }));

    expect(stored()[0].name).toBe('Preset ok');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('atualiza os filtros do preset com os que estão aplicados agora', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([preset('ok', { tag: 'vip' })]));
    render(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{ company: 'ACME', tag: 'novo' }} />);
    fireEvent.click(screen.getByRole('button', { name: /Filtros Salvos/ }));

    abrirAcoes('Preset ok');
    fireEvent.click(screen.getByRole('menuitem', { name: /Atualizar com filtros atuais/ }));

    expect(stored()[0]).toMatchObject({ id: 'ok', name: 'Preset ok', filters: { company: 'ACME', tag: 'novo' } });
  });

  it('sem filtro ativo a opção de atualizar fica desabilitada', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([preset('ok', { tag: 'vip' })]));
    render(<FilterPresets onApplyPreset={vi.fn()} currentFilters={{ type: 'all' }} />);
    fireEvent.click(screen.getByRole('button', { name: /Filtros Salvos/ }));

    abrirAcoes('Preset ok');
    expect(screen.getByRole('menuitem', { name: /Atualizar com filtros atuais/ })).toHaveAttribute('data-disabled');
  });

  it('define um único padrão e o aplica ao abrir a lista', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([
      preset('a', { tag: 'vip' }),
      preset('b', { company: 'ACME' }),
    ]));
    const onApplyPreset = vi.fn();
    render(<FilterPresets onApplyPreset={onApplyPreset} currentFilters={{}} />);
    fireEvent.click(screen.getByRole('button', { name: /Filtros Salvos/ }));

    abrirAcoes('Preset a');
    fireEvent.click(screen.getByRole('menuitem', { name: /Definir como padrão/ }));
    abrirAcoes('Preset b');
    fireEvent.click(screen.getByRole('menuitem', { name: /Definir como padrão/ }));

    // só o último marcado continua padrão
    expect(stored().map(p => [p.id, p.isDefault === true])).toEqual([['a', false], ['b', true]]);
  });

  it('preset já marcado como padrão é aplicado sem clique', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([{ ...preset('a', { tag: 'vip' }), isDefault: true }]));
    const onApplyPreset = vi.fn();
    render(<FilterPresets onApplyPreset={onApplyPreset} currentFilters={{}} />);

    expect(onApplyPreset).toHaveBeenCalledWith(expect.objectContaining({ id: 'a', isDefault: true }));
  });
});
