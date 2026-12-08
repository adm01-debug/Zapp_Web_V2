import { Copy, Pencil, ChevronRight, Send, Archive, ArchiveRestore, Trash2 } from 'lucide-react';
import type { RowAction } from './kit/table';
import type { TalkXTemplate } from '@/hooks/integrations/useTalkXTemplates';

/**
 * X090 — menu ⋮ único do template. Mesmas ações no cartão, na linha e na
 * biblioteca lateral, com os mesmos gates de papel: Testar só para
 * admin/supervisor (é o predicado do `talkx-send` action=test) e Arquivar
 * oferecido no lugar de Excluir quando o template já está em campanha.
 */
export function templateActionsMenu({
  t, onEdit, onDuplicate, onDelete, onUse, onArchive, onTest, canTest,
}: {
  t: TalkXTemplate;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onUse: () => void;
  onArchive: () => void;
  onTest?: () => void;
  canTest: boolean;
}): RowAction[] {
  const acoes: RowAction[] = [
    { label: 'Editar', icon: Pencil, onSelect: onEdit },
    { label: 'Usar em campanha', icon: ChevronRight, onSelect: onUse, disabled: t.status !== 'approved' },
    { label: 'Duplicar', icon: Copy, onSelect: onDuplicate },
  ];
  if (canTest && onTest) acoes.push({ label: 'Testar', icon: Send, onSelect: onTest });
  acoes.push({
    label: t.archived_at ? 'Desarquivar' : 'Arquivar',
    icon: t.archived_at ? ArchiveRestore : Archive,
    onSelect: onArchive,
  });
  acoes.push({ label: 'Excluir', icon: Trash2, onSelect: onDelete, danger: true });
  return acoes;
}
