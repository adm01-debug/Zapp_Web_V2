// SLA-MON: a chave do incidente de SLA precisa ser a MESMA no navegador
// (`@/lib/slaIncidentKey`) e no servidor (`public.sla_monitor_check()` via
// pg_cron). Se divergirem, o monitor do servidor cria um alerta por ciclo para
// um incidente que o navegador já registrou — ou pior, deixa de deduplicar.
//
// Os vetores abaixo sao os mesmos medidos em Postgres 17 aplicando a migration
// 20261204170000_slamon_monitor_no_servidor.sql e lendo `public.sla_incident_key(...)`
// (a saida foi conferida vetor a vetor contra a funcao TS na sessao de 2026-12-05).
// Qualquer mudanca de algoritmo em um dos lados quebra aqui.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SLA_MONITOR_SOURCE, slaIncidentKey } from '@/lib/slaIncidentKey';

const MIGRATION = 'supabase/migrations/20261203190000_slamon_monitor_no_servidor.sql';

const VETORES: Array<{ ids: string[]; esperado: string }> = [
  {
    ids: ['a0000000-0000-0000-0000-000000000001'],
    esperado: 'sla-monitor:v1:3113b4bdbaa4292b',
  },
  {
    ids: ['a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002'],
    esperado: 'sla-monitor:v1:9555fbd76173c343',
  },
  {
    ids: [
      'c1d2e3f4-1111-2222-3333-444455556666',
      '7f8e9d0a-bbbb-cccc-dddd-eeeeffff0000',
      '00000000-0000-0000-0000-000000000000',
    ],
    esperado: 'sla-monitor:v1:841afa8b6c8c6731',
  },
];

describe('SLA-MON — chave do incidente compartilhada', () => {
  for (const { ids, esperado } of VETORES) {
    it(`bate com o SQL para ${ids.length} id(s)`, () => {
      expect(slaIncidentKey(ids)).toBe(esperado);
    });
  }

  it('ordena os ids: a ordem de entrada nao muda a chave', () => {
    const a = ['b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001'];
    const b = ['a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002'];
    expect(slaIncidentKey(a)).toBe(slaIncidentKey(b));
  });

  it('o separador distingue conjuntos diferentes com a mesma concatenacao', () => {
    expect(slaIncidentKey(['a', 'bc'])).not.toBe(slaIncidentKey(['ab', 'c']));
  });

  it('conjunto vazio tem chave propria e estavel', () => {
    const vazia = 'sla-monitor:v1:811c9dc5c2b2ae35';
    expect(slaIncidentKey([])).toBe(vazia);
    expect(vazia.startsWith(`${SLA_MONITOR_SOURCE}:v1:`)).toBe(true);
  });

  it('a migration que o servidor executa existe e usa a mesma fonte', () => {
    const sql = readFileSync(join(process.cwd(), MIGRATION), 'utf8');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.sla_incident_key(p_ids text[])');
    expect(sql).toContain("'sla-monitor:v1:'");
    expect(sql).toContain('public.sla_monitor_check()');
    expect(sql).toContain('slamon-monitor');
  });
});
