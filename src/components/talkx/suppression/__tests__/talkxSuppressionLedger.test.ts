import { describe, expect, it } from 'vitest';
import {
  LEDGER_VAZIO,
  detalheDaLinha,
  mapSuppressionLedger,
  nomeDaLinha,
  resumoDoRecorte,
  tomDoMotivo,
  type LedgerRow,
} from '../talkxSuppressionLedger';

function linha(extra: Partial<LedgerRow> = {}): LedgerRow {
  return {
    id: 'sup-1',
    contactId: null,
    contactName: null,
    contactEmail: null,
    contactAvatar: null,
    phone: null,
    origin: null,
    reasonCode: null,
    reasonLabel: null,
    reasonTone: 'muted',
    reason: null,
    campaignId: null,
    campaignName: null,
    createdAt: null,
    expiresAt: null,
    removedAt: null,
    status: 'suprimido',
    ...extra,
  };
}

describe('mapSuppressionLedger', () => {
  it('converte o jsonb da RPC no formato da tela', () => {
    const payload = mapSuppressionLedger({
      total: 7,
      rows: [
        {
          id: 'sup-1',
          contact_id: 'c-1',
          contact_name: 'Ana',
          phone: '5511999999999',
          origin: 'optout',
          reason_code: 'pediu_parar',
          reason_label: 'Pediu para parar',
          reason_tone: 'destructive',
          reason: 'Pediu para parar',
          campaign_id: 'camp-1',
          campaign_name: 'Black Friday',
          created_at: '2026-01-02T03:04:05Z',
          removed_at: '2026-02-01T00:00:00Z',
          status: 'removido',
        },
      ],
    });

    expect(payload.total).toBe(7);
    expect(payload.rows).toHaveLength(1);
    expect(payload.rows[0]).toMatchObject({
      id: 'sup-1',
      contactName: 'Ana',
      campaignName: 'Black Friday',
      reasonTone: 'danger',
      status: 'removido',
    });
  });

  it('descarta linha sem id e aceita total em texto', () => {
    const payload = mapSuppressionLedger({ total: '3', rows: [{ contact_name: 'Sem id' }, { id: 'ok' }] });
    expect(payload.total).toBe(3);
    expect(payload.rows.map((r) => r.id)).toEqual(['ok']);
  });

  it('resposta fora do formato vira lista vazia', () => {
    expect(mapSuppressionLedger(null)).toEqual(LEDGER_VAZIO);
    expect(mapSuppressionLedger('erro')).toEqual(LEDGER_VAZIO);
    expect(mapSuppressionLedger({ rows: 'nada' })).toEqual(LEDGER_VAZIO);
  });

  it('status desconhecido cai em suprimido', () => {
    const payload = mapSuppressionLedger({ rows: [{ id: 'a', status: 'xpto' }] });
    expect(payload.rows[0].status).toBe('suprimido');
  });
});

describe('tomDoMotivo', () => {
  it('traduz o vocabulário do banco para o do kit', () => {
    expect(tomDoMotivo('destructive')).toBe('danger');
    expect(tomDoMotivo('primary')).toBe('violet');
    expect(tomDoMotivo('warning')).toBe('warning');
    expect(tomDoMotivo(null)).toBe('muted');
  });
});

describe('texto das linhas', () => {
  it('usa nome, telefone e por fim o rótulo genérico', () => {
    expect(nomeDaLinha(linha({ contactName: 'Ana' }))).toBe('Ana');
    expect(nomeDaLinha(linha({ phone: '551199' }))).toBe('551199');
    expect(nomeDaLinha(linha())).toBe('Contato sem cadastro');
  });

  it('não repete o motivo quando ele é igual ao rótulo', () => {
    expect(detalheDaLinha(linha({ reason: 'Pediu para parar', reasonLabel: 'Pediu para parar' }))).toBe('');
    expect(detalheDaLinha(linha({ reason: 'Falou no grupo', reasonLabel: 'Opt-out' }))).toBe('Falou no grupo');
    expect(detalheDaLinha(linha({ campaignName: 'BF' }))).toBe('Campanha: BF');
  });
});

describe('resumoDoRecorte', () => {
  it('fala de quem saiu da lista quando o recorte é removido e está vazio', () => {
    expect(resumoDoRecorte('removido', 0)).toBe('Ninguém saiu da lista de supressão neste recorte.');
    expect(resumoDoRecorte('suprimido', 0)).toBe('Nenhuma supressão neste recorte.');
  });

  it('usa o total que a RPC contou', () => {
    expect(resumoDoRecorte('todos', 1)).toBe('1 registro em todos, contados no banco.');
    expect(resumoDoRecorte('expirado', 12)).toBe('12 registros em expirados, contados no banco.');
  });
});
