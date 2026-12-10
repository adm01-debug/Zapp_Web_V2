/**
 * CV-124 / CV-125 — Avaliação do supervisor na aba IA da Inbox.
 *
 * Supervisor/admin dá a nota (1 a 5) da conversa e marca momentos de aprendizado numa
 * mensagem específica. O vendedor dono da conversa só lê: nota, quem avaliou e o que foi
 * marcado (coaching sem reler o histórico inteiro). Sem nota e sem marcação, quem não é
 * supervisor não vê o card. A RLS é quem decide: a UI só espelha.
 */
import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { AlertTriangle, ClipboardCheck, Loader2, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useUserRole } from '@/hooks/system/useUserRole';
import { useConversationScoreRecord } from '@/hooks/copilot/useConversationScoreRecord';
import { LEARNING_TAG_LABELS, useLearningMoments, type LearningTag } from '@/hooks/copilot/useLearningMoments';
import { SectionCard } from '../tabs/SectionCard';
import type { Message } from '@/types/chat';

const NOTAS = [1, 2, 3, 4, 5] as const;
const MAX_MENSAGENS = 15;

interface SupervisorReviewCardProps {
  contactId: string;
  messages: Message[];
}

function resumo(texto: string): string {
  const limpo = texto.replace(/\s+/g, ' ').trim();
  return limpo.length > 60 ? `${limpo.slice(0, 57)}...` : limpo || '(sem texto)';
}

export function SupervisorReviewCard({ contactId, messages }: SupervisorReviewCardProps) {
  const { isSupervisor } = useUserRole();
  const nota = useConversationScoreRecord(contactId);
  const momentos = useLearningMoments(contactId);

  const [notaEscolhida, setNotaEscolhida] = useState<number | null>(null);
  const [messageId, setMessageId] = useState('');
  const [tag, setTag] = useState<LearningTag | ''>('');
  const [notas, setNotas] = useState('');

  const candidatas = useMemo(
    () => messages.filter((m) => m.content?.trim()).slice(-MAX_MENSAGENS).reverse(),
    [messages],
  );
  const textoPorId = useMemo(() => new Map(messages.map((m) => [m.id, m.content] as const)), [messages]);

  const carregando = nota.isLoading || momentos.isLoading;
  const semNada = !nota.registro && momentos.momentos.length === 0;
  // Vendedor sem nota e sem marcação: nada para mostrar.
  if (!isSupervisor && !carregando && !nota.isError && !momentos.isError && semNada) return null;

  const valorNota = notaEscolhida ?? nota.registro?.score ?? 0;
  const podeSalvarNota = isSupervisor && notaEscolhida !== null && notaEscolhida !== nota.registro?.score;
  const podeMarcar = isSupervisor && messageId !== '' && tag !== '' && !momentos.isSaving;

  const marcar = async () => {
    if (!podeMarcar) return;
    try {
      await momentos.marcar({ messageId, tag, notes: notas });
      setMessageId('');
      setTag('');
      setNotas('');
    } catch {
      // O toast de erro já saiu no onError do hook.
    }
  };

  return (
    <SectionCard
      icon={ClipboardCheck}
      title="Avaliação do supervisor"
      subtitle="Nota da conversa e momentos marcados para coaching"
      tone="yellow"
    >
      <div data-testid="supervisor-review-card" className="flex flex-col gap-4">
        {carregando && (
          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 motion-safe:animate-spin" /> Carregando avaliação...
          </p>
        )}

        {(nota.isError || momentos.isError) && (
          <p role="alert" data-testid="supervisor-review-error" className="text-xs text-destructive flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            Não foi possível carregar a avaliação.
            <button
              type="button"
              className="font-semibold text-primary hover:underline"
              onClick={() => { void nota.refetch(); void momentos.refetch(); }}
            >
              Tentar novamente
            </button>
          </p>
        )}

        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-foreground">Nota da conversa</p>
          <div role="radiogroup" aria-label="Nota da conversa" className="flex items-center gap-1">
            {NOTAS.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={valorNota === n}
                aria-label={`Nota ${n}`}
                disabled={!isSupervisor}
                onClick={() => setNotaEscolhida(n)}
                className={cn('p-0.5 rounded disabled:cursor-default', isSupervisor && 'hover:scale-110 transition-transform')}
              >
                <Star className={cn('w-5 h-5', n <= valorNota ? 'fill-warning text-warning' : 'text-muted-foreground')} />
              </button>
            ))}
            {isSupervisor && (
              <Button
                type="button"
                size="sm"
                className="ml-2"
                disabled={!podeSalvarNota || nota.isSaving}
                onClick={() => notaEscolhida !== null && nota.salvarNota(notaEscolhida)}
              >
                {nota.isSaving ? 'Salvando...' : 'Salvar nota'}
              </Button>
            )}
          </div>
          {nota.registro ? (
            <p className="text-3xs text-muted-foreground">
              Atualizada em {format(new Date(nota.registro.updated_at), 'dd/MM/yyyy HH:mm')}
            </p>
          ) : (
            !carregando && <p className="text-3xs text-muted-foreground">Ainda sem nota.</p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-foreground">Momentos marcados</p>
          {momentos.momentos.length === 0 ? (
            !carregando && <p className="text-3xs text-muted-foreground">Nenhum momento marcado.</p>
          ) : (
            <ul className="flex flex-col gap-2" data-testid="learning-moments-list">
              {momentos.momentos.map((m) => (
                <li key={m.id} className="rounded-lg border border-border bg-muted/20 p-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{LEARNING_TAG_LABELS[m.tag] ?? m.tag}</span>
                    <span className="text-3xs text-muted-foreground shrink-0">
                      {format(new Date(m.created_at), 'dd/MM HH:mm')}
                    </span>
                  </div>
                  {textoPorId.has(m.message_id) && (
                    <p className="mt-1 italic text-muted-foreground">"{resumo(textoPorId.get(m.message_id) ?? '')}"</p>
                  )}
                  {m.notes && <p className="mt-1 text-foreground/80">{m.notes}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>

        {isSupervisor && (
          <div className="flex flex-col gap-2 border-t border-border pt-3" data-testid="learning-moment-form">
            <p className="text-xs font-medium text-foreground">Marcar momento de aprendizado</p>
            <Select value={messageId} onValueChange={setMessageId}>
              <SelectTrigger aria-label="Mensagem a marcar" className="w-full text-xs">
                <SelectValue placeholder="Escolha a mensagem" />
              </SelectTrigger>
              <SelectContent>
                {candidatas.length === 0 && (
                  <div className="px-2 py-1.5 text-xs text-muted-foreground">Sem mensagens carregadas.</div>
                )}
                {candidatas.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.sender === 'agent' ? 'Vendedor' : 'Cliente'}: {resumo(m.content)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={tag} onValueChange={(v) => setTag(v as LearningTag)}>
              <SelectTrigger aria-label="Etiqueta" className="w-full text-xs">
                <SelectValue placeholder="Etiqueta" />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(LEARNING_TAG_LABELS) as LearningTag[]).map((t) => (
                  <SelectItem key={t} value={t}>{LEARNING_TAG_LABELS[t]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Textarea
              aria-label="Nota do momento"
              placeholder="Observação (opcional)"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              rows={2}
              maxLength={500}
              className="text-xs"
            />
            <Button type="button" size="sm" disabled={!podeMarcar} onClick={() => { void marcar(); }}>
              {momentos.isSaving ? 'Marcando...' : 'Marcar momento'}
            </Button>
          </div>
        )}
      </div>
    </SectionCard>
  );
}
