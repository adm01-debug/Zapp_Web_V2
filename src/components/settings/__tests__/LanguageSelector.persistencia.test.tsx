import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

// L-16 — a troca de idioma no cabeçalho de Configurações só mudava o cache do
// navegador e o banco repunha o valor antigo no reload. O seletor precisa gravar
// a preferência no código que a coluna `user_settings.language` usa.
const persistirIdioma = vi.fn();
vi.mock('@/hooks/system/useUserSettings', () => ({
  useUserSettings: () => ({ persistirIdioma }),
}));

// O menu do Radix não abre em jsdom (pointer events); o teste foca no clique do item.
vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  DropdownMenuItem: ({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) => (
    <div onClick={onClick}>{children}</div>
  ),
}));

import { LanguageSelector } from '../LanguageSelector';

const item = (idioma: RegExp) => {
  const nos = screen.getAllByText(idioma);
  const no = nos[nos.length - 1];
  if (!no) throw new Error(`item ${idioma} não renderizado`);
  return no;
};

describe('LanguageSelector — persistir o idioma escolhido (L-16)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    persistirIdioma.mockResolvedValue(true);
  });

  it('grava o código localizado que a coluna do banco usa (pt-BR / en-US / es)', () => {
    render(<LanguageSelector />);

    fireEvent.click(item(/Español/));
    expect(persistirIdioma).toHaveBeenLastCalledWith('es');

    fireEvent.click(item(/Português/));
    expect(persistirIdioma).toHaveBeenLastCalledWith('pt-BR');

    fireEvent.click(item(/English/));
    expect(persistirIdioma).toHaveBeenLastCalledWith('en-US');

    expect(persistirIdioma).toHaveBeenCalledTimes(3);
  });
});
