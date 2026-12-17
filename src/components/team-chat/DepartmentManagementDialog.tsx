import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { ActiveDepartment } from '@/hooks/team-chat/useActiveDepartments';
import { DepartmentMembersView } from './department-management/DepartmentMembersView';
import { DepartmentInvitesView } from './department-management/DepartmentInvitesView';
import { DepartmentWhatsAppView } from './department-management/DepartmentWhatsAppView';
import { DepartmentAuditView } from './department-management/DepartmentAuditView';
import { DepartmentManagersView } from './department-management/DepartmentManagersView';

type TabKey = 'members' | 'managers' | 'invites' | 'whatsapp' | 'audit';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'members', label: 'Membros' },
  { key: 'managers', label: 'Gestores' },
  { key: 'invites', label: 'Convites' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'audit', label: 'Auditoria' },
const TABS: { value: TabKey; label: string }[] = [
  { value: 'members', label: 'Membros' },
  { value: 'invites', label: 'Convites' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'audit', label: 'Auditoria' },
];

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  department: ActiveDepartment;
  currentUserName: string;
  isAdmin: boolean;
}

export function DepartmentManagementDialog({ open, onOpenChange, department, currentUserName, isAdmin }: Props) {
  const [tab, setTab] = useState<TabKey>('members');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col p-0 gap-0">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-border">
          <DialogTitle className="text-lg">{department.name}</DialogTitle>
        </DialogHeader>

        <div className="flex gap-1 px-6 py-3 border-b border-border" role="tablist" aria-label="Seções do departamento">
          {TABS.map(t => (
            <button
              key={t.value}
              role="tab"
              aria-selected={tab === t.value}
              onClick={() => setTab(t.value)}
              className={cn(
                'px-3 py-1.5 rounded-md text-sm font-medium transition-colors',
                tab === t.value
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-auto">
          {tab === 'members' && (
            <DepartmentMembersView departmentId={department.id} currentUserName={currentUserName} isAdmin={isAdmin} />
          )}
          {tab === 'managers' && (
            <DepartmentManagersView departmentId={department.id} isAdmin={isAdmin} />
          )}
          {tab === 'invites' && (
            <DepartmentInvitesView departmentId={department.id} currentUserName={currentUserName} isAdmin={isAdmin} />
          )}
          {tab === 'whatsapp' && (
            <DepartmentWhatsAppView departmentId={department.id} currentUserName={currentUserName} isAdmin={isAdmin} />
          )}
          {tab === 'audit' && (
            <DepartmentAuditView departmentId={department.id} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
