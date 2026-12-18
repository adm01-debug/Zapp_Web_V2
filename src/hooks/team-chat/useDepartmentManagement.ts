import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/ui/use-toast';
import { queryKeys } from './queryKeys';
import { toast } from '@/hooks/ui/use-toast';

/**
 * Recusa das RPCs de departamento em portugues. A RPC devolve `{ ok: false, error }`
 * com o codigo cru; o toast nunca mostra o codigo ao usuario.
 */
const MENSAGENS_DEPARTAMENTO: Record<string, string> = {
  not_authorized: 'Só admin ou supervisor pode alterar o departamento.',
  member_not_in_department: 'Essa pessoa não está neste departamento.',
  invite_not_found: 'Esse convite já não existe.',
  profile_not_found: 'Perfil não encontrada.',
  cannot_remove_self: 'Você não pode tirar a si mesmo do departamento.',
};

export function mensagemDoDepartamento(codigo: string | null | undefined): string {
  if (!codigo) return 'Não foi possível concluir. Tente de novo.';
  return MENSAGENS_DEPARTAMENTO[codigo] ?? 'Não foi possível concluir. Tente de novo.';
}

export interface DepartmentProfile {
  id: string;
  name: string;
  email: string | null;
  avatar_url: string | null;
  is_active: boolean;
  department_id: string | null;
}

export interface DepartmentAuditLog {
  id: string;
  department_id: string;
  action: string;
  profile_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface DepartmentInvite {
  id: string;
  department_id: string;
  code: string;
  created_by: string | null;
  expires_at: string;
  created_at: string;
}

export interface DepartmentWhatsAppCredentials {
  mode: 'none' | 'evolution' | 'official';
  /** `departments.whatsapp_instance_id`: a conexão de WhatsApp ligada ao departamento. */
  instance_id: string | null;
}

const WHATSAPP_MODES = ['none', 'evolution', 'official'] as const;

/**
 * A RPC `get_department_whatsapp_config` (contrato F10, migration 20261006213734)
 * devolve TABLE(mode, instance_id, has_api_key) sob `is_admin_or_supervisor` —
 * nunca a chave. O nome da conexão (`instance_id` sozinho não diz ao admin qual
 * número é) vem de `useMultiplixSendConnections`, que a própria tela já carrega
 * para o seletor. Qualquer modo fora do enum cai em 'none'.
 */
export function toDepartmentWhatsAppMode(raw: unknown): DepartmentWhatsAppCredentials['mode'] {
  return (WHATSAPP_MODES as readonly string[]).includes(raw as string)
    ? (raw as DepartmentWhatsAppCredentials['mode'])
    : 'none';
}

/**
 * Convite de departamento: o codigo e uma credencial (quem digita entra no
 * departamento). Ele nasce e e consumido no banco, na MESMA tabela:
 * `create_department_invite` sorteia o codigo (gen_random_bytes) e grava em
 * `department_invitations`, e `accept_department_invite` procura nela. A tabela
 * antiga `department_invites` nao e lida pela RPC de aceite — convite gravado la
 * nunca era aceito.
 */
const INVITE_MAX_USES = 1;
const INVITE_EXPIRES_HOURS = 7 * 24;

export function useDepartmentProfiles() {
  return useQuery<DepartmentProfile[]>({
    queryKey: queryKeys.departments.members(),
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_team_profiles');
      if (error) throw error;
      return ((data ?? []) as DepartmentProfile[]).sort((a, b) => a.name.localeCompare(b.name));
    },
    staleTime: 30 * 1000,
  });
}

export function useDepartmentAuditLogs(departmentId: string) {
  return useQuery<DepartmentAuditLog[]>({
    queryKey: queryKeys.departments.audit(departmentId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('department_audit_logs')
        .select('*')
        .eq('department_id', departmentId)
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) {
        if (error.code === '42P01') return [];
        throw error;
      }
      return (data ?? []) as DepartmentAuditLog[];
    },
    staleTime: 30 * 1000,
  });
}

export function useDepartmentInvites(departmentId: string) {
  return useQuery<DepartmentInvite[]>({
    queryKey: queryKeys.departments.invites(departmentId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('department_invitations')
        .select('id, department_id, code, created_by, expires_at, created_at')
        .eq('department_id', departmentId)
        .eq('status', 'pending')
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false });
      if (error) {
        if (error.code === '42P01') return [];
        throw error;
      }
      return (data ?? []) as DepartmentInvite[];
    },
    staleTime: 30 * 1000,
  });
}

export function useDepartmentWhatsAppCredentials(departmentId: string) {
  return useQuery<DepartmentWhatsAppCredentials>({
    queryKey: queryKeys.departments.whatsapp(departmentId),
    queryFn: async () => {
      const { data, error } = await supabase
        .rpc('get_department_whatsapp_config', { p_department_id: departmentId });
      if (error) throw error;
      const row = (Array.isArray(data) ? data[0] : data) as {
        mode?: unknown; instance_id?: string | null;
      } | null | undefined;
      // Departamento inexistente devolve zero linhas: a tela mostra o padrão
      // "none" em vez de um alerta. Portao de papel reprovado (42501) chega
      // como `error` do PostgREST, acima.
      if (!row) return { mode: 'none', instance_id: null };

      return {
        mode: toDepartmentWhatsAppMode(row.mode),
        instance_id: row.instance_id ?? null,
      };
    },
    staleTime: 60 * 1000,
  });
}

/**
 * Nome da conexão (`whatsapp_connections.name`) ligada ao departamento, em
 * qualquer estado dela. A lista do seletor só traz conexões `connected`; sem
 * isto, um número desconectado ou removido aparecia como "Nenhuma conexão".
 * A RPC (admin/supervisor) devolve NULL quando o `instance_id` não existe mais.
 */
export function useDepartmentWhatsAppConnectionName(instanceId: string | null) {
  return useQuery<string | null>({
    queryKey: queryKeys.departments.whatsappConexao(instanceId ?? ''),
    queryFn: async () => {
      const { data, error } = await supabase
        .rpc('get_department_whatsapp_connection_name', { p_instance_id: instanceId as string });
      if (error) throw error;
      return data ?? null;
    },
    enabled: !!instanceId,
    staleTime: 60 * 1000,
  });
}

/**
 * As RPCs de departamento respondem `{ok:false, error}` com HTTP 200 (envelope), e não
 * erro de transporte. Quem chama precisa olhar o envelope, senão a falha passa como sucesso.
 */
const RECADO_DO_BANCO: Record<string, string> = {
  not_authenticated: 'Sessão expirada. Entre de novo.',
  not_authorized: 'Só admin ou supervisor pode mexer no time do departamento.',
  department_not_found: 'Departamento não encontrado.',
  profile_not_found: 'Pessoa não encontrada.',
  cannot_remove_self: 'Você não pode tirar a si mesmo do departamento.',
  member_not_in_department: 'Essa pessoa não está neste departamento.',
  invite_not_found: 'Esse convite já não existe.',
};

export function mensagemDoDepartamento(codigo: string | null | undefined): string {
  if (codigo && RECADO_DO_BANCO[codigo]) return RECADO_DO_BANCO[codigo];
  return 'Não foi possível concluir. Tente de novo.';
}

/** Chama a RPC e transforma `{ok:false, error}` em erro de verdade. */
async function chamarRpcDeDepartamento(fn: string, args: Record<string, unknown>) {
  const { data, error } = await (supabase.rpc as unknown as (
    nome: string,
    parametros: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message: string } | null }>)(fn, args);
  if (error) throw new Error(error.message);
  const resultado = (data ?? null) as { ok?: boolean; error?: string } | null;
  if (!resultado?.ok) throw new Error(resultado?.error ?? `${fn}_failed`);
  return resultado;
}

function avisarFalha(erro: unknown) {
  const codigo = erro instanceof Error ? erro.message : null;
  toast({ title: mensagemDoDepartamento(codigo), variant: 'destructive' });
}

export function useCreateDepartmentInvite(departmentId: string) {
  const qc = useQueryClient();
  return useMutation({
    // A RPC decide a permissao, grava criador (perfil) e auditoria
    // `invite_created` sem o codigo. Responde {ok:false, error} com HTTP 200.
    mutationFn: async (_actorName: string) => {
      const { data, error } = await supabase.rpc('create_department_invite', {
        p_department_id: departmentId,
        p_max_uses: INVITE_MAX_USES,
        p_expires_hours: INVITE_EXPIRES_HOURS,
      });
      if (error) throw error;
      const result = (data ?? null) as { ok?: boolean; error?: string } | null;
      if (!result?.ok) throw new Error(result?.error ?? 'create_department_invite_failed');
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.departments.invites(departmentId) });
      qc.invalidateQueries({ queryKey: queryKeys.departments.audit(departmentId) });
    },
  });
}

/**
 * Revogar convite pela RPC canônica `delete_department_invite(p_invite_id)`.
 *
 * O caminho direto que vivia aqui (DELETE em `department_invitations` + INSERT em
 * `department_audit_logs`) falhava de dois jeitos no banco oficial: a policy de escrita
 * de `department_invitations` é `is_admin` (supervisor não revogava nada) e
 * `department_audit_logs` só concede SELECT a `authenticated` — o INSERT de auditoria
 * era sempre recusado, e o código nem olhava esse erro. A RPC é SECURITY DEFINER,
 * aceita admin ou supervisor e grava o verbo canônico `invite_revoked`.
 */
export function useDeleteDepartmentInvite(departmentId: string) {
  const qc = useQueryClient();
  return useMutation({
<<<<<<< HEAD
    // A RPC apaga o convite e audita `invite_revoked` com o ator resolvido no banco.
    // O `code` do convite nao vai para os details: e credencial de entrada no departamento.
    mutationFn: async ({ inviteId }: { inviteId: string; actorName: string }) => {
      const { data, error } = await supabase.rpc('revoke_department_invite', { p_invite_id: inviteId });
      if (error) throw error;
      const result = (data ?? null) as { ok?: boolean; error?: string } | null;
      if (!result?.ok) throw new Error(result?.error ?? 'revoke_department_invite_failed');
=======
    mutationFn: async ({ inviteId }: { inviteId: string; actorName?: string }) => {
      await chamarRpcDeDepartamento('delete_department_invite', { p_invite_id: inviteId });
>>>>>>> origin/copilot/chore-resgate-features-261217
    },
    onError: avisarFalha,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.departments.invites(departmentId) });
      qc.invalidateQueries({ queryKey: queryKeys.departments.audit(departmentId) });
    },
  });
}

/**
 * Entrar/sair de departamento pelas RPCs canônicas `add_department_member` e
 * `remove_department_member` (SECURITY DEFINER, admin ou supervisor).
 *
 * O caminho direto que vivia aqui (UPDATE em `profiles.department_id` + INSERT em
 * `department_audit_logs`) deixava buraco na história do departamento: `department_audit_logs`
 * só concede SELECT a `authenticated`, então o INSERT de auditoria era sempre recusado — e o
 * código nem checava o erro desse insert. Também não havia validação nenhuma: dava para tirar
 * a si mesmo (gestor sem departamento, sem volta pela tela) e para "remover" alguém que estava
 * em outro departamento, gravando saída de um departamento que a pessoa nunca teve. As RPCs
 * recusam os dois casos (`cannot_remove_self`, `member_not_in_department`) e gravam os verbos
 * canônicos `member_added`/`member_removed` do vocabulário de auditoria.
 */
export function useAddDepartmentMember(departmentId: string) {
  const qc = useQueryClient();
  return useMutation({
<<<<<<< HEAD
    // A RPC move o perfil de departamento e audita `member_added`; o INSERT direto em
    // `department_audit_logs` foi revogado de authenticated em 20260928530000.
    mutationFn: async ({ profileId }: { profileId: string; profileName: string; actorName: string }) => {
      const { data, error } = await supabase.rpc('add_department_member', {
=======
    mutationFn: async ({ profileId }: { profileId: string; profileName?: string; actorName?: string }) => {
      await chamarRpcDeDepartamento('add_department_member', {
>>>>>>> origin/copilot/chore-resgate-features-261217
        p_department_id: departmentId,
        p_profile_id: profileId,
      });
      if (error) throw error;
      const result = (data ?? null) as { ok?: boolean; error?: string } | null;
      if (!result?.ok) throw new Error(result?.error ?? 'add_department_member_failed');
    },
    onError: (e: Error) => {
      toast({ title: mensagemDoDepartamento(e.message), variant: 'destructive' });
    },
    onError: avisarFalha,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.departments.members() });
      qc.invalidateQueries({ queryKey: queryKeys.departments.audit(departmentId) });
    },
  });
}

export function useRemoveDepartmentMember(departmentId: string) {
  const qc = useQueryClient();
  return useMutation({
<<<<<<< HEAD
    // A RPC desvincula o perfil e audita `member_removed` (mesma correcao do add).
    mutationFn: async ({ profileId }: { profileId: string; profileName: string; actorName: string }) => {
      const { data, error } = await supabase.rpc('remove_department_member', {
=======
    mutationFn: async ({ profileId }: { profileId: string; profileName?: string; actorName?: string }) => {
      await chamarRpcDeDepartamento('remove_department_member', {
>>>>>>> origin/copilot/chore-resgate-features-261217
        p_department_id: departmentId,
        p_profile_id: profileId,
      });
      if (error) throw error;
      const result = (data ?? null) as { ok?: boolean; error?: string } | null;
      if (!result?.ok) throw new Error(result?.error ?? 'remove_department_member_failed');
    },
    onError: (e: Error) => {
      toast({ title: mensagemDoDepartamento(e.message), variant: 'destructive' });
    },
    onError: avisarFalha,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.departments.members() });
      qc.invalidateQueries({ queryKey: queryKeys.departments.audit(departmentId) });
    },
  });
}

/**
 * Grava o WhatsApp do departamento pela RPC canonica
 * `public.set_department_whatsapp_config(p_department_id, p_whatsapp_mode, p_api_key, p_instance_id)`
 * (migration 20261006213734; contrato de banco provado em
 * scripts/db-audit/team-chat-department-whatsapp-safe-config.test.sh).
 *
 * A tabela `department_whatsapp_configs` NAO existe: o catalogo (supabase/schema-catalog.json) so
 * lista `departments`, e o upsert direto que vivia aqui era a unica entrada do baseline do
 * supabase-usage-guard (scripts/db-audit/known-violations.json) — falhava sempre em runtime. A RPC
 * grava as colunas whatsapp_mode / whatsapp_api_key / whatsapp_instance_id de `departments`, decide
 * a permissao por `public.is_admin_or_supervisor(auth.uid())` e registra a auditoria
 * `whatsapp_updated` sem o segredo. Por isso o hook nao insere mais em `department_audit_logs`:
 * o verbo `save_whatsapp` nao existe no CHECK daquela tabela (seria recusado) e o ator da
 * auditoria e resolvido dentro da RPC.
 *
 * `p_api_key` ausente mantem a chave ja armazenada (COALESCE na RPC) — e o "em branco = manter
 * atual" do formulario. `p_instance_id` (E37) é a conexão de WhatsApp escolhida na tela: é o que
 * finalmente liga o departamento a um número. Sem `p_instance_id` a conexao ja gravada e mantida
 * (COALESCE), para salvar só a chave não desligar o número. `evolution_url` nao tem coluna em
 * `departments` nem parametro na RPC: nao e mais enviado nem digitado (era campo morto).
 */
export function useSaveDepartmentWhatsApp(departmentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ mode, config }: {
      mode: 'none' | 'evolution' | 'official';
      config: { evolution_api_key?: string; official_token?: string; instance_id?: string | null };
      actorName: string;
    }) => {
      const apiKey = mode === 'evolution'
        ? (config.evolution_api_key || undefined)
        : mode === 'official'
          ? (config.official_token || undefined)
          : undefined;
      const { data, error } = await supabase.rpc('set_department_whatsapp_config', {
        p_department_id: departmentId,
        p_whatsapp_mode: mode,
        p_api_key: apiKey,
        p_instance_id: config.instance_id ?? undefined,
      });
      if (error) throw error;
      // A RPC responde {ok:false, error} com HTTP 200: sem esta checagem a recusa
      // (not_authorized / invalid_mode / department_not_found) passaria como sucesso.
      const result = (data ?? null) as { ok?: boolean; error?: string } | null;
      if (!result?.ok) throw new Error(result?.error ?? 'save_department_whatsapp_failed');
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.departments.whatsapp(departmentId) });
      qc.invalidateQueries({ queryKey: queryKeys.departments.audit(departmentId) });
    },
  });
}
