import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';
import { useRequestDepartmentAccess } from '@/hooks/team-chat/useRequestDepartmentAccess';

/**
 * "Pedir acesso" no bloqueio "Conteúdo Protegido".
 *
 * Quem está fora do departamento e NÃO tem código de convite não tinha caminho
 * nenhum dentro do produto — a tela mandava procurar um administrador por fora.
 * Aqui o pedido vira notificação para os responsáveis do departamento e linha de
 * auditoria, pela RPC `request_department_access` (ver
 * `useRequestDepartmentAccess`).
 *
 * Mora em componente próprio, como o `EnterDepartmentByCode`: o painel monta o
 * card SÓ no early-return `!isChannelMember`, então quem já é membro não paga o
 * custo do hook.
 *
 * Depois do pedido o botão fica desabilitado: um segundo clique criaria outra
 * rodada de notificações e outra linha de auditoria para o mesmo pedido. E a
 * confirmação diz que o PEDIDO foi registrado, não que alguém foi avisado — a
 * RPC não informa quantos responsáveis existem (departamento sem admin nem
 * supervisor notifica ninguém e responde sucesso igual).
 */
export function RequestDepartmentAccess({ departmentId }: { departmentId: string }) {
  const requestMutation = useRequestDepartmentAccess();

  return (
    <div className="w-full max-w-xs space-y-2">
      <p className="text-xs text-center text-muted-foreground">Não tem código?</p>
      <Button
        variant="outline"
        className="w-full"
        disabled={requestMutation.isPending || requestMutation.isSuccess}
        onClick={() => requestMutation.mutate({ departmentId })}
      >
        {requestMutation.isPending
          ? <Loader2 className="w-4 h-4 motion-safe:animate-spin" aria-hidden />
          : 'Pedir acesso'}
      </Button>
      {requestMutation.isSuccess && (
        <p role="status" className="text-xs text-center text-muted-foreground">
          Pedido de acesso registrado.
        </p>
      )}
      {requestMutation.error != null && (
        <p role="alert" className="text-xs text-center text-destructive">
          {(requestMutation.error as Error).message}
        </p>
      )}
    </div>
  );
}
