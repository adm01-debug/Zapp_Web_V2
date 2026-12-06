import { useState } from 'react';
import { CheckCircle2, Send, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { useUserRole } from '@/hooks/system/useUserRole';
import type { TalkXTemplate } from '@/hooks/integrations/useTalkXTemplates';

/**
 * X090 — aprovação de template com aprovador.
 *
 * Antes o status era um select livre no editor: qualquer pessoa se autoaprovava.
 * Agora: o autor vê "Enviar para revisão"; admin/supervisor vê "Aprovar" e
 * "Devolver" (com motivo obrigatório quando o template é de outra pessoa), e a
 * tela mostra quem aprovou e quando. As ações que exigem papel ficam ocultas
 * para agente. Tudo passa por `talkx_set_template_status`, que revalida o papel
 * no banco.
 */
export function TalkXTemplateApprovalControl({
  template,
  onStatus,
  busy = false,
  className,
}: {
  template: Pick<TalkXTemplate, 'id' | 'status' | 'approved_by' | 'approved_at' | 'rejection_reason'>;
  onStatus: (params: { id: string; status: 'draft' | 'review' | 'approved'; reason?: string | null }) => void;
  busy?: boolean;
  className?: string;
}) {
  const { isAdmin, isSupervisor } = useUserRole();
  const privilegiado = isAdmin || isSupervisor;
  const [devolvendo, setDevolvendo] = useState(false);
  const [motivo, setMotivo] = useState('');

  const podeEnviar = template.status !== 'review' && template.status !== 'approved';
  const podeAprovar = template.status === 'review';
  const podeDevolver = template.status !== 'draft';

  const statusLabel = { draft: 'Rascunho', review: 'Em revisão', approved: 'Aprovado' }[template.status] ?? template.status;
  return (
    <div
      role="group"
      aria-label="Aprovação do template"
      data-status={template.status}
      className={cn('space-y-2', className)}
    >
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Aprovação · {statusLabel}</p>
      <div className="flex flex-wrap items-center gap-2">
        {podeEnviar && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onStatus({ id: template.id, status: 'review' })}
            className="h-8 px-3 rounded-lg border border-border/70 bg-input/40 inline-flex items-center gap-1.5 text-xs font-semibold hover:bg-muted/50 disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" /> Enviar para revisão
          </button>
        )}
        {privilegiado && podeAprovar && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onStatus({ id: template.id, status: 'approved' })}
            className="h-8 px-3 rounded-lg bg-primary text-white inline-flex items-center gap-1.5 text-xs font-semibold disabled:opacity-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5" /> Aprovar
          </button>
        )}
        {privilegiado && podeDevolver && (
          <button
            type="button"
            disabled={busy}
            onClick={() => { setDevolvendo((v) => !v); setMotivo(''); }}
            className="h-8 px-3 rounded-lg border border-border/70 bg-input/40 inline-flex items-center gap-1.5 text-xs font-semibold hover:bg-dash-red/10 hover:text-dash-red disabled:opacity-50"
          >
            <Undo2 className="w-3.5 h-3.5" /> Devolver
          </button>
        )}
      </div>

      {privilegiado && devolvendo && (
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={motivo}
            onChange={(event) => setMotivo(event.target.value)}
            placeholder="Motivo da devolução (o autor vê)"
            aria-label="Motivo da devolução"
            maxLength={280}
            className="h-8 flex-1 min-w-[200px] rounded-lg border border-border/70 bg-input/40 px-2.5 text-xs"
          />
          <button
            type="button"
            disabled={busy || motivo.trim().length === 0}
            onClick={() => {
              const texto = motivo.trim();
              if (!texto) { toast.error('Escreva o motivo da devolução'); return; }
              onStatus({ id: template.id, status: 'draft', reason: texto });
              setDevolvendo(false);
              setMotivo('');
            }}
            className="h-8 px-3 rounded-lg bg-dash-red text-white text-xs font-semibold disabled:opacity-40"
          >
            Confirmar devolução
          </button>
        </div>
      )}

      {template.status === 'approved' && (
        <p className="text-3xs text-muted-foreground">
          {template.approved_at
            ? `Aprovado em ${new Date(template.approved_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}${template.approved_by ? ' por um admin/supervisor' : ''}`
            : 'Aprovado.'}
        </p>
      )}
      {template.status === 'draft' && template.rejection_reason && (
        <p className="text-3xs text-dash-red">Devolvido: {template.rejection_reason}</p>
      )}
    </div>
  );
}
