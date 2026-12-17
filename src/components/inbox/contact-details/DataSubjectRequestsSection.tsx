/**
 * DataSubjectRequestsSection — "Direitos do titular (LGPD)" no painel do contato.
 *
 * O pedido de titular (portabilidade e exclusão, art. 18 da LGPD) não tinha
 * nenhuma tela: as RPCs `export_contact_data`, `request_contact_erasure` e
 * `process_contact_data_subject_request` nascem na migration
 * `20261212180000_lgpd2_portabilidade_e_exclusao_a_pedido.sql`.
 *
 * Regras que a tela respeita:
 * - o portão de papel fica no CORPO, não no cabeçalho: o Radix desmonta conteúdo
 *   fechado, então nenhum hook de papel/banco roda antes de o atendente abrir a
 *   seção (mesma regra das seções vizinhas). Quem não é gestão vê o porquê em
 *   vez de botões que o banco recusaria (`is_admin_or_supervisor`);
 * - pedir exclusão NÃO apaga nada — registra com prazo de 15 dias;
 * - a decisão de anonimizar é irreversível e passa por confirmação explícita,
 *   porque o banco anonimiza contato e mensagens em definitivo.
 */
import { AlertCircle, Download, ShieldCheck, ShieldOff } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useUserRole } from '@/hooks/system/useUserRole';
import { useDataSubjectRequests } from '@/hooks/crm/useDataSubjectRequests';
import { SidebarSection } from './sidebar/SidebarSection';
import { SidebarEmpty } from './sidebar/SidebarEmpty';

interface SectionProps {
  contactId: string;
  index: number;
}

const STATUS_LABEL: Record<string, string> = {
  pending: 'Pendente',
  completed: 'Anonimizado',
  rejected: 'Recusado',
};

function formatDate(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('pt-BR');
}

function DataSubjectRequestsBody({ contactId }: { contactId: string }) {
  // O banco libera exportar/decidir para `is_admin_or_supervisor`; a tela tem de
  // casar com isso, senão o supervisor vê "sem permissão" para o que ele PODE fazer.
  const { isAdmin, isSupervisor } = useUserRole();
  const { isAdmin } = useUserRole();
  const {
    requests, isLoading, isError, refetch,
    exportData, isExporting,
    requestErasure, isRequesting,
    decide, isDeciding,
  } = useDataSubjectRequests(contactId, true);

  const pending = requests.filter((request) => request.status === 'pending');

  if (!isAdmin && !isSupervisor) {
  if (!isAdmin) {
    return (
      <SidebarEmpty
        cause="lgpd-sem-permissao"
        icon={<ShieldCheck />}
        message="Só a gestão pode exportar ou excluir dados de titular."
      />
    );
  }

  return (
    <div className="space-y-3 pt-1">
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm" variant="outline" disabled={isExporting}
          onClick={() => { void exportData().catch(() => undefined); }}
        >
          <Download className="mr-1 h-3.5 w-3.5" aria-hidden />
          {isExporting ? 'Exportando…' : 'Exportar dados'}
        </Button>
        <Button
          size="sm" variant="outline" disabled={isRequesting}
          onClick={() => { void requestErasure().catch(() => undefined); }}
        >
          <ShieldOff className="mr-1 h-3.5 w-3.5" aria-hidden />
          {isRequesting ? 'Registrando…' : 'Solicitar exclusão'}
        </Button>
      </div>

      {isLoading ? (
        <Skeleton className="h-16 w-full" />
      ) : isError ? (
        <div className="flex items-center justify-between gap-2 rounded-md border border-destructive/30 p-2 text-xs text-destructive">
          <span className="flex items-center gap-1">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden /> Não foi possível ler os pedidos.
          </span>
          <Button size="sm" variant="ghost" onClick={() => { void refetch(); }}>Tentar de novo</Button>
        </div>
      ) : requests.length === 0 ? (
        <SidebarEmpty cause="lgpd-sem-pedidos" icon={<ShieldCheck />} message="Nenhum pedido de titular registrado" />
      ) : (
        <ul className="space-y-2">
          {requests.slice(0, 8).map((request) => (
            <li key={request.id} className="rounded-md border p-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">
                  {request.kind === 'erasure' ? 'Exclusão' : 'Exportação'}
                </span>
                <Badge variant={request.status === 'completed' ? 'secondary' : 'outline'}>
                  {STATUS_LABEL[request.status] ?? request.status}
                </Badge>
              </div>
              <p className="mt-1 text-muted-foreground">
                Pedido em {formatDate(request.requested_at)} · prazo {formatDate(request.due_at)}
                {request.decided_at ? ` · decidido em ${formatDate(request.decided_at)}` : ''}
              </p>
              {request.reason ? <p className="mt-1 italic text-muted-foreground">“{request.reason}”</p> : null}
              {request.status === 'pending' ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    size="sm" disabled={isDeciding}
                    onClick={() => {
                      const confirmed = window.confirm(
                        'Anonimizar o contato e as mensagens é irreversível: nome, telefone, e-mail, endereço e notas saem, e o texto das mensagens vira marcador. Confirmar?',
                      );
                      if (!confirmed) return;
                      void decide({ requestId: request.id, decision: 'completed' }).catch(() => undefined);
                    }}
                  >
                    Anonimizar
                  </Button>
                  <Button
                    size="sm" variant="outline" disabled={isDeciding}
                    onClick={() => { void decide({ requestId: request.id, decision: 'rejected' }).catch(() => undefined); }}
                  >
                    Recusar
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {pending.length > 0 ? (
        <p className="text-[11px] text-muted-foreground">
          {pending.length === 1 ? '1 pedido dentro do prazo' : `${pending.length} pedidos dentro do prazo`} — o titular tem resposta em até 15 dias (LGPD art. 19).
        </p>
      ) : null}
    </div>
  );
}

export function DataSubjectRequestsSection({ contactId, index }: SectionProps) {
  return (
    <SidebarSection
      index={index}
      value="lgpd"
      tone="purple"
      icon={<ShieldCheck />}
      title="Direitos do titular (LGPD)"
      subtitle="Portabilidade, exclusão e prazo de 15 dias"
    >
      <DataSubjectRequestsBody contactId={contactId} />
    </SidebarSection>
  );
}
