import { useMutation } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * Pedido de acesso a um departamento do qual o usuário NÃO é membro.
 *
 * Até aqui o bloqueio "Conteúdo Protegido" do `TeamChatPanel` só oferecia o
 * código de convite (`useRedeemDepartmentInvite`): quem não tinha código ficava
 * sem caminho dentro do produto e tinha de procurar um admin por fora. A RPC
 * `request_department_access(p_department_id uuid)` (SECURITY DEFINER) já existia
 * no banco e nenhuma tela chamava.
 *
 * O que a RPC faz no servidor: resolve a identidade com `current_profile_id()`,
 * confere que o departamento existe, cria uma `notifications` para CADA perfil
 * `admin`/`supervisor` daquele departamento e grava
 * `department_audit_logs(action = 'access_requested')`.
 *
 * Ela responde `{ok:true}` ou `{ok:false, error}` com HTTP 200 — a recusa tem de
 * ser lida do corpo, senão passaria como sucesso (mesmo contrato de
 * `accept_department_invite`).
 *
 * IMPORTANTE para a tela: a resposta NÃO diz quantos responsáveis foram
 * avisados. Um departamento sem nenhum perfil admin/supervisor registra a
 * auditoria e não notifica ninguém, com o mesmo `{ok:true}`. Por isso o card que
 * chama este hook confirma apenas que o PEDIDO foi registrado — nunca afirma que
 * alguém foi notificado.
 */
export const REQUEST_DEPARTMENT_ACCESS_ERROR_MESSAGES: Record<string, string> = {
  not_authenticated: 'Sessão expirada. Entre novamente.',
  department_not_found: 'Departamento não encontrado',
};

export function useRequestDepartmentAccess() {
  return useMutation({
    mutationFn: async ({ departmentId }: { departmentId: string }) => {
      const { data, error } = await supabase.rpc('request_department_access', {
        p_department_id: departmentId,
      });
      if (error) throw error;
      const result = (data ?? null) as unknown as { ok?: boolean; error?: string } | null;
      if (!result?.ok) {
        const raw = result?.error ?? 'request_department_access_failed';
        throw new Error(
          REQUEST_DEPARTMENT_ACCESS_ERROR_MESSAGES[raw] ?? 'Não foi possível enviar o pedido de acesso',
        );
      }
      return true;
    },
    // Sem invalidação de cache de propósito: o pedido não concede acesso nem muda
    // nada que esta tela leia. O que muda é a caixa de notificações dos
    // responsáveis — de outros usuários, não deste.
  });
}
