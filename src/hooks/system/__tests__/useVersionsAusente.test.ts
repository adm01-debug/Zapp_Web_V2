import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Guarda de remoção: `src/hooks/system/useVersions.ts` fazia UPDATE cego de snapshot
// em qualquer tabela via fromTable(entityType), fora da trava das RPCs de papel.
// Este teste falha se o hook ou o seu export no barrel voltarem.
describe('useVersions removido (sem restore cego de snapshot)', () => {
  it('o arquivo do hook não existe mais no projeto', () => {
    expect(existsSync(resolve(process.cwd(), 'src/hooks/system/useVersions.ts'))).toBe(false);
  });

  it('nenhum barrel de hooks/system reexporta useVersions', () => {
    const barrel = resolve(process.cwd(), 'src/hooks/system/index.ts');
    const texto = existsSync(barrel) ? readFileSync(barrel, 'utf8') : '';
    expect(texto).not.toContain('useVersions');
  });
});
