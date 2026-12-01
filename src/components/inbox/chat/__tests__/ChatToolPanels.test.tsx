/**
 * IA-144 — estados visuais uniformes nas ferramentas de IA da conversa.
 *
 * O painel (ToolPanel) abre na hora; o carregamento do chunk lazy aparece DENTRO
 * dele como role=status, e um erro do conteúdo cai no SectionErrorBoundary também
 * dentro do dialog, mantendo "Fechar painel" e o Esc disponíveis.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';

vi.mock('@/lib/errorReporter', () => ({ reportClientError: vi.fn() }));

// Chunk que nunca termina de carregar: prova o fallback de carregamento.
vi.mock('../../ObjectionDetector', () => new Promise(() => {}));

vi.mock('../../ConversationSummary', () => ({
  ConversationSummary: () => {
    throw new Error('quebrou o resumo');
  },
}));

vi.mock('../../AIConversationAssistant', () => ({
  AIConversationAssistant: () => {
    throw new Error('quebrou a visão');
  },
}));

vi.mock('../../UniversityHelp', () => ({
  UniversityHelp: () => <p>conteúdo universitários</p>,
}));

import { ChatToolPanels } from '../ChatToolPanels';

type Tool = 'objections' | 'university' | 'aiAssistant' | 'summary';

function renderPainel(activeTool: Tool) {
  return render(
    <ChatToolPanels
      activeTool={activeTool}
      onSetActiveTool={vi.fn()}
      messages={[]}
      contactId="c1"
      contactName="Cliente"
      onSelectSuggestion={vi.fn()}
    />,
  );
}

describe('ChatToolPanels — carregamento e erro dentro do painel (IA-144)', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('enquanto o chunk carrega, o dialog já está aberto e anuncia "Carregando…" em role=status', async () => {
    renderPainel('objections');
    const dialog = screen.getByRole('dialog');
    const status = await within(dialog).findByRole('status');
    expect(status).toHaveTextContent('Carregando…');
    expect(within(dialog).getByRole('button', { name: 'Fechar painel' })).toBeTruthy();
  });

  it('erro no Resumo aparece dentro do dialog com o botão de fechar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderPainel('summary');
    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByText('Erro em "Resumo da Conversa"')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Fechar painel' })).toBeTruthy();
  });

  it('erro na Visão aparece dentro do dialog com o botão de fechar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderPainel('aiAssistant');
    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByText('Erro em "Visão"')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Fechar painel' })).toBeTruthy();
  });

  it('conteúdo carregado substitui o fallback', async () => {
    renderPainel('university');
    const dialog = screen.getByRole('dialog');
    expect(await within(dialog).findByText('conteúdo universitários')).toBeTruthy();
    expect(within(dialog).queryByRole('status')).toBeNull();
  });
});

describe('Legibilidade das ferramentas de IA (IA-144)', () => {
  it('nenhuma fonte de 9px (abaixo do menor token text-3xs) nos arquivos das ferramentas', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const arquivos = [
      'src/components/inbox/UniversityHelp.tsx',
      'src/components/inbox/AIConversationAssistant.tsx',
      'src/components/inbox/ai-tools/HistoryTab.tsx',
      'src/components/inbox/ai-tools/AIResponseCard.tsx',
    ];
    for (const arquivo of arquivos) {
      const fonte = readFileSync(resolve(process.cwd(), arquivo), 'utf8');
      expect(fonte, arquivo).not.toContain('text-[9px]');
    }
  });
});
