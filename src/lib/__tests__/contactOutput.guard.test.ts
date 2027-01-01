import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/**
 * E191 — teste-guarda das saídas de dado de contato.
 *
 * Toda escrita direta na área de transferência (navigator.clipboard.writeText) fora da porta única
 * (`src/lib/clipboard.ts`, usada por `copiarDadoDeContato` com gate de política + trilha) é uma
 * saída nova sem controle. A allowlist abaixo só contém cópias que NÃO são dado de contato
 * (IDs, códigos MFA, URLs, SKU, mensagens). Saída nova → falha até ser classificada.
 */
const RAIZ = join(__dirname, '..', '..');
const PORTA_UNICA = 'src/lib/clipboard.ts';

/** Cópias que não saem de dado de contato (reclassificar se mudar o conteúdo). */
const PERMITIDAS = new Set<string>([
  'src/components/groups/GroupsView.tsx',
  'src/components/contacts/ContactDialogs.tsx',
  'src/components/mfa/MFABackupCodes.tsx',
  'src/components/monitoring/MonitoringWebhookPanel.tsx',
  'src/components/catalog/ProductDetailDialog.tsx',
  'src/components/catalog/CatalogProductCard.tsx',
  'src/components/catalog/SendProductDialog.tsx',
  'src/components/team-chat/useTeamChatPanel.ts',
  'src/components/team-chat/department-management/DepartmentInvitesView.tsx',
  'src/components/inbox/chat/useChatPanelHandlers.ts',
  'src/components/inbox/QuickRepliesManager.tsx',
  'src/components/inbox/ai-tools/ImageAnalysisPanel.tsx',
  PORTA_UNICA,
]);

function arquivos(dir: string, saida: string[] = []): string[] {
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) {
      if (nome === '__tests__') continue;
      arquivos(caminho, saida);
    } else if (/\.(ts|tsx)$/.test(nome) && !/\.test\.|\.spec\./.test(nome)) {
      saida.push(caminho);
    }
  }
  return saida;
}

describe('E191 — guarda de saídas de contato', () => {
  it('nenhuma escrita direta na área de transferência fora da allowlist', () => {
    const achadas: string[] = [];
    for (const arquivo of arquivos(RAIZ)) {
      const rel = relative(join(RAIZ, '..'), arquivo).split(sep).join('/');
      const conteudo = readFileSync(arquivo, 'utf8');
      if (/clipboard\s*\.\s*writeText\s*\(/.test(conteudo) && !PERMITIDAS.has(rel)) {
        achadas.push(rel);
      }
    }
    expect(achadas, 'saída nova na área de transferência sem passar por copiarDadoDeContato').toEqual([]);
  });

  it('as telas de contato não chamam navigator.clipboard direto', () => {
    const telasContato = [
      'src/components/inbox/contact-details/Contact360Helpers.tsx',
      'src/components/inbox/contact-details/sidebar/SidebarRow.tsx',
    ];
    for (const rel of telasContato) {
      const conteudo = readFileSync(join(RAIZ, '..', rel), 'utf8');
      expect(conteudo, rel).not.toMatch(/navigator\.clipboard\.writeText\s*\(/);
    }
  });
});
