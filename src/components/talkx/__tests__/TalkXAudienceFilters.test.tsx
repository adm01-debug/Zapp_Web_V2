/**
 * X126 — a trilha "Filtros de audiência" do passo 1 (mock 08) com os controles
 * lendo o catálogo de filtros dos segmentos.
 *
 * O controle de Tags saiu da trilha (12/10/2026): a função de tags de contato
 * não existe mais no sistema, então nenhum filtro de público oferece tag.
 *
 * Antes: só Empresa e Tag, de escolha única, e os dois SUMIAM quando não havia
 * valor na base (`TalkXContactSelector:137-158`); Status, Estágio no funil,
 * Vendedor, RFM e Localização não existiam.
 *
 * Este teste monta o componente REAL com o estado real das regras (o mesmo
 * contrato que o wizard passa: `rules` + `onChange`) e confere a regra que cada
 * escolha do usuário produz em `audience_filters` — o JSON do motor dos
 * segmentos. O caso do filtro sem coluna no motor cobre o A9: continua na tela,
 * desabilitado com "sem dados ainda", em vez de sumir.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { emptyRules, RULE_FIELDS, type SegmentRule, type SegmentRules } from '@/hooks/integrations/useTalkXSegments';
import { TalkXAudienceFilters, type AudienceFilterOptions } from '../TalkXAudienceFilters';

// O gatilho do Select (Radix) chama `hasPointerCapture` no pointerdown que o abre
// (o jsdom não implementa captura de ponteiro).
beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
});

const VENDEDOR_ID = '3f8d2c90-9a5b-4f1e-9b4a-1c2d3e4f5a6b';

const OPCOES: AudienceFilterOptions = {
  companies: ['Acme Brindes'],
  sellers: [{ id: VENDEDOR_ID, name: 'Ana Souza' }],
};

/** Regras que o componente entregou ao consumidor (o que vai para `audience_filters`). */
const enviadas: SegmentRules[] = [];
const limpezasExtras = vi.fn();

function ultimasRegras(): SegmentRules {
  return enviadas[enviadas.length - 1];
}

function Harness({ options = OPCOES, inicial }: { options?: AudienceFilterOptions; inicial?: SegmentRules }) {
  const [rules, setRules] = useState<SegmentRules>(() => inicial ?? emptyRules());
  const aplicar = (next: SegmentRules) => { enviadas.push(next); setRules(next); };
  return <TalkXAudienceFilters rules={rules} onChange={aplicar} options={options} onClear={limpezasExtras} />;
}

/** Abre um Select do Radix pelo evento do usuário e escolhe a opção. */
function escolher(label: string, opcao: string) {
  fireEvent.pointerDown(screen.getByRole('combobox', { name: label }), {
    button: 0, ctrlKey: false, pointerType: 'mouse',
  });
  fireEvent.click(screen.getByRole('option', { name: opcao }));
}

function regrasDoCampo(field: string) {
  return ultimasRegras().groups.flatMap((group) => group.rules).filter((rule) => rule.field === field);
}

function textoDaRegra(field: string) {
  return regrasDoCampo(field).map((rule) => `${rule.field} ${rule.op} ${rule.value}`);
}

/** Regras de cada grupo, como texto, na última entrega ao consumidor. */
function textoPorGrupo() {
  return ultimasRegras().groups.map((group) => group.rules.map((rule) => `${rule.field} ${rule.op} ${rule.value}`));
}

let seq = 0;
const regra = (field: SegmentRule['field'], op: SegmentRule['op'], value: string): SegmentRule => ({
  id: `r${++seq}`, field, op, value,
});

beforeEach(() => {
  enviadas.length = 0;
  limpezasExtras.mockClear();
});

describe('X126 · os filtros de audiência (mock 08)', () => {
  it('na ordem do mock: Status do contato, Empresa, Estágio no funil, Vendedor, RFM, Localização', () => {
    const { container } = render(<Harness />);

    const ordem = Array.from(container.querySelectorAll('[data-talkx-filter]'))
      .map((elemento) => elemento.getAttribute('data-talkx-filter'));
    expect(ordem).toEqual(['contact_status', 'company', 'funnel_stage', 'seller', 'rfm', 'location']);
  });

  it('não oferece mais filtro de Tag: nenhum controle, nenhum checkbox e nenhum texto de tag', () => {
    // Mesmo um rascunho antigo com regra de tag não a transforma em controle:
    // a tag não tem mais nenhum controle na trilha de público.
    const inicial: SegmentRules = {
      groups: [{ id: 'g1', match: 'and', rules: [regra('tags', 'contains', 'VIP')] }],
    };
    render(<Harness inicial={inicial} />);

    expect(screen.queryByRole('group', { name: 'Tags' })).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button', { name: /Tag/i })).toBeNull();
    expect(screen.queryByText(/Tags · contém/)).toBeNull();
  });

  it('Status do contato usa a entrada do catálogo (`conversation_status`) com as opções canônicas', () => {
    const opcoesDoCatalogo = RULE_FIELDS.find((field) => field.value === 'conversation_status')?.options ?? [];
    expect(opcoesDoCatalogo.length).toBeGreaterThan(0);

    render(<Harness />);
    escolher('Status do contato', opcoesDoCatalogo[0]);

    expect(textoDaRegra('conversation_status')).toEqual([`conversation_status eq ${opcoesDoCatalogo[0]}`]);
  });

  it('Empresa escolhida vira a regra "company é igual a"', () => {
    render(<Harness />);
    escolher('Empresa', 'Acme Brindes');

    expect(textoDaRegra('company')).toEqual(['company eq Acme Brindes']);
  });

  it('Vendedor escolhido vira a regra "assigned_to é igual a" com o id do perfil', () => {
    render(<Harness />);
    escolher('Vendedor', 'Ana Souza');

    expect(textoDaRegra('assigned_to')).toEqual([`assigned_to eq ${VENDEDOR_ID}`]);
  });

  it('Localização (UF e cidade) vira uma regra de UF e uma de cidade', () => {
    render(<Harness />);
    fireEvent.change(screen.getByRole('textbox', { name: 'UF' }), { target: { value: 'SP' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Cidade' }), { target: { value: 'Campinas' } });

    expect(textoDaRegra('state')).toEqual(['state eq SP']);
    expect(textoDaRegra('city')).toEqual(['city eq Campinas']);
  });

  it('"Limpar filtros" zera as regras (e pede as limpezas extras do consumidor)', () => {
    render(<Harness />);
    escolher('Empresa', 'Acme Brindes');
    fireEvent.change(screen.getByRole('textbox', { name: 'Cidade' }), { target: { value: 'Campinas' } });
    expect(regrasDoCampo('company')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    expect(ultimasRegras().groups.flatMap((group) => group.rules)).toEqual([]);
    expect(limpezasExtras).toHaveBeenCalledTimes(1);
  });

  // X126 (06/12/2026): os dois campos entraram no motor pela migration
  // `20261206210000` (projeção X037/X040), então deixam de ser "sem dados ainda".
  it('Estágio no funil e RFM escrevem regra nos campos da projeção', () => {
    render(<Harness />);

    fireEvent.change(screen.getByRole('textbox', { name: 'Estágio no funil' }), { target: { value: 'negociacao' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'RFM' }), { target: { value: 'campeao' } });

    expect(textoDaRegra('relationship_stage')).toEqual(['relationship_stage eq negociacao']);
    expect(textoDaRegra('rfm_segment')).toEqual(['rfm_segment eq campeao']);
    expect(screen.queryByRole('button', { name: 'sem dados ainda' })).toBeNull();
  });

  it('"Limpar filtros" apaga também as regras de estágio e RFM', () => {
    render(<Harness />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Estágio no funil' }), { target: { value: 'negociacao' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'RFM' }), { target: { value: 'campeao' } });

    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    expect(regrasDoCampo('relationship_stage')).toEqual([]);
    expect(regrasDoCampo('rfm_segment')).toEqual([]);
  });

  it('filtro sem dado na base aparece desabilitado com "sem dados ainda", em vez de sumir', () => {
    render(<Harness options={{ companies: [], sellers: [] }} />);

    // Os 6 controles continuam na tela...
    expect(screen.getByRole('group', { name: 'Empresa' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Vendedor' })).toBeTruthy();

    // ...e os que dependem de dado da base ficam desabilitados, não somem.
    // X126: estágio e RFM passaram a ter controle próprio, então sobram 2 desabilitados
    // (Empresa e Vendedor, que dependem da base carregada).
    const desabilitados = screen.getAllByRole('button', { name: 'sem dados ainda' }) as HTMLButtonElement[];
    expect(desabilitados).toHaveLength(2);
    expect(desabilitados.every((botao) => botao.disabled)).toBe(true);
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('"Limpar filtros" fica desabilitado sem filtro ativo', () => {
    render(<Harness />);
    expect((screen.getByRole('button', { name: 'Limpar filtros' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('X126 · regras que os controles não mostram (recusa de 09/10)', () => {
  it('rascunho com regra date/number, outro operador e 2º grupo: tudo aparece em "Outras regras" e sai uma a uma', () => {
    const inicial: SegmentRules = {
      groups: [
        {
          id: 'g1', match: 'and', rules: [
            regra('tags', 'contains', 'VIP'),
            regra('updated_at', 'in_last_days', '30'),
            regra('lead_score', 'gt', '50'),
            regra('company', 'contains', 'acme'),
          ],
        },
        { id: 'g2', match: 'or', rules: [regra('state', 'eq', 'RJ'), regra('city', 'eq', 'Niterói')] },
      ],
    };
    render(<Harness inicial={inicial} />);

    // ...e as que ele não mostra ficam à vista, com o grupo e o E/OU de cada um.
    const outras = within(screen.getByRole('group', { name: 'Outras regras' }));
    expect(outras.getByText('Grupo 1 (o dos filtros acima) · todas as regras (E)')).toBeTruthy();
    expect(outras.getByText('Grupo 2 · qualquer regra (OU)')).toBeTruthy();
    expect(outras.getByText('Última interação · nos últimos (dias) · 30')).toBeTruthy();
    expect(outras.getByText('Lead score · maior que · 50')).toBeTruthy();
    expect(outras.getByText('Empresa · contém · acme')).toBeTruthy();
    expect(outras.getByText('UF · é igual a · RJ')).toBeTruthy();
    expect(outras.getByText('Cidade · é igual a · Niterói')).toBeTruthy();
    expect(outras.queryByText(/Tags · contém · VIP/)).toBeNull();

    // Remover uma tira só ela; as outras seguem como estavam.
    fireEvent.click(outras.getByRole('button', { name: 'Remover regra Última interação · nos últimos (dias) · 30' }));
    expect(textoPorGrupo()).toEqual([
      ['tags contains VIP', 'lead_score gt 50', 'company contains acme'],
      ['state eq RJ', 'city eq Niterói'],
    ]);

    // Esvaziar o 2º grupo tira o grupo junto.
    fireEvent.click(screen.getByRole('button', { name: 'Remover regra UF · é igual a · RJ' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remover regra Cidade · é igual a · Niterói' }));
    expect(textoPorGrupo()).toEqual([['tags contains VIP', 'lead_score gt 50', 'company contains acme']]);
  });

  it('1º grupo combinado por OU fica à vista mesmo quando todas as regras são dos controles', () => {
    render(<Harness inicial={{ groups: [{ id: 'g1', match: 'or', rules: [regra('state', 'eq', 'SP'), regra('city', 'eq', 'Campinas')] }] }} />);

    const outras = within(screen.getByRole('group', { name: 'Outras regras' }));
    expect(outras.getByText('Grupo 1 (o dos filtros acima) · qualquer regra (OU)')).toBeTruthy();
  });

  it('sem regra fora dos controles, "Outras regras" não aparece', () => {
    render(<Harness inicial={{ groups: [{ id: 'g1', match: 'and', rules: [regra('tags', 'contains', 'VIP')] }] }} />);
    expect(screen.queryByRole('group', { name: 'Outras regras' })).toBeNull();
  });

  it('UF e Cidade: o valor gravado sai normalizado ("sp" → "SP", sem espaço nas pontas)', () => {
    render(<Harness />);
    fireEvent.change(screen.getByRole('textbox', { name: 'UF' }), { target: { value: 'sp' } });
    expect(textoDaRegra('state')).toEqual(['state eq SP']);

    fireEvent.change(screen.getByRole('textbox', { name: 'UF' }), { target: { value: ' rj ' } });
    expect(textoDaRegra('state')).toEqual(['state eq RJ']);

    fireEvent.change(screen.getByRole('textbox', { name: 'Cidade' }), { target: { value: '  Campinas  ' } });
    expect(textoDaRegra('city')).toEqual(['city eq Campinas']);

    // O espaço entre palavras não some enquanto a pessoa digita.
    fireEvent.change(screen.getByRole('textbox', { name: 'Cidade' }), { target: { value: 'São ' } });
    expect((screen.getByRole('textbox', { name: 'Cidade' }) as HTMLInputElement).value).toBe('São ');
    expect(textoDaRegra('city')).toEqual(['city eq São']);
    fireEvent.change(screen.getByRole('textbox', { name: 'Cidade' }), { target: { value: 'São Paulo' } });
    expect(textoDaRegra('city')).toEqual(['city eq São Paulo']);

    // Só espaço = sem filtro.
    fireEvent.change(screen.getByRole('textbox', { name: 'Cidade' }), { target: { value: '   ' } });
    expect(textoDaRegra('city')).toEqual([]);
  });

  it('o controle lê e grava o MESMO grupo: valor do 2º grupo não aparece no controle e não é apagado por ele', () => {
    const inicial: SegmentRules = {
      groups: [
        { id: 'g1', match: 'and', rules: [] },
        { id: 'g2', match: 'and', rules: [regra('state', 'eq', 'RJ'), regra('lead_score', 'gt', '50')] },
      ],
    };
    render(<Harness inicial={inicial} />);

    // O controle mostra só o que ele consegue trocar/limpar (1º grupo)...
    expect((screen.getByRole('textbox', { name: 'UF' }) as HTMLInputElement).value).toBe('');
    // ...e o valor do 2º grupo fica em "Outras regras".
    const outras = within(screen.getByRole('group', { name: 'Outras regras' }));
    expect(outras.getByText('UF · é igual a · RJ')).toBeTruthy();
    expect(outras.getByText('Lead score · maior que · 50')).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: 'UF' }), { target: { value: 'SP' } });
    expect(textoPorGrupo()).toEqual([
      ['state eq SP'],
      ['state eq RJ', 'lead_score gt 50'],
    ]);

    // Limpar o controle tira a regra dele, sem tocar no 2º grupo.
    fireEvent.change(screen.getByRole('textbox', { name: 'UF' }), { target: { value: '' } });
    expect(textoPorGrupo()).toEqual([[], ['state eq RJ', 'lead_score gt 50']]);
  });

  it('trocar a Empresa no controle preserva a regra salva com outro operador ("contém")', () => {
    render(<Harness inicial={{ groups: [{ id: 'g1', match: 'and', rules: [regra('company', 'contains', 'acme')] }] }} />);

    escolher('Empresa', 'Acme Brindes');

    // A regra "contém" fica com o operador salvo (não vira "eq" calada) e segue à vista.
    expect(textoDaRegra('company')).toEqual(['company contains acme', 'company eq Acme Brindes']);
    expect(within(screen.getByRole('group', { name: 'Outras regras' })).getByText('Empresa · contém · acme')).toBeTruthy();

    // Voltar o controle para "Todos" tira só a regra dele.
    escolher('Empresa', 'Todos');
    expect(textoDaRegra('company')).toEqual(['company contains acme']);
  });

  it('valor gravado que não está nas opções da base continua visível no controle', () => {
    render(<Harness inicial={{ groups: [{ id: 'g1', match: 'and', rules: [regra('company', 'eq', 'Antiga Ltda')] }] }} />);
    expect(screen.getByRole('combobox', { name: 'Empresa' }).textContent).toContain('Antiga Ltda');
  });
});
