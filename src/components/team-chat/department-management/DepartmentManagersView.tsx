import { useState } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Search, ShieldCheck, ShieldOff, Crown } from 'lucide-react';
import {
  useDepartmentManagers,
  useGrantDepartmentManager,
  useRevokeDepartmentManager,
} from '@/hooks/team-chat/useDepartmentManagers';
import { useDepartmentProfiles } from '@/hooks/team-chat/useDepartmentManagement';

interface Props {
  departmentId: string;
  /** Só o admin global concede/revoga gestor; o próprio gestor vê a lista. */
  isAdmin: boolean;
}

/**
 * TC-005 / F47 — quem administra o departamento.
 *
 * Antes, administrar membros, convites e WhatsApp exigia ser admin/supervisor
 * global. Aqui o admin global nomeia gestores; o gestor passa a abrir a gestão do
 * próprio departamento com o mesmo conjunto de poderes (o banco valida por
 * `is_department_manager_or_admin`).
 */
export function DepartmentManagersView({ departmentId, isAdmin }: Props) {
  const [search, setSearch] = useState('');
  const { data: managers = [], isLoading } = useDepartmentManagers(departmentId);
  const { data: profiles = [] } = useDepartmentProfiles();
  const grantMutation = useGrantDepartmentManager(departmentId);
  const revokeMutation = useRevokeDepartmentManager(departmentId);

  const gestorIds = new Set(managers.map((m) => m.profile_id));
  const nomeDo = (profileId: string) => profiles.find((p) => p.id === profileId)?.name ?? 'Colaborador';
  const q = search.trim().toLowerCase();
  const candidatos = profiles
    .filter((p) => p.department_id === departmentId && !gestorIds.has(p.id))
    .filter((p) => !q || p.name.toLowerCase().includes(q) || (p.email ?? '').toLowerCase().includes(q));

  if (isLoading) {
    return <div className="p-6 text-center text-sm text-muted-foreground">Carregando...</div>;
  }

  return (
    <div className="p-4 space-y-4">
      <div>
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
          Gestores ({managers.length})
        </p>
        {managers.length === 0 ? (
          <p className="text-sm text-muted-foreground py-2 px-1">
            Nenhum gestor nomeado — só o admin global administra este departamento.
          </p>
        ) : (
          <div className="space-y-1">
            {managers.map((m) => {
              const perfil = profiles.find((p) => p.id === m.profile_id);
              return (
                <div key={m.profile_id} className="flex items-center gap-3 py-2 px-1 rounded-md hover:bg-muted/40">
                  <Avatar className="w-8 h-8 shrink-0">
                    <AvatarImage src={perfil?.avatar_url ?? undefined} />
                    <AvatarFallback className="bg-primary/10 text-primary text-xs">
                      {(perfil?.name ?? 'C').charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate flex items-center gap-1.5">
                      {perfil?.name ?? 'Colaborador'}
                      <Crown className="w-3.5 h-3.5 text-amber-500" aria-label="Gestor do departamento" />
                    </p>
                    {perfil?.email && <p className="text-xs text-muted-foreground truncate">{perfil.email}</p>}
                  </div>
                  {isAdmin && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                      disabled={revokeMutation.isPending}
                      onClick={() =>
                        revokeMutation.mutate({ profileId: m.profile_id, profileName: nomeDo(m.profile_id) })
                      }
                    >
                      <ShieldOff className="w-3.5 h-3.5 mr-1" /> Remover
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {isAdmin && (
        <div className="space-y-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Buscar membro para nomear gestor..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-9"
            />
          </div>
          {candidatos.length === 0 ? (
            <p className="text-sm text-muted-foreground py-2 px-1">
              {profiles.filter((p) => p.department_id === departmentId).length === 0
                ? 'Nenhum colaborador neste departamento para nomear.'
                : 'Todos os membros encontrados já são gestores.'}
            </p>
          ) : (
            <div className="space-y-1 max-h-56 overflow-auto">
              {candidatos.slice(0, 50).map((p) => (
                <div key={p.id} className="flex items-center gap-3 py-2 px-1 rounded-md hover:bg-muted/40">
                  <Avatar className="w-8 h-8 shrink-0">
                    <AvatarImage src={p.avatar_url ?? undefined} />
                    <AvatarFallback className="bg-muted text-xs">{p.name.charAt(0).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{p.name}</p>
                    {p.email && <p className="text-xs text-muted-foreground truncate">{p.email}</p>}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    disabled={grantMutation.isPending}
                    onClick={() => grantMutation.mutate({ profileId: p.id, profileName: p.name })}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 mr-1" /> Tornar gestor
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!isAdmin && (
        <Badge variant="secondary" className="text-[11px]">
          Você é gestor deste departamento; nomear outros gestores é do admin global.
        </Badge>
      )}
    </div>
  );
}
