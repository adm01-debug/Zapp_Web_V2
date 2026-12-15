import { ShieldCheck, ShieldAlert, ShieldQuestion, Loader2, AlertCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useUserRole } from '@/hooks/system/useUserRole';
import {
  useContactConsentHistory,
  useSetContactConsent,
  CONSENT_LABEL,
  CONSENT_SOURCE_LABEL,
  type ConsentStatus,
} from '@/hooks/crm/useContactConsentHistory';
import { cn } from '@/lib/utils';

const STATUS_OPCOES: ConsentStatus[] = ['granted', 'unknown', 'revoked'];

const STATUS_ESTILO: Record<ConsentStatus, { classe: string; Icone: typeof ShieldCheck }> = {
  granted: { classe: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', Icone: ShieldCheck },
  unknown: { classe: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300', Icone: ShieldQuestion },
  revoked: { classe: 'border-destructive/40 bg-destructive/10 text-destructive', Icone: ShieldAlert },
};

function dataHora(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

interface ContactConsentPanelProps {
  contactId: string;
  /** Estado atual em `contacts.consent_status`. `null`/ausente = desconhecido. */
  consentStatus?: string | null;
  className?: string;
}

/**
 * CS1 — consentimento LGPD do contato: estado atual, troca (só admin) e a trilha
 * de quem mudou o quê e quando (`contact_consent_history`).
 */
export function ContactConsentPanel({ contactId, consentStatus, className }: ContactConsentPanelProps) {
  const { isAdmin } = useUserRole();
  const atual: ConsentStatus = (consentStatus === 'granted' || consentStatus === 'revoked') ? consentStatus : 'unknown';
  const estilo = STATUS_ESTILO[atual];
  const { data: historico = [], isPending, isError } = useContactConsentHistory(contactId);
  const carregando = isPending;
  const trocar = useSetContactConsent();

  return (
    <section className={cn('space-y-4', className)} aria-label="Consentimento LGPD">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-[15px] font-medium text-[hsl(var(--contacts-ink))]">Consentimento LGPD</h3>
          <p className="text-xs text-[hsl(var(--contacts-muted))]">
            Base legal para mensagens ativas. Toda mudança fica registrada com autor e data.
          </p>
        </div>
        <Badge variant="outline" className={cn('gap-1', estilo.classe)} data-testid="consent-status-atual">
          <estilo.Icone className="h-3.5 w-3.5" />
          {CONSENT_LABEL[atual]}
        </Badge>
      </header>

      {isAdmin ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Alterar consentimento">
          {STATUS_OPCOES.map(status => (
            <Button
              key={status}
              size="sm"
              variant={status === atual ? 'default' : 'outline'}
              disabled={trocar.isPending || status === atual}
              onClick={() => trocar.mutate({ contactId, status })}
              data-testid={`consent-btn-${status}`}
            >
              {trocar.isPending && trocar.variables?.status === status && <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" />}
              {CONSENT_LABEL[status]}
            </Button>
          ))}
        </div>
      ) : (
        <p className="text-xs text-[hsl(var(--contacts-muted))]" data-testid="consent-somente-leitura">
          Somente administradores podem alterar o consentimento. O histórico abaixo é consulta.
        </p>
      )}

      <div>
        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[hsl(var(--contacts-muted))]">
          Histórico de consentimento
        </h4>
        {isError ? (
          <p className="flex items-start gap-2 text-sm text-destructive" data-testid="consent-historico-erro">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            Não foi possível carregar o histórico. Isto é falha de consulta, não ausência de registro.
          </p>
        ) : carregando ? (
          <div className="flex items-center gap-2 text-sm text-[hsl(var(--contacts-muted))]">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
          </div>
        ) : historico.length === 0 ? (
          <p className="text-sm text-[hsl(var(--contacts-muted))]" data-testid="consent-historico-vazio">
            Nenhuma mudança registrada. O estado atual é o valor original do cadastro.
          </p>
        ) : (
          <ol className="space-y-2" data-testid="consent-historico">
            {historico.map(item => (
              <li key={item.id} className="rounded-lg border border-[hsl(var(--contacts-line))] px-3 py-2 text-sm">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[hsl(var(--contacts-muted))]">{item.from_status ? CONSENT_LABEL[item.from_status] : '—'}</span>
                  <span aria-hidden className="text-[hsl(var(--contacts-quiet))]">→</span>
                  <strong className="font-medium text-[hsl(var(--contacts-ink))]">{CONSENT_LABEL[item.to_status]}</strong>
                  <span className="ml-auto text-xs text-[hsl(var(--contacts-muted))]">{dataHora(item.changed_at)}</span>
                </div>
                <div className="mt-0.5 text-xs text-[hsl(var(--contacts-muted))]">
                  {item.changed_by_name ?? (item.changed_by ? 'Usuário removido' : 'Automático')}
                  {' · '}
                  {CONSENT_SOURCE_LABEL[item.source]}
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
