import { describe, it, expect } from 'vitest';
import { resumirPalavrasSaida, ROTULO_MODO } from '../tracking/talkxOptoutKeywords';
import type { TalkXOptoutKeyword } from '@/hooks/integrations/useTalkXOptoutKeywords';

/**
 * Regras do painel "Palavras de saída".
 *
 * Os dois estados que a contagem do checklist do Talk X escondia: nenhuma palavra ativa
 * (ninguém sai escrevendo) e todas as ativas em "mensagem exata" — o estado real de
 * produção em 07/12/2026 (10 palavras, todas `exact`), em que "quero parar" não sai.
 */
function palavra(
  keyword: string,
  matchMode: TalkXOptoutKeyword['matchMode'] = 'exact',
  active = true,
): TalkXOptoutKeyword {
  return { keyword, matchMode, active, createdAt: '2026-10-02T18:14:42.396389+00:00' };
}

describe('resumirPalavrasSaida', () => {
  it('lista vazia é diagnóstico de "ninguém sai escrevendo", não "nada a mostrar"', () => {
    const r = resumirPalavrasSaida([]);
    expect(r.total).toBe(0);
    expect(r.ativas).toBe(0);
    expect(r.nenhumaAtiva).toBe(true);
    // Sem palavra ativa não existe "todas exatas": seriam dois avisos para o mesmo caso.
    expect(r.todasExatas).toBe(false);
  });

  it('palavras existentes mas todas desligadas contam como nenhuma ativa', () => {
    const r = resumirPalavrasSaida([palavra('sair', 'exact', false), palavra('stop', 'contains', false)]);
    expect(r.total).toBe(2);
    expect(r.ativas).toBe(0);
    expect(r.nenhumaAtiva).toBe(true);
  });

  it('todas as ativas em "mensagem exata" acende o aviso', () => {
    const r = resumirPalavrasSaida([palavra('sair'), palavra('parar'), palavra('nao quero')]);
    expect(r.ativas).toBe(3);
    expect(r.exatasAtivas).toBe(3);
    expect(r.contemAtivas).toBe(0);
    expect(r.todasExatas).toBe(true);
    expect(r.nenhumaAtiva).toBe(false);
  });

  it('uma única palavra em "palavra na frase" já apaga o aviso', () => {
    const r = resumirPalavrasSaida([palavra('sair'), palavra('parar', 'contains')]);
    expect(r.exatasAtivas).toBe(1);
    expect(r.contemAtivas).toBe(1);
    expect(r.todasExatas).toBe(false);
  });

  it('palavra desligada não entra na conta dos modos', () => {
    const r = resumirPalavrasSaida([palavra('sair'), palavra('parar', 'contains', false)]);
    expect(r.total).toBe(2);
    expect(r.ativas).toBe(1);
    expect(r.contemAtivas).toBe(0);
    expect(r.todasExatas).toBe(true);
  });

  it('os rótulos descrevem a comparação do banco, não o valor cru', () => {
    expect(ROTULO_MODO.exact).toBe('Mensagem exata');
    expect(ROTULO_MODO.contains).toBe('Palavra na frase');
  });
});
