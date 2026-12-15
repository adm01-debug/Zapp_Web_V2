/**
 * CV-137 — Registrar o desfecho da venda (fechou / perdeu) na aba IA da Inbox.
 *
 * Grava em `copilot_outcomes` com o vendedor logado (RLS: `seller_id = auth.uid()`); o
 * supervisor lê todos. Valor do pedido só para "Fechou"; segmento é opcional.
 */
import { useState } from 'react';
import { format } from 'date-fns';
import { AlertTriangle, Flag, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatBRL } from '@/lib/formatters';
import { useCopilotOutcome, OUTCOME_LABELS, type OutcomeKind } from '@/hooks/copilot/useCopilotOutcome';
import { SectionCard } from '../tabs/SectionCard';

interface ConversationOutcomeCardProps {
  contactId: string;
}

export function ConversationOutcomeCard({ contactId }: ConversationOutcomeCardProps) {
  const { desfechos, isLoading, isError, refetch, registrando, registrar } = useCopilotOutcome(contactId);
  const [aberto, setAberto] = useState<OutcomeKind | null>(null);
  const [valor, setValor] = useState('');
  const [segmento, setSegmento] = useState('');

  const confirmar = () => {
    if (!aberto) return;
    const numero = valor.trim() === '' ? null : Number(valor.replace(',', '.'));
    registrar(
      { outcome: aberto, dealValue: numero, segment: segmento },
      {
        onSuccess: () => {
          setAberto(null);
          setValor('');
          setSegmento('');
        },
      },
    );
  };

  return (
    <SectionCard icon={Flag} title="Desfecho da venda" subtitle="Registre se esta conversa fechou ou perdeu" tone="green">
      <div data-testid="outcome-card" className="flex flex-col gap-3">
        {isLoading && (
          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" /> Carregando desfechos...
          </p>
        )}
        {isError && (
          <p role="alert" className="text-xs text-destructive flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            Não foi possível carregar os desfechos.
            <button type="button" className="font-semibold text-primary hover:underline" onClick={() => { void refetch(); }}>
              Tentar novamente
            </button>
          </p>
        )}

        {!isLoading && !isError && desfechos.length === 0 && (
          <p className="text-3xs text-muted-foreground">Nenhum desfecho registrado.</p>
        )}
        {desfechos.length > 0 && (
          <ul className="flex flex-col gap-1" data-testid="outcome-list">
            {desfechos.map((d) => (
              <li key={d.id} className="text-xs flex items-center justify-between gap-2">
                <span className="font-semibold">
                  {OUTCOME_LABELS[d.outcome]}
                  {d.deal_value !== null && ` · ${formatBRL(d.deal_value)}`}
                  {d.segment && ` · ${d.segment}`}
                </span>
                <span className="text-3xs text-muted-foreground shrink-0">{format(new Date(d.created_at), 'dd/MM/yyyy')}</span>
              </li>
            ))}
          </ul>
        )}

        {aberto ? (
          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <p className="text-xs font-medium">{aberto === 'closed' ? 'Registrar venda fechada' : 'Registrar venda perdida'}</p>
            {aberto === 'closed' && (
              <Input
                aria-label="Valor do pedido"
                inputMode="decimal"
                placeholder="Valor do pedido em R$ (opcional)"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                className="text-xs"
              />
            )}
            <Input
              aria-label="Segmento"
              placeholder="Segmento do cliente (opcional)"
              value={segmento}
              onChange={(e) => setSegmento(e.target.value)}
              maxLength={80}
              className="text-xs"
            />
            <div className="flex gap-2">
              <Button type="button" size="sm" disabled={registrando} onClick={confirmar}>
                {registrando ? 'Registrando...' : 'Confirmar'}
              </Button>
              <Button type="button" size="sm" variant="ghost" disabled={registrando} onClick={() => setAberto(null)}>
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setAberto('closed')}>Fechou</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setAberto('lost')}>Perdeu</Button>
          </div>
        )}
      </div>
    </SectionCard>
  );
}
