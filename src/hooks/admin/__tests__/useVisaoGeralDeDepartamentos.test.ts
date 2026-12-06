import { describe, expect, it } from 'vitest';
import {
  departamentoPrecisaDeAtencao,
  mapDepartamentos,
  resumirDepartamentos,
  type DepartamentoVisaoGeral,
} from '../useVisaoGeralDeDepartamentos';

function dep(extra: Partial<DepartamentoVisaoGeral> = {}): DepartamentoVisaoGeral {
  return {
    department_id: 'd1',
    name: 'Comercial',
    is_active: true,
    member_count: 2,
    queue_count: 1,
    conversation_count: 3,
    ...extra,
  };
}

describe('mapDepartamentos', () => {
  it('aceita os counts como bigint em texto', () => {
    const linhas = mapDepartamentos([
      { department_id: 'd1', name: 'Comercial', is_active: true, member_count: '4', queue_count: '2', conversation_count: '37' },
    ]);
    expect(linhas[0]).toEqual({
      department_id: 'd1',
      name: 'Comercial',
      is_active: true,
      member_count: 4,
      queue_count: 2,
      conversation_count: 37,
    });
  });

  it('descarta linha sem id e resposta fora do formato', () => {
    expect(mapDepartamentos([{ name: 'Sem id' }, { department_id: 'ok' }]).map((d) => d.department_id)).toEqual(['ok']);
    expect(mapDepartamentos(null)).toEqual([]);
    expect(mapDepartamentos({ rows: [] })).toEqual([]);
  });

  it('count ausente ou inválido vira 0, nunca NaN', () => {
    const [linha] = mapDepartamentos([{ department_id: 'd1', member_count: null, queue_count: 'x', conversation_count: undefined }]);
    expect([linha.member_count, linha.queue_count, linha.conversation_count]).toEqual([0, 0, 0]);
    expect(linha.is_active).toBeNull();
    expect(linha.name).toBeNull();
  });
});

describe('departamentoPrecisaDeAtencao', () => {
  it('ativo sem ninguém e ativo sem fila pedem ação; desativado não', () => {
    expect(departamentoPrecisaDeAtencao(dep())).toBe(false);
    expect(departamentoPrecisaDeAtencao(dep({ member_count: 0, queue_count: 0 }))).toBe(true);
    expect(departamentoPrecisaDeAtencao(dep({ queue_count: 0 }))).toBe(true);
    expect(departamentoPrecisaDeAtencao(dep({ is_active: false, member_count: 0 }))).toBe(false);
    expect(departamentoPrecisaDeAtencao(dep({ is_active: null }))).toBe(false);
  });
});

describe('resumirDepartamentos', () => {
  it('conta ativos, pendências e soma pessoas e conversas', () => {
    const resumo = resumirDepartamentos([
      dep({ department_id: 'a', member_count: 4, queue_count: 2, conversation_count: 37 }),
      dep({ department_id: 'b', member_count: 0, queue_count: 0, conversation_count: 0 }),
      dep({ department_id: 'c', member_count: 3, queue_count: 0, conversation_count: 5 }),
      dep({ department_id: 'd', is_active: false, member_count: 1, queue_count: 0, conversation_count: 0 }),
    ]);
    expect(resumo).toEqual({
      total: 4,
      ativos: 3,
      inativos: 1,
      ativosSemMembro: 1,
      ativosSemFila: 1,
      membros: 8,
      conversas: 42,
    });
  });

  it('lista vazia não inventa número', () => {
    expect(resumirDepartamentos([])).toEqual({
      total: 0, ativos: 0, inativos: 0, ativosSemMembro: 0, ativosSemFila: 0, membros: 0, conversas: 0,
    });
  });
});
