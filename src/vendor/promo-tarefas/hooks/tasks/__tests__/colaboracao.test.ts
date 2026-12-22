import { describe, it, expect } from 'vitest';
import { delegar, extrairMencoes, MAX_ANEXO_BYTES, MAX_COMENTARIO, novoComentario, validarAnexo } from '../colaboracao';
import { cartao } from './fixturesEquipe';

describe('delegar', () => {
  it('troca o responsável e monta o evento com de/para/por/motivo', () => {
    const r = delegar(cartao({ assigned_to: 'ana' }), 'bia', 'chefe', ' férias ');
    expect(r).toEqual({
      ok: true,
      delegacao: {
        patch: { assigned_to: 'bia' },
        evento: { tipo: 'tarefa.delegada', dados: { de: 'ana', para: 'bia', por: 'chefe', motivo: 'férias' } },
      },
    });
  });
  it('motivo é opcional', () => {
    const r = delegar(cartao(), 'bia', 'ana');
    expect(r.ok && r.delegacao.evento.dados.motivo).toBeNull();
  });
  it('recusa: sem destino, mesmo responsável, tarefa fechada, campo travado pela regra', () => {
    expect(delegar(cartao(), ' ', 'ana')).toEqual({ ok: false, reason: 'sem_destino' });
    expect(delegar(cartao({ assigned_to: 'ana' }), 'ana', 'ana')).toEqual({ ok: false, reason: 'mesmo_responsavel' });
    expect(delegar(cartao({ status: 'done' }), 'bia', 'ana')).toEqual({ ok: false, reason: 'tarefa_fechada' });
    expect(delegar(cartao({ status: 'cancelled' }), 'bia', 'ana')).toEqual({ ok: false, reason: 'tarefa_fechada' });
    expect(delegar(cartao({ campos_travados: ['responsavel_id'] }), 'bia', 'ana')).toEqual({ ok: false, reason: 'campo_travado' });
  });
});

describe('comentários', () => {
  const colegas = [{ id: 'u1', nome: 'Ana Souza' }, { id: 'u2', nome: 'Ana' }, { id: 'u3', nome: 'José Álvaro' }];
  it('texto sem espaços nas pontas, com as menções achadas (sem acento nem maiúscula)', () => {
    const r = novoComentario('t1', 'autor', '  Oi @ana souza e @JOSE ALVARO, vejam!  ', colegas);
    expect(r).toEqual({
      ok: true,
      comentario: { tarefa_id: 't1', autor_id: 'autor', texto: 'Oi @ana souza e @JOSE ALVARO, vejam!', mencoes: expect.arrayContaining(['u1', 'u3']) },
    });
  });
  it('a menção casa por nome citado depois do @; sem arroba não é menção', () => {
    expect(extrairMencoes('@Ana Souza', colegas).sort()).toEqual(['u1', 'u2']); // "@ana" também está no texto
    expect(extrairMencoes('sem arroba Ana', colegas)).toEqual([]);
  });
  it('recusa vazio e longo demais (mesma regra do banco: texto não vazio)', () => {
    expect(novoComentario('t', 'a', '   ')).toEqual({ ok: false, reason: 'vazio' });
    expect(novoComentario('t', 'a', 'x'.repeat(MAX_COMENTARIO + 1))).toEqual({ ok: false, reason: 'longo' });
    expect(novoComentario('t', 'a', 'x'.repeat(MAX_COMENTARIO)).ok).toBe(true);
  });
});

describe('anexos', () => {
  const ok = { caminho: 'tarefas/t1/orcamento.pdf', tamanhoBytes: 1000, hash_sha256: 'a'.repeat(64) };
  it('aceita caminho relativo do Storage, tamanho e hash válidos', () => {
    expect(validarAnexo(ok)).toEqual({ ok: true });
    expect(validarAnexo({ caminho: 'a/b.png', tamanhoBytes: 1 })).toEqual({ ok: true });
  });
  it('recusa caminho vazio, absoluto, com .. ou barra invertida', () => {
    expect(validarAnexo({ ...ok, caminho: ' ' })).toEqual({ ok: false, reason: 'sem_caminho' });
    expect(validarAnexo({ ...ok, caminho: '/etc/passwd' })).toEqual({ ok: false, reason: 'caminho_invalido' });
    expect(validarAnexo({ ...ok, caminho: 'a/../b' })).toEqual({ ok: false, reason: 'caminho_invalido' });
    expect(validarAnexo({ ...ok, caminho: 'a\\b' })).toEqual({ ok: false, reason: 'caminho_invalido' });
  });
  it('recusa arquivo vazio, grande demais e hash que não é SHA-256', () => {
    expect(validarAnexo({ ...ok, tamanhoBytes: 0 })).toEqual({ ok: false, reason: 'vazio' });
    expect(validarAnexo({ ...ok, tamanhoBytes: MAX_ANEXO_BYTES + 1 })).toEqual({ ok: false, reason: 'grande_demais' });
    expect(validarAnexo({ ...ok, hash_sha256: 'xyz' })).toEqual({ ok: false, reason: 'hash_invalido' });
  });
});
