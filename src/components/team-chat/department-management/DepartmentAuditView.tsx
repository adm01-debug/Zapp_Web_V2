import { Badge } from '@/components/ui/badge';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useDepartmentAuditLogs } from '@/hooks/team-chat/useDepartmentManagement';

interface Props {
  departmentId: string;
}

<<<<<<< HEAD
// Cobre os 22 verbos de `DEPARTMENT_AUDIT_ACTIONS` (CHECK do banco): os canônicos
// emitidos pelas RPCs e os legados que ainda existem no histórico gravado pelo cliente.
const ACTION_LABELS: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  create_department: { label: 'Departamento criado', variant: 'secondary' },
  delete_department: { label: 'Departamento excluído', variant: 'destructive' },
  update_settings: { label: 'Configurações alteradas', variant: 'secondary' },
  department_transferred: { label: 'Departamento transferido', variant: 'outline' },
  member_added: { label: 'Inclusão', variant: 'default' },
=======
// Quem grava esta tabela sao as RPCs `add_department_member`, `remove_department_member`,
// `delete_department_invite` e `set_department_whatsapp_config`, e elas usam os verbos
// canonicos (`member_added`, `member_removed`, `invite_revoked`, `whatsapp_updated`).
// Os verbos antigos ficam no mapa porque continuam no CHECK da tabela e podem aparecer
// em registro gravado por outra origem.
const ACTION_LABELS: Record<string, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  member_added: { label: 'Inclusão', variant: 'default' },
  member_removed: { label: 'Remoção', variant: 'destructive' },
  invite_created: { label: 'Convite criado', variant: 'secondary' },
  invite_revoked: { label: 'Convite revogado', variant: 'outline' },
  invite_accepted: { label: 'Convite aceito', variant: 'default' },
  whatsapp_updated: { label: 'WhatsApp', variant: 'secondary' },
>>>>>>> origin/main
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
  join_department: { label: 'Entrou no departamento', variant: 'default' },
  leave_department: { label: 'Saiu do departamento', variant: 'outline' },
  access_requested: { label: 'Acesso solicitado', variant: 'secondary' },
  update_role: { label: 'Papel alterado', variant: 'secondary' },
  create_group: { label: 'Grupo criado', variant: 'secondary' },
  delete_group: { label: 'Grupo excluído', variant: 'destructive' },
  whatsapp_updated: { label: 'WhatsApp', variant: 'secondary' },
  save_whatsapp: { label: 'WhatsApp', variant: 'secondary' },
};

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
            // `details.profile_name` e o membro afetado pela acao (as RPCs gravam o nome
            // de quem entrou ou saiu); registro sem nome fica como traco.
            const alvoDaAcao = (log.details?.profile_name as string | undefined) ?? '—';
            const date = format(new Date(log.created_at), "dd/MM/yy 'às' HH:mm", { locale: ptBR });
            return (
              <div key={log.id} className="flex items-center gap-3 py-2 px-1 text-sm">
                <Badge variant={meta.variant} className="shrink-0 text-xs">{meta.label}</Badge>
                <span className="flex-1 text-muted-foreground truncate">{alvoDaAcao}</span>
                <span className="text-xs text-muted-foreground shrink-0 tabular-nums">{date}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
