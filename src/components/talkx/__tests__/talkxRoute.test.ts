import { describe, expect, it } from 'vitest';
import {
  formatTalkXOpenRoute,
  formatTalkXTabRoute,
  goTab,
  parseTalkXRoute,
  parseTalkXWizardRoute,
  parseTalkXScreenRoute,
  formatTalkXRoute,
  replaceTalkXRoute,
  replaceTalkXOpenRouteCleanup,
  screenForStatus,
  TALKX_PAUSED_TABS,
  formatTalkXPausedTabRoute,
  parseTalkXPausedTabRoute,
  replaceTalkXPausedTabRoute,
  type TalkXRoute,
} from '@/components/talkx/talkxRoute';

describe('Talk X route contract (X052)', () => {
  it('sem parâmetros abre a Visão geral e não normaliza nada', () => {
    const parsed = parseTalkXRoute('');
    expect(parsed.tab).toBe('overview');
    expect(parsed.sub).toBeUndefined();
    expect(parsed.needsNormalization).toBe(false);
  });

  it('lê a aba e a sub-visão gravadas', () => {
    const parsed = parseTalkXRoute('?view=talkx&tab=analytics&sub=configuracoes');
    expect(parsed.tab).toBe('analytics');
    expect(parsed.sub).toBe('configuracoes');
    expect(parsed.needsNormalization).toBe(false);
  });

  // X145: o Monitor passou a ser aba; o endereço antigo (?screen=monitor sem tab)
  // continua abrindo o Monitor em vez de cair na Visão geral.
  it('tab=monitor é aba conhecida e não pede normalização', () => {
    const parsed = parseTalkXRoute('?view=talkx&tab=monitor&campaign=c9');
    expect(parsed.tab).toBe('monitor');
    expect(parsed.campaign).toBe('c9');
    expect(parsed.needsNormalization).toBe(false);
  });

  it('?screen=monitor sem tab abre a aba Monitor (link antigo)', () => {
    const parsed = parseTalkXRoute('?view=talkx&campaign=c9&screen=monitor');
    expect(parsed.tab).toBe('monitor');
    expect(parsed.needsNormalization).toBe(false);
  });

  it('tab explícito vence o screen=monitor antigo', () => {
    const parsed = parseTalkXRoute('?view=talkx&tab=analytics&campaign=c9&screen=monitor');
    expect(parsed.tab).toBe('analytics');
  });
  it('tab=campaigns é alias de overview', () => {
    const parsed = parseTalkXRoute('?view=talkx&tab=campaigns');
    expect(parsed.tab).toBe('overview');
    expect(parsed.needsNormalization).toBe(false);
  });

  it('aba duplicada ou desconhecida não escolhe aba por conta própria', () => {
    const duplicated = parseTalkXRoute('?view=talkx&tab=analytics&tab=suppression');
    expect(duplicated.tab).toBe('overview');
    expect(duplicated.needsNormalization).toBe(true);

    const unknown = parseTalkXRoute('?view=talkx&tab=campanhas');
    expect(unknown.tab).toBe('overview');
    expect(unknown.needsNormalization).toBe(true);
  });

  it('sub duplicado ou vazio é rejeitado', () => {
    const duplicated = parseTalkXRoute('?view=talkx&tab=analytics&sub=a&sub=b');
    expect(duplicated.sub).toBeUndefined();
    expect(duplicated.needsNormalization).toBe(true);

    const empty = parseTalkXRoute('?view=talkx&tab=analytics&sub=');
    expect(empty.sub).toBeUndefined();
    expect(empty.needsNormalization).toBe(true);
  });

  it('lê o item aberto da URL e rejeita o duplicado', () => {
    expect(parseTalkXRoute('?view=talkx&campaign=c1').campaign).toBe('c1');
    expect(parseTalkXRoute('?view=talkx&segment=s1').segment).toBe('s1');
    expect(parseTalkXRoute('?view=talkx&template=t1').template).toBe('t1');

    const duplicated = parseTalkXRoute('?view=talkx&campaign=c1&campaign=c2');
    expect(duplicated.campaign).toBeUndefined();
    expect(duplicated.needsNormalization).toBe(true);

    const empty = parseTalkXRoute('?view=talkx&segment=');
    expect(empty.segment).toBeUndefined();
    expect(empty.needsNormalization).toBe(true);
  });

  it('mantém os parâmetros do wizard com um dono só', () => {
    expect(parseTalkXRoute('?view=talkx&wizard=draft_1&step=2').wizard).toEqual({
      route: { campaignId: 'draft_1', step: 2 },
      needsNormalization: false,
    });
    // O sinal do wizard é dele: um `step` duplicado não vira normalização do parser de aba.
    expect(parseTalkXRoute('?view=talkx&wizard=draft_1&step=1&step=2')).toEqual(
      expect.objectContaining({
        tab: 'overview',
        needsNormalization: false,
        wizard: { route: null, needsNormalization: true },
      }),
    );
    expect(parseTalkXWizardRoute('?view=talkx&wizard=one&wizard=two&step=1')).toEqual({
      route: null,
      needsNormalization: true,
    });
  });

  it('escreve a aba canônica e limpa a sub-visão que não acompanha', () => {
    const source = new URL('https://zapp.example/?view=talkx&tab=campaigns&sub=configuracoes#aba');
    expect(formatTalkXTabRoute(source, { tab: 'overview' })).toBe('/?view=talkx&tab=overview#aba');
    expect(formatTalkXTabRoute(source, { tab: 'analytics', sub: 'configuracoes' })).toBe(
      '/?view=talkx&tab=analytics&sub=configuracoes#aba',
    );
  });

  it('goTab grava a aba canônica mesmo recebendo o alias', () => {
    window.history.replaceState(null, '', '/?view=talkx');

    goTab('campaigns');
    expect(new URLSearchParams(window.location.search).get('tab')).toBe('overview');

    goTab('analytics', 'configuracoes');
    expect(new URLSearchParams(window.location.search).get('sub')).toBe('configuracoes');
  });

  it('escreve um item aberto por vez e sabe limpá-lo', () => {
    const source = new URL('https://zapp.example/?view=talkx&tab=segments&segment=s1');
    expect(formatTalkXOpenRoute(source, { kind: 'campaign', id: 'c9' })).toBe(
      '/?view=talkx&tab=segments&campaign=c9',
    );
    expect(formatTalkXOpenRoute(source, null)).toBe('/?view=talkx&tab=segments');
  });

  it('aponta só o item aberto malformado, para a tela reescrever sem tocar no resto', () => {
    expect(parseTalkXRoute('?view=talkx&segment=').malformedOpen).toEqual(['segment']);
    expect(parseTalkXRoute('?view=talkx&template=').malformedOpen).toEqual(['template']);
    expect(parseTalkXRoute('?view=talkx&campaign=c1&campaign=c2').malformedOpen).toEqual(['campaign']);
    // O válido convive com o malformado: só o malformado é apontado.
    expect(parseTalkXRoute('?view=talkx&campaign=c1&segment=').malformedOpen).toEqual(['segment']);
    // Endereço íntegro não pede normalização nenhuma.
    expect(parseTalkXRoute('?view=talkx&campaign=c1&segment=s1').malformedOpen).toEqual([]);
  });

  it('replaceTalkXOpenRouteCleanup tira só o parâmetro malformado, sem entrada nova', () => {
    window.history.replaceState(null, '', '/talkx?view=talkx&campaign=c1&segment=&tab=segments');
    const antes = window.history.length;

    replaceTalkXOpenRouteCleanup(['segment']);

    const params = new URLSearchParams(window.location.search);
    expect(params.has('segment')).toBe(false);
    expect(params.get('campaign')).toBe('c1');
    expect(params.get('tab')).toBe('segments');
    expect(window.history.length).toBe(antes);
  });
});

describe('Talk X screen routing (TL-152)', () => {
  it('sem parâmetros de tela retorna rota nula', () => {
    const parsed = parseTalkXScreenRoute('');
    expect(parsed.route).toBeNull();
    expect(parsed.needsNormalization).toBe(false);
  });

  it('lê campaign e screen válidos', () => {
    const parsed = parseTalkXScreenRoute('?campaign=cmp_1&screen=monitor');
    expect(parsed.route).toEqual({ campaignId: 'cmp_1', screen: 'monitor' });
    expect(parsed.needsNormalization).toBe(false);
  });

  it('screen omitido significa que a situação decide', () => {
    const parsed = parseTalkXScreenRoute('?campaign=cmp_1');
    expect(parsed.route).toEqual({ campaignId: 'cmp_1' });
    expect(parsed.needsNormalization).toBe(false);
  });

  it('campaign duplicado ou vazio é normalização', () => {
    const duplicated = parseTalkXScreenRoute('?campaign=cmp_1&campaign=cmp_2');
    expect(duplicated.route).toBeNull();
    expect(duplicated.needsNormalization).toBe(true);

    const empty = parseTalkXScreenRoute('?campaign=');
    expect(empty.route).toBeNull();
    expect(empty.needsNormalization).toBe(true);
  });

  it('screen desconhecido é normalização (não abre campanha)', () => {
    const unknown = parseTalkXScreenRoute('?campaign=cmp_1&screen=invalid');
    expect(unknown.route).toBeNull();
    expect(unknown.needsNormalization).toBe(true);
  });

  it('?screen=report abre o relatório (tela 14, X163)', () => {
    const report = parseTalkXScreenRoute('?campaign=cmp_1&screen=report');
    expect(report.route).toEqual({ campaignId: 'cmp_1', screen: 'report' });
    expect(report.needsNormalization).toBe(false);
  });

  it('campaign malformado é normalização', () => {
    const malformed = parseTalkXScreenRoute('?campaign=!@#&screen=monitor');
    expect(malformed.route).toBeNull();
    expect(malformed.needsNormalization).toBe(true);
  });

  it('?screen=help não conta como normalização', () => {
    const help = parseTalkXScreenRoute('?screen=help');
    expect(help.route).toBeNull();
    expect(help.needsNormalization).toBe(false);
  });

  it('formatTalkXRoute escreve campaign e screen', () => {
    const source = new URL('https://zapp.example/talkx');
    expect(formatTalkXRoute(source, { campaignId: 'cmp_1', screen: 'monitor' })).toBe(
      '/talkx?campaign=cmp_1&screen=monitor',
    );
  });

  it('formatTalkXRoute limpa screen quando não informado', () => {
    const source = new URL('https://zapp.example/talkx?campaign=cmp_1&screen=monitor');
    expect(formatTalkXRoute(source, { campaignId: 'cmp_1' })).toBe(
      '/talkx?campaign=cmp_1',
    );
  });

  it('formatTalkXRoute limpa tudo quando rota é null', () => {
    const source = new URL('https://zapp.example/talkx?campaign=cmp_1&screen=monitor');
    expect(formatTalkXRoute(source, null)).toBe('/talkx');
  });

  it('replaceTalkXRoute escreve a rota canônica', () => {
    window.history.replaceState(null, '', '/talkx?campaign=cmp_1&screen=monitor');
    replaceTalkXRoute({ campaignId: 'cmp_1', screen: 'monitor' });
    expect(window.location.search).toBe('?campaign=cmp_1&screen=monitor');
  });

  it('screenForStatus mapeia situações às telas corretas', () => {
    expect(screenForStatus('draft')).toBe('wizard');
    expect(screenForStatus('scheduled')).toBe('scheduled');
    expect(screenForStatus('sending')).toBe('running');
    expect(screenForStatus('paused')).toBe('paused');
    expect(screenForStatus('completed')).toBe('report');
    expect(screenForStatus('cancelled')).toBe('monitor');
    expect(screenForStatus(null)).toBe('monitor');
    expect(screenForStatus(undefined)).toBe('monitor');
    expect(screenForStatus('unknown')).toBe('monitor');
  });
});

describe('Talk X abas da Tela 13 (X157)', () => {
  it('sem ptab abre a Visão Geral e não normaliza nada', () => {
    expect(parseTalkXPausedTabRoute('')).toEqual({ tab: 'visao-geral', needsNormalization: false });
  });

  it('lê cada uma das 8 abas, na ordem do kit', () => {
    expect(TALKX_PAUSED_TABS).toEqual([
      'visao-geral', 'segmentos', 'destinatarios', 'mensagens',
      'agendamentos', 'analises', 'historico', 'configuracoes',
    ]);
    for (const aba of TALKX_PAUSED_TABS) {
      expect(parseTalkXPausedTabRoute(`?ptab=${aba}`)).toEqual({ tab: aba, needsNormalization: false });
    }
  });

  it('aba desconhecida ou duplicada cai na Visão Geral e pede normalização', () => {
    expect(parseTalkXPausedTabRoute('?ptab=resumo-do-dia')).toEqual({ tab: 'visao-geral', needsNormalization: true });
    expect(parseTalkXPausedTabRoute('?ptab=historico&ptab=configuracoes')).toEqual({ tab: 'visao-geral', needsNormalization: true });
  });

  it('format escreve ptab e omite a aba canônica', () => {
    const source = new URL('https://zapp.example/talkx?campaign=cmp_1&screen=paused');
    expect(formatTalkXPausedTabRoute(source, 'historico')).toBe('/talkx?campaign=cmp_1&screen=paused&ptab=historico');
    expect(formatTalkXPausedTabRoute(source, 'visao-geral')).toBe('/talkx?campaign=cmp_1&screen=paused');
  });

  it('replace grava a aba sem perder a campanha aberta', () => {
    window.history.replaceState(null, '', '/talkx?campaign=cmp_1&screen=paused&ptab=historico');
    replaceTalkXPausedTabRoute('agendamentos');
    expect(window.location.search).toBe('?campaign=cmp_1&screen=paused&ptab=agendamentos');
    replaceTalkXPausedTabRoute('visao-geral');
    expect(window.location.search).toBe('?campaign=cmp_1&screen=paused');
  });
});
