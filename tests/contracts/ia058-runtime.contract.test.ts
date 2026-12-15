import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const README = 'docs/ia/README.md';
const MIGRATION = 'supabase/migrations/20261205185000_ia058_alerta_consumo_anomalo.sql';
const GUARDS = 'supabase/functions/_shared/ai-guards.ts';
const ABA = 'src/components/admin/AIAnomaliasTab.tsx';
const HOOK_ABA = 'src/hooks/analytics/useAIAnomalias.ts';
const DOC = 'docs/pendencias/alerta-de-consumo-ana-malo-ia058.md';

/**
 * Contrato do ESTADO DOCUMENTAL da IA-058 — versão RUNTIME.
 *
 * O contrato anterior (`ia058-design-only.contract.test.ts`) existia para impedir
 * que o PROJETO fosse contado como alerta funcionando: naquela etapa existia o
 * desenho e nenhum mecanismo. Agora o mecanismo existe, e manter aquele texto
 * seria a mesma falsificação ao contrário — esconder entrega pronta atrás de
 * "nada foi implementado". Este contrato cobra o estado real: o runtime está no
 * repositório, o índice não pode voltar a chamá-lo de design-only e a pendência
 * não pode fechar sem o caminho de retomada documentado.
 */
describe('IA-058: runtime entregue, não mais design-only', () => {
  const readme = readFileSync(README, 'utf8');
  const migration = readFileSync(MIGRATION, 'utf8');
  const guards = readFileSync(GUARDS, 'utf8');
  const aba = readFileSync(ABA, 'utf8') + readFileSync(HOOK_ABA, 'utf8');
  const doc = readFileSync(DOC, 'utf8');

  it('o índice da IA registra IA-058 como implementada em operação', () => {
    expect(
      readme,
      'o índice precisa dizer que IA-058 está implementada em operação',
    ).toMatch(/IA-058[^\n]{0,120}est[\u00e1a] implementada em opera[\u00e7c][\u00e3a]o/i);
  });

  it('o índice não volta a classificar IA-058 como DESIGN_ONLY', () => {
    expect(readme).not.toMatch(/DESIGN_ONLY \(projeto\)/);
    expect(readme).not.toMatch(/IA-058[^\n]{0,120}n[\u00e3a]o est[\u00e1a] implementada em opera[\u00e7c][\u00e3a]o/i);
  });

  it('aponta o documento do projeto e a origem pública (#1839)', () => {
    expect(readme).toMatch(/PROJETO_IA058_ALERTAS_DE_CONSUMO_ANOMALO_2026-10-03\.md/);
    expect(readme).toMatch(/#1839/);
  });

  it('a migration executa o desenho: sinais, deduplicação, bloqueio e retomada', () => {
    expect(migration).toMatch(/create or replace function public\.ai_alert_tick/);
    expect(migration).toMatch(/create table if not exists public\.ai_usage_incidents/);
    expect(migration).toMatch(/create table if not exists public\.ai_capability_blocks/);
    expect(migration).toMatch(/create or replace function public\.ai_capability_blocked/);
    expect(migration).toMatch(/create or replace function public\.ai_capability_unblock/);
    expect(migration).toMatch(/cron\.schedule\(\s*'ia058-alerta-consumo'/);
  });

  it('a retomada exige motivo (nada de liberar só para ver)', () => {
    expect(migration).toMatch(/p_motivo/);
    expect(migration).toMatch(/motivo obrigatorio/i);
  });

  it('o guard das edges consulta a capacidade e devolve AI_CAPABILITY_BLOCKED', () => {
    expect(guards).toMatch(/ai_capability_blocked/);
    expect(guards).toMatch(/AI_CAPABILITY_BLOCKED/);
  });

  it('a UI oferece o caminho de retomada com motivo', () => {
    expect(aba).toMatch(/ai_capability_unblock/);
    expect(aba).toMatch(/Descreva o motivo da libera/);
  });

  it('a pendência não se declara PARCIAL', () => {
    expect(doc).toMatch(/\*\*Estado\*\*:.*IMPLEMENTADO/);
    expect(doc).not.toMatch(/\*\*Estado\*\*:\s*PARCIAL/);
  });
});
