import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  fetchTodasAsSuprimidas,
  TALKX_SUPPRESSION_EXPORT_MAX,
  TALKX_SUPPRESSION_EXPORT_PAGE,
} from '../talkxSuppressionExport';
import { fetchTalkXSuppressionList } from '../useTalkXSuppression';

vi.mock('../useTalkXSuppression', () => ({ fetchTalkXSuppressionList: vi.fn() }));

const fetchMock = vi.mocked(fetchTalkXSuppressionList);

const linha = (id: number) => ({
  id: `id-${id}`,
  contact_id: null,
  contact_name: null,
  contact_email: null,
  contact_avatar: null,
  phone: `551199999${String(id).padStart(4, '0')}`,
  origin: 'list',
  reason_code: 'opt_out',
  reason_label: 'Opt-out solicitado',
  reason_tone: null,
  reason: null,
  campaign_id: null,
  campaign_name: null,
  created_at: '2026-12-01T12:00:00Z',
  expires_at: null,
  removed_at: null,
  status: 'suprimido',
});

describe('fetchTodasAsSuprimidas (X183)', () => {
  beforeEach(() => {
    fetchMock.mockReset();
  });

  it('pagina até fechar o total do filtro, não só a página da tela', async () => {
    fetchMock
      .mockResolvedValueOnce({ rows: Array.from({ length: TALKX_SUPPRESSION_EXPORT_PAGE }, (_, i) => linha(i)), total: 250 } as never)
      .mockResolvedValueOnce({ rows: Array.from({ length: 50 }, (_, i) => linha(200 + i)), total: 250 } as never);

    const { rows, total, truncado } = await fetchTodasAsSuprimidas({ busca: 'silva' });

    expect(rows).toHaveLength(250);
    expect(total).toBe(250);
    expect(truncado).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(1, expect.objectContaining({ busca: 'silva', limite: TALKX_SUPPRESSION_EXPORT_PAGE, offset: 0 }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, expect.objectContaining({ busca: 'silva', limite: TALKX_SUPPRESSION_EXPORT_PAGE, offset: TALKX_SUPPRESSION_EXPORT_PAGE }));
  });

  it('página vazia encerra a leitura (recorte mudou durante a exportação)', async () => {
    fetchMock.mockResolvedValueOnce({ rows: [linha(1)], total: 900 } as never).mockResolvedValueOnce({ rows: [], total: 900 } as never);

    const { rows, truncado } = await fetchTodasAsSuprimidas();

    expect(rows).toHaveLength(1);
    expect(truncado).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('não passa do teto e diz que truncou', async () => {
    fetchMock.mockImplementation(async (opcoes) => {
      const limite = opcoes?.limite ?? TALKX_SUPPRESSION_EXPORT_PAGE;
      return {
        rows: Array.from({ length: limite }, (_, i) => linha(i)),
        total: TALKX_SUPPRESSION_EXPORT_MAX * 2,
      } as never;
    });

    const { rows, total, truncado } = await fetchTodasAsSuprimidas();

    expect(rows).toHaveLength(TALKX_SUPPRESSION_EXPORT_MAX);
    expect(total).toBe(TALKX_SUPPRESSION_EXPORT_MAX * 2);
    expect(truncado).toBe(true);
    const somaLimites = fetchMock.mock.calls.reduce((soma, [opcoes]) => soma + (opcoes?.limite ?? 0), 0);
    expect(somaLimites).toBe(TALKX_SUPPRESSION_EXPORT_MAX);
  });

  it('sem linhas não pagina de novo nem marca truncado', async () => {
    fetchMock.mockResolvedValueOnce({ rows: [], total: 0 } as never);

    const { rows, truncado } = await fetchTodasAsSuprimidas({ origens: ['list'] });

    expect(rows).toHaveLength(0);
    expect(truncado).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
