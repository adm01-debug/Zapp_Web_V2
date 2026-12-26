import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import {
  Crown, UserCog, User, Briefcase, Building, Lock,
  UserCheck, UserX, Edit,
} from 'lucide-react';
import { ForceLogoutButton } from './ForceLogoutButton';
import { accessLevelConfig, type UserWithRole } from './useAdminData';
import type { AppRole } from '@/hooks/system/useUserRole';
import { isAppRole } from '@/lib/appRole';

const roleIconMap = { admin: Crown, supervisor: UserCog, agent: User } as const;
const roleLabelMap = { admin: 'Administrador', supervisor: 'Supervisor', agent: 'Atendente' } as const;
const roleColorMap = { admin: 'text-warning', supervisor: 'text-info', agent: 'text-muted-foreground' } as const;

interface AdminUsersTableProps {
  users: UserWithRole[];
  isAdmin: boolean;
  onRoleChange: (userId: string, role: AppRole) => void;
  onToggleActive: (user: UserWithRole) => void;
  onEditUser: (user: UserWithRole) => void;
  /** Texto do estado vazio (nenhum usuário após busca/consulta). */
  emptyMessage?: string;
  /** E032: identidade já confirmada nesta janela — as ações não pedem senha de novo. */
  jaConfirmado?: boolean;
}

export function AdminUsersTable({ users, isAdmin, onRoleChange, onToggleActive, onEditUser, emptyMessage = 'Nenhum usuário cadastrado.', jaConfirmado = false }: AdminUsersTableProps) {
  // Desativar é destrutivo (revoga sessões ativas na hora) e precisa de
  // confirmação explícita, igual ao fluxo de remover role em RolesPage —
  // reativar não é destrutivo e segue direto.
  const [pendingDeactivation, setPendingDeactivation] = useState<UserWithRole | null>(null);
  return (
    <>
    <Card className="border border-secondary/20 bg-card">
      <CardHeader><h2 className="text-lg font-semibold leading-none tracking-tight">Usuários</h2></CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Usuário</TableHead>
              <TableHead>Cargo/Depto</TableHead>
              <TableHead>Role</TableHead>
              {/* `profiles.access_level` está DEPRECATED e nada no sistema o impõe:
                  a coluna mostra o dado, mas não pode parecer que concede acesso. */}
              <TableHead>Acesso (informativo)</TableHead>
              <TableHead>Status</TableHead>
              {isAdmin && <TableHead>Ações</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.length === 0 && (
              <TableRow>
                <TableCell colSpan={isAdmin ? 6 : 5} className="py-8 text-center text-muted-foreground">
                  {emptyMessage}
                </TableCell>
              </TableRow>
            )}
            {users.map((user) => {
              const RoleIcon = roleIconMap[user.role];
              const accessInfo = accessLevelConfig[user.access_level || 'basic'];
              // Nome que entra no aria-label dos controles da linha; a mesma
              // queda para e-mail/`Usuário` que o Avatar já usa evita rótulo vazio.
              const nome = user.name || user.email || 'Usuário';
              return (
                <TableRow key={user.id} className={!user.is_active ? 'bg-muted/50' : ''}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <Avatar className="w-8 h-8">
                        <AvatarImage src={user.avatar_url || undefined} alt={user.name || user.email || 'Usuário'} />
                        <AvatarFallback>{user.name?.[0] || 'U'}</AvatarFallback>
                      </Avatar>
                      <div>
                        <span className="font-medium block">{user.name}</span>
                        <span className="text-xs text-muted-foreground">{user.email}</span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    {(user.job_title || user.department) ? (
                      <div className="space-y-0.5">
                        {user.job_title && <div className="flex items-center gap-1 text-sm"><Briefcase className="w-3 h-3" />{user.job_title}</div>}
                        {user.department && <div className="flex items-center gap-1 text-xs text-muted-foreground"><Building className="w-3 h-3" />{user.department}</div>}
                      </div>
                    ) : <span className="text-muted-foreground">-</span>}
                  </TableCell>
                  <TableCell>
                    {isAdmin ? (
                      <Select value={user.role} onValueChange={(v) => { if (isAppRole(v)) onRoleChange(user.user_id, v); }}>
                        <SelectTrigger className="w-32" aria-label={`Alterar role de ${nome}`}><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="admin">Admin</SelectItem>
                          <SelectItem value="supervisor">Supervisor</SelectItem>
                          <SelectItem value="agent">Atendente</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <Badge variant="outline" className={roleColorMap[user.role]}>
                        <RoleIcon className="w-3 h-3 mr-1" />{roleLabelMap[user.role]}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="text-xs"><Lock className="w-3 h-3 mr-1" />{accessInfo?.label || 'Básico'}</Badge>
                  </TableCell>
                  <TableCell>
                    {user.is_active !== false ? (
                      <Badge className="bg-success/10 text-success border-success/20"><UserCheck className="w-3 h-3 mr-1" />Ativo</Badge>
                    ) : (
                      <Badge variant="destructive" className="bg-destructive/10 text-destructive border-destructive/20"><UserX className="w-3 h-3 mr-1" />Inativo</Badge>
                    )}
                  </TableCell>
                  {isAdmin && (
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Button variant="ghost" size="icon" className="w-8 h-8" onClick={() => onEditUser(user)} aria-label={`Editar ${nome}`}>
                          <Edit className="w-4 h-4" />
                        </Button>
                        <ForceLogoutButton userId={user.user_id} userName={user.name} jaConfirmado={jaConfirmado} />
                        <Switch
                          checked={user.is_active !== false}
                          onCheckedChange={(checked) => {
                            if (checked) onToggleActive(user);
                            else setPendingDeactivation(user);
                          }}
                          aria-label={`Ativar/desativar ${nome}`}
                        />
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
    <AlertDialog open={!!pendingDeactivation} onOpenChange={(open) => { if (!open) setPendingDeactivation(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Desativar usuário?</AlertDialogTitle>
          <AlertDialogDescription>
            Tem certeza que deseja desativar <strong>{pendingDeactivation?.name || pendingDeactivation?.email || 'este usuário'}</strong>?
            As sessões ativas dele serão revogadas agora.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive hover:bg-destructive/90"
            onClick={() => {
              if (pendingDeactivation) onToggleActive(pendingDeactivation);
              setPendingDeactivation(null);
            }}
          >
            Desativar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
