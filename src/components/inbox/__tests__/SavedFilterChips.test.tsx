/**
 * [refazer 1] ponto 1 (t_82388172): os filtros salvos viviam SO dentro do
 * popover "Filtros" — quem nunca abria o painel nem sabia que existiam.
 * `SavedFilterChips` expoe a lista salva como linha de chips rapidos sempre
 * visivel acima da lista (como a linha de chips de etapa).
 *
 * Aqui provo, contra o codigo real (hook mockado, componente real):
 * - os chips aparecem SEM abrir popover nenhum;
 * - clicar reaplica o preset escolhido pelo mesmo `onApply` do menu;
 * - sem filtro salvo, nada e renderizado (sem bloco vazio no layout).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

import { SavedFilterChips } from "../SavedFilterChips";
import type {
  InboxFilterPreset,
  InboxFilterPresetContent,
} from "@/hooks/inbox/useInboxFilterPresets";

const estado = vi.hoisted(() => ({ presets: [] as InboxFilterPreset[] }));

// O componente traz o proprio QueryClientProvider; o hook e mockado para a prova
// ser sobre os chips, nao sobre a rede.
vi.mock("@/hooks/inbox/useInboxFilterPresets", async () => {
  const real = await vi.importActual<typeof import("@/hooks/inbox/useInboxFilterPresets")>(
    "@/hooks/inbox/useInboxFilterPresets",
  );
  return {
    ...real,
    useInboxFilterPresets: () => ({ presets: estado.presets, isLoading: false }),
  };
});

const CONTEUDO_VIP: InboxFilterPresetContent = {
  chipTab: "unread",
  contactType: "individual",
  queueId: "q1",
};

const PRESET_VIP: InboxFilterPreset = {
  id: "f1",
  name: "So VIP",
  filters: CONTEUDO_VIP,
  created_at: "2026-10-09T12:00:00.000Z",
  user_id: "u1",
};

describe("SavedFilterChips — linha de chips rapidos sempre visivel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    estado.presets = [PRESET_VIP];
  });

  it("mostra os filtros salvos SEM abrir popover nenhum", () => {
    render(<SavedFilterChips onApply={vi.fn()} />);
    expect(screen.getByRole("button", { name: /So VIP/ })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Filtros salvos" })).toBeInTheDocument();
  });

  it("clicar no chip reaplica o preset pelo mesmo onApply do menu", () => {
    const onApply = vi.fn();
    render(<SavedFilterChips onApply={onApply} />);
    fireEvent.click(screen.getByRole("button", { name: /So VIP/ }));

    expect(onApply).toHaveBeenCalledTimes(1);
    expect(onApply).toHaveBeenCalledWith(CONTEUDO_VIP);
  });

  it("sem filtro salvo nada renderiza (sem bloco vazio no layout)", () => {
    estado.presets = [];
    const { container } = render(<SavedFilterChips onApply={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole("group", { name: "Filtros salvos" })).not.toBeInTheDocument();
  });
});