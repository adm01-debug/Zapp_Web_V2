/**
 * IA-139 — anexos no contexto da análise: transcrição do áudio, legenda e nome
 * do documento entram no `content` enviado à IA, mascarados e sem estourar o
 * teto agregado do contrato (120000 caracteres, schemas.ts).
 */
import { describe, it, expect } from 'vitest';
import {
  conteudoParaIA,
  conteudosParaIA,
  MAX_CONTEUDO_MENSAGEM,
  MAX_TRANSCRICAO,
  ORCAMENTO_CONTEXTO,
} from '../conteudoParaIA';
import type { AnalysisMessage } from '../analysisConfigs';

const base = (over: Partial<AnalysisMessage>): AnalysisMessage => ({
  id: 'm1',
  sender: 'contact',
  content: 'oi',
  type: 'text',
  created_at: '2026-12-01T10:00:00.000Z',
  ...over,
});

describe('conteudoParaIA', () => {
  it('texto puro passa inalterado', () => {
    expect(conteudoParaIA(base({ content: 'bom dia' }))).toBe('bom dia');
  });

  it('áudio transcrito vira "Áudio transcrito: …" sem colchetes', () => {
    const r = conteudoParaIA(base({ type: 'audio', content: '[Áudio]', transcription: ' quero o orçamento ' }));
    expect(r).toBe('Áudio transcrito: quero o orçamento');
  });

  it('ptt também usa a transcrição', () => {
    expect(conteudoParaIA(base({ type: 'ptt', content: '[Áudio]', transcription: 'oi' }))).toBe('Áudio transcrito: oi');
  });

  it('áudio sem transcrição continua com o content original', () => {
    expect(conteudoParaIA(base({ type: 'audio', content: '[Áudio]', transcription: null }))).toBe('[Áudio]');
    expect(conteudoParaIA(base({ type: 'audio', content: '[Áudio]', transcription: '   ' }))).toBe('[Áudio]');
  });

  it('transcrição longa é truncada no teto por áudio', () => {
    const r = conteudoParaIA(base({ type: 'audio', content: '[Áudio]', transcription: 'a'.repeat(5000) }));
    expect(r.length).toBe('Áudio transcrito: '.length + MAX_TRANSCRICAO);
    expect(r.endsWith('…')).toBe(true);
  });

  it('documento com nome igual ao content não duplica o nome', () => {
    const r = conteudoParaIA(base({ type: 'document', content: 'proposta.pdf', mediaFilename: 'proposta.pdf' }));
    expect(r).toBe('Documento proposta.pdf');
  });

  it('documento com legenda inclui nome e legenda', () => {
    const r = conteudoParaIA(
      base({ type: 'document', content: 'proposta.pdf', mediaFilename: 'proposta.pdf', caption: 'segue a proposta' }),
    );
    expect(r).toBe('Documento proposta.pdf: segue a proposta');
  });

  it('documento com placeholder usa só o nome do arquivo', () => {
    const r = conteudoParaIA(base({ type: 'document', content: '[Documento]', mediaFilename: 'nf.pdf' }));
    expect(r).toBe('Documento nf.pdf');
  });

  it('documento sem nome de arquivo fica inalterado', () => {
    expect(conteudoParaIA(base({ type: 'document', content: '[Documento]' }))).toBe('[Documento]');
  });

  it('imagem com a legenda já no content fica inalterada (não duplica)', () => {
    const r = conteudoParaIA(base({ type: 'image', content: 'olha a foto', caption: 'olha a foto' }));
    expect(r).toBe('olha a foto');
  });

  it('imagem com placeholder e legenda usa a legenda', () => {
    const r = conteudoParaIA(base({ type: 'image', content: '[Imagem]', caption: 'produto quebrado' }));
    expect(r).toBe('Imagem com legenda: produto quebrado');
  });

  it('resultado nunca passa do teto por mensagem do contrato', () => {
    const r = conteudoParaIA(
      base({ type: 'document', content: '[Documento]', mediaFilename: 'x.pdf', caption: 'b'.repeat(9000) }),
    );
    expect(r.length).toBeLessThanOrEqual(MAX_CONTEUDO_MENSAGEM);
  });
});

describe('conteudosParaIA', () => {
  it('CPF dentro da transcrição sai mascarado', () => {
    const [r] = conteudosParaIA([
      base({ type: 'audio', content: '[Áudio]', transcription: 'meu cpf é 123.456.789-09' }),
    ]);
    expect(r.startsWith('Áudio transcrito:')).toBe(true);
    expect(r).not.toContain('123.456.789');
  });

  it('texto puro sai igual ao mascararParaIA de hoje', () => {
    expect(conteudosParaIA([base({ content: 'bom dia, tudo bem?' })])).toEqual(['bom dia, tudo bem?']);
  });

  it('acima do orçamento agregado volta as enriquecidas ao content original, das mais antigas primeiro', () => {
    // 200 áudios com transcrição de 1000 chars ≈ 203600 chars > orçamento.
    const msgs = Array.from({ length: 200 }, (_, i) =>
      base({ id: `a${i}`, type: 'audio', content: '[Áudio]', transcription: 'x'.repeat(1000) }),
    );
    const r = conteudosParaIA(msgs);
    const total = r.reduce((s, c) => s + c.length, 0);
    expect(total).toBeLessThanOrEqual(ORCAMENTO_CONTEXTO);
    expect(r[0]).toBe('[Áudio]');
    expect(r[r.length - 1].startsWith('Áudio transcrito:')).toBe(true);
  });

  it('dentro do orçamento mantém todas as enriquecidas', () => {
    const msgs = Array.from({ length: 5 }, (_, i) =>
      base({ id: `a${i}`, type: 'audio', content: '[Áudio]', transcription: `fala ${i}` }),
    );
    expect(conteudosParaIA(msgs)).toEqual(msgs.map((_, i) => `Áudio transcrito: fala ${i}`));
  });
});
