import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useDepartmentAuditLogs, type DepartmentAuditLog } from '@/hooks/team-chat/useDepartmentManagement';

interface Props {
  departmentId: string;
}

// Cobre os 22 verbos de `DEPARTMENT_AUDIT_ACTIONS` (CHECK da tabela): os canônicos que as
// RPCs gravam e os legados que continuam aceitos e podem aparecer em registro antigo.
const ACTION_LABELS: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  member_added: { label: 'Inclusão', variant: 'default' },
  add_member: { label: 'Inclusão', variant: 'default' },
  member_removed: { label: 'Remoção', variant: 'destructive' },
  remove_member: { label: 'Remoção', variant: 'destructive' },
  kick_member: { label: 'Removido do time', variant: 'destructive' },
  invite_created: { label: 'Convite criado', variant: 'secondary' },
  create_invite: { label: 'Convite criado', variant: 'secondary' },
  invite_revoked: { label: 'Convite excluído', variant: 'outline' },
  delete_invite: { label: 'Convite excluído', variant: 'outline' },
  invite_accepted: { label: 'Convite aceito', variant: 'default' },
  accept_invite: { label: 'Convite aceito', variant: 'default' },
  whatsapp_updated: { label: 'WhatsApp', variant: 'secondary' },
  save_whatsapp: { label: 'WhatsApp', variant: 'secondary' },
  create_department: { label: 'Departamento criado', variant: 'secondary' },
  delete_department: { label: 'Departamento excluído', variant: 'destructive' },
  update_settings: { label: 'Configurações alteradas', variant: 'secondary' },
  department_transferred: { label: 'Departamento transferido', variant: 'outline' },
  join_department: { label: 'Entrou no departamento', variant: 'default' },
  leave_department: { label: 'Saiu do departamento', variant: 'outline' },
  access_requested: { label: 'Acesso solicitado', variant: 'secondary' },
  update_role: { label: 'Papel alterado', variant: 'secondary' },
  create_group: { label: 'Grupo criado', variant: 'secondary' },
  delete_group: { label: 'Grupo excluído', variant: 'destructive' },
};

/**
 * Quem a ação atingiu. As RPCs de membro gravam o membro afetado em `details.member_name`
 * e o ator em `details.profile_name`; o resto do histórico só tem `profile_name`.
 */
function alvoDaAcao(log: DepartmentAuditLog): string {
  const details = log.details ?? {};
  const nome = (details.member_name ?? details.profile_name ?? details.invite_id) as string | undefined;
  if (log.action === 'invite_revoked' || log.action === 'delete_invite') {
    return nome ? `Convite ${String(nome).slice(0, 8)}` : 'Convite revogado';
  }
  return nome ?? '—';
}

export function DepartmentAuditView({ departmentId }: Props) {
  const { data: logs = [], isLoading } = useDepartmentAuditLogs(departmentId);

  if (isLoading) {
    return <div className="p-6 text-center text-sm text-muted-foreground">Carregando...</div>;
  }

  return (
    <div className="p-4 space-y-3">
      <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
        {logs.length} registro{logs.length !== 1 ? 's' : ''}
      </p>

      {logs.length === 0 ? (
        <div className="text-center py-8 text-sm text-muted-foreground">
          Nenhuma atividade registrada
        </div>
      ) : (
        <div className="space-y-2">
          {logs.map(log => {
            const meta = ACTION_LABELS[log.action] ?? { label: log.action, variant: 'outline' as const };
            const alvo = alvoDaAcao(log);
            const date = format(new Date(log.created_at), "dd/MM/yy 'às' HH:mm", { locale: ptBR });
            return (
              <div key={log.id} className="flex items-center gap-3 py-2 px-1 text-sm">
                <Badge variant={meta.variant} className="shrink-0 text-xs">{meta.label}</Badge>
                <span className="flex-1 text-muted-foreground truncate">{alvo}</span>
                <span className="text-xs text-muted-foreground shrink-0 tabular-nums">{date}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
