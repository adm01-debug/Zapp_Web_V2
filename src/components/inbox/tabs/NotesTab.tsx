import { useState, type ReactNode } from 'react';
import { format, startOfDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Sparkles, FileText, Lightbulb, XCircle, Handshake, Clock, BarChart3, Trash2, CheckSquare, AlertTriangle, RefreshCw, Pencil, type LucideIcon,
} from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { HOVER_REVEAL_TAP } from '../hoverActions';
import { calendarDayKey, parseDayKey } from '@/lib/localDay';
import { toast } from '@/hooks/ui/use-toast';
import {
  useContactNotes, promiseStatusOf, PROMISE_STATUS_LABEL, PROMISE_STATUS_FLOW,
  type ContactNote, type ContactNoteCategory, type PromiseStatus,
} from '@/hooks/crm/useContactNotes';
import { useMyWorkItems, QuickAdd } from '@/integrations/promo-tarefas';
import { useContactSummaryNote } from '@/hooks/crm/useContactSummaryNote';
import { SectionCard } from './SectionCard';
import type { KpiTone } from './KpiStrip';
import { PromessaTarefaRascunho } from '../contact-details/PromessaTarefaRascunho';
import { ImportarPromessasBanner } from '../contact-details/ImportarPromessasBanner';
import type { ConversationTab } from '../chat/ConversationTabs';
import { CATEGORY_META, NOTE_CATEGORY_TO_JOURNEY } from '@/lib/journey/model';

interface NotesTabProps {
  contactId: string;
  /** Troca de aba no chat (origem: ConversationTabContent). "Ver na aba Tarefas" usa `onTabChange('tasks')`. */
  onTabChange?: (tab: ConversationTab) => void;
}

function AddInline({ placeholder, withDueDate, onSave, onCancel }: {
  placeholder: string;
  withDueDate?: boolean;
  onSave: (content: string, dueDate?: string | null) => Promise<void>;
  onCancel: () => void;
}) {
  const [value, setValue] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!value.trim() || saving) return;
    setSaving(true);
    try {
      await onSave(value.trim(), withDueDate && dueDate ? new Date(dueDate).toISOString() : null);
      // Só depois da gravação confirmada o rascunho é descartado.
      setValue('');
      setDueDate('');
    } catch {
      // Gravação falhou: mantém o texto e o formulário aberto (o erro é avisado pelo hook).
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/20 p-2.5">
      <Textarea aria-label={placeholder}
        autoFocus
        value={value}
        placeholder={placeholder}
        rows={2}
        className="text-sm resize-none bg-background"
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
          if ((e.key === 'Enter' && e.ctrlKey) || (e.key === 'Enter' && !e.shiftKey && !withDueDate)) { e.preventDefault(); void submit(); }
        }}
      />
      {withDueDate && (
        <input type="date" aria-label="Prazo" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="h-8 w-40 rounded-md border border-border bg-background px-2 text-xs" />
      )}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={onCancel}>Cancelar</Button>
        <Button size="sm" className="h-7 text-xs" disabled={!value.trim() || saving} onClick={() => void submit()}>Salvar</Button>
      </div>
    </div>
  );
}

interface NoteCategoryCardProps {
  icon: LucideIcon;
  title: string;
  tone: KpiTone;
  notes: ContactNote[];
  category: ContactNoteCategory;
  placeholder: string;
  withDueDate?: boolean;
  currentProfileId?: string;
  onAdd: (content: string, category: ContactNoteCategory, dueDate?: string | null) => Promise<unknown> | void;
  onDelete: (id: string) => void;
  /** Nome acessível da lixeira (botão só com ícone). */
  deleteLabel: string;
  isLoading?: boolean;
  hasError?: boolean;
  renderItem?: (note: ContactNote) => ReactNode;
}

function NoteCategoryCard({ icon, title, tone, notes, category, placeholder, withDueDate, currentProfileId, deleteLabel, isLoading, hasError, onAdd, onDelete, renderItem }: NoteCategoryCardProps) {
  const [adding, setAdding] = useState(false);
  const journeyCat = NOTE_CATEGORY_TO_JOURNEY[category];
  const resolvedIcon = journeyCat ? CATEGORY_META[journeyCat].icon : icon;

  return (
    <SectionCard
      icon={resolvedIcon} title={title} tone={tone} count={notes.length}
      action={!adding ? { label: '+ Adicionar', onClick: () => setAdding(true), variant: 'pill' } : undefined}
    >
      {adding && (
        <AddInline
          placeholder={placeholder}
          withDueDate={withDueDate}
          onCancel={() => setAdding(false)}
          onSave={async (content, dueDate) => {
            // Fecha o editor só após a gravação confirmada: em caso de falha o AddInline
            // mantém o rascunho e o formulário aberto.
            await onAdd(content, category, dueDate);
            setAdding(false);
          }}
        />
      )}

      {isLoading ? (
        <div className="space-y-2" aria-busy="true" data-testid="notes-skeleton">
          <div className="h-12 rounded-lg bg-muted/40 motion-safe:animate-pulse" />
          <div className="h-12 rounded-lg bg-muted/40 motion-safe:animate-pulse" />
        </div>
      ) : (
        <>
          {notes.length === 0 && !adding && !hasError && <p className="text-sm text-muted-foreground py-2">Nenhum registro ainda</p>}
          {hasError && notes.length === 0 && <p className="text-sm text-muted-foreground py-2">Não foi possível carregar.</p>}
          <ul aria-live="polite" className="space-y-2 max-h-[240px] overflow-y-auto scrollbar-thin">
            {notes.map((note) => (
              <li key={note.id} data-testid="note-card" className="group rounded-lg border border-border bg-muted/20 p-2.5">
                {renderItem ? renderItem(note) : (
                  <>
                    <p className="text-sm text-foreground">{note.content}</p>
                    <div className="flex items-center justify-between mt-1.5">
                      <p className="text-xs text-muted-foreground">
                        {format(new Date(note.created_at), "dd MMM yyyy · HH:mm", { locale: ptBR })} · Por: {note.author?.name ?? 'Você'}
                      </p>
                      {note.author_id === currentProfileId && (
                        <button type="button" aria-label={deleteLabel} onClick={() => onDelete(note.id)} className={`${HOVER_REVEAL_TAP} text-destructive shrink-0`}>
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </SectionCard>
  );
}

function ObjectionItem({ note, onDelete, canDelete, deleteLabel }: { note: ContactNote; onDelete: (id: string) => void; canDelete: boolean; deleteLabel: string }) {
  const match = note.content.match(/^\[(.+?)\]\s*(.*)$/);
  const tag = match?.[1];
  const text = match ? match[2] : note.content;
  return (
    <>
      <div className="flex items-center gap-2">
        {tag && <span className="h-5 px-2 rounded-full bg-warning/15 text-warning border border-warning/30 text-2xs font-semibold shrink-0">{tag}</span>}
        <p className="text-sm text-foreground italic">&ldquo;{text}&rdquo;</p>
      </div>
      <div className="flex items-center justify-between mt-1.5">
        <p className="text-xs text-muted-foreground">{format(new Date(note.created_at), "dd MMM yyyy · HH:mm", { locale: ptBR })}</p>
        {canDelete && (
          <button type="button" aria-label={deleteLabel} onClick={() => onDelete(note.id)} className={`${HOVER_REVEAL_TAP} text-destructive shrink-0`}>
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </>
  );
}

/**
 * Data da pendência como o usuário escolheu. O campo é `type="date"`, então o valor gravado é
 * uma data-sem-hora (meia-noite UTC): formatar o instante direto mostraria o dia anterior em
 * UTC-3. Data com hora continua sendo exibida no fuso local.
 */
function noteDueLabel(dueDate: string): string {
  const date = parseDayKey(calendarDayKey(dueDate));
  return date ? format(date, 'dd/MM/yyyy', { locale: ptBR }) : '';
}

/**
 * Promessa vencida = aberta e com prazo num dia ANTERIOR a hoje. O prazo de hoje ainda não
 * venceu. Compara por dia de calendário (mesma leitura de `noteDueLabel`), não pelo instante:
 * a data-sem-hora gravada como meia-noite UTC pareceria vencida um dia antes em UTC-3.
 */
function isPromiseOverdue(note: Pick<ContactNote, 'is_done' | 'due_date'>, now: Date = new Date()): boolean {
  if (note.is_done || !note.due_date) return false;
  const due = parseDayKey(calendarDayKey(note.due_date));
  return !!due && due < startOfDay(now);
}

/** Cor do selo por estado (IA-093). Cancelada fica apagada, cumprida fica verde. */
const PROMISE_STATUS_TONE: Record<PromiseStatus, string> = {
  proposta: 'bg-muted text-muted-foreground border-border',
  confirmada: 'bg-primary/15 text-primary border-primary/30',
  alterada: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30',
  cancelada: 'bg-muted text-muted-foreground border-border line-through',
  cumprida: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
};

function PromiseItem({
  note, onToggle, onDelete, canDelete, deleteLabel, onStatusChange, onDetailsChange, onCreateTask,
}: {
  note: ContactNote;
  onToggle: (note: ContactNote) => void;
  onDelete: (id: string) => void;
  canDelete: boolean;
  deleteLabel: string;
  onStatusChange?: (id: string, status: PromiseStatus) => void;
  onDetailsChange?: (id: string, details: { promise_condition?: string | null; promise_owner_id?: string | null }) => void;
  /** IA-094 — abre o rascunho "promessa → tarefa" (deduplicado por contato+texto). */
  onCreateTask?: (note: ContactNote) => void;
}) {
  const status = promiseStatusOf(note);
  const cancelada = status === 'cancelada';
  const [editando, setEditando] = useState(false);
  const [condicao, setCondicao] = useState(note.promise_condition ?? '');

  const salvarCondicao = () => {
    onDetailsChange?.(note.id, { promise_condition: condicao });
    setEditando(false);
  };

  return (
    <div className="flex items-start gap-2">
      <input
        type="checkbox"
        checked={note.is_done}
        disabled={cancelada || !onStatusChange}
        onChange={() => onToggle(note)}
        aria-label={note.is_done ? 'Desmarcar promessa como concluída' : 'Marcar promessa como concluída'}
        className="mt-0.5 shrink-0"
      />
      <div className="min-w-0 flex-1">
        <p className={cn('text-sm text-foreground', (note.is_done || cancelada) && 'line-through text-muted-foreground')}>{note.content}</p>
        {note.promise_condition && !editando && (
          <p className="text-xs text-muted-foreground mt-0.5" data-testid="promise-condition">Se: {note.promise_condition}</p>
        )}
        {editando && (
          <div className="flex items-center gap-1 mt-1">
            <input
              autoFocus
              value={condicao}
              onChange={(e) => setCondicao(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') salvarCondicao(); if (e.key === 'Escape') setEditando(false); }}
              placeholder="Condição (ex.: se fechar acima de 50 peças)"
              aria-label="Condição do compromisso"
              className="h-7 flex-1 min-w-0 rounded border border-border bg-background px-2 text-xs"
            />
            <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={salvarCondicao}>Salvar</Button>
          </div>
        )}
        <div className="flex items-center justify-between gap-2 mt-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
            <span
              className={cn('h-5 px-2 inline-flex items-center rounded-full border text-2xs font-semibold', PROMISE_STATUS_TONE[status])}
              data-testid="promise-status"
            >
              {PROMISE_STATUS_LABEL[status]}
            </span>
            {note.due_date && <><span>{noteDueLabel(note.due_date)}</span><span aria-hidden="true">·</span></>}
            <span>Por: {note.author?.name ?? 'Você'}</span>
            {note.owner && note.owner.id !== note.author_id && (
              <><span aria-hidden="true">·</span><span data-testid="promise-owner">Resp.: {note.owner.name ?? 'Sem nome'}</span></>
            )}
            {isPromiseOverdue(note) && (
              <span className="h-5 px-2 inline-flex items-center rounded-full bg-destructive/15 text-destructive border border-destructive/30 text-2xs font-semibold">Vencida</span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {onStatusChange && (
              <select
                value={status === 'cumprida' ? 'confirmada' : status}
                onChange={(e) => onStatusChange(note.id, e.target.value as PromiseStatus)}
                aria-label="Estado do compromisso"
                className="h-6 rounded border border-border bg-background px-1 text-2xs text-muted-foreground"
              >
                {PROMISE_STATUS_FLOW.map((st) => <option key={st} value={st}>{PROMISE_STATUS_LABEL[st]}</option>)}
              </select>
            )}
            {onCreateTask && (
              <button type="button" aria-label="Criar tarefa desta promessa" onClick={() => onCreateTask(note)} className={`${HOVER_REVEAL_TAP} text-muted-foreground`}>
                <CheckSquare className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            {onDetailsChange && (
              <button type="button" aria-label="Definir condição do compromisso" onClick={() => setEditando((v) => !v)} className={`${HOVER_REVEAL_TAP} text-muted-foreground`}>
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            {canDelete && (
              <button type="button" aria-label={deleteLabel} onClick={() => onDelete(note.id)} className={`${HOVER_REVEAL_TAP} text-destructive`}>
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Aba Notas (2.8) — 6 cards de CRUD por categoria + pendências (tarefas) + resumo comercial (contacts.notes). */
export function NotesTab({ contactId, onTabChange }: NotesTabProps) {
  const {
    allNotes, addNote, deleteNote, toggleNoteDone, currentProfileId, isLoading, error, refetch,
    setPromiseStatus, setPromiseDetails,
  } = useContactNotes(contactId);
  const { byDue, create: createTask } = useMyWorkItems({ contactId });
  const openTasks = [...byDue.overdue, ...byDue.today, ...byDue.tomorrow, ...byDue.upcoming, ...byDue.noDue];
  const summaryNote = useContactSummaryNote(contactId);
  const [rascunhoTarefa, setRascunhoTarefa] = useState<ContactNote | null>(null);
  const [editingSummary, setEditingSummary] = useState(false);
  const [summaryDraft, setSummaryDraft] = useState('');

  const byCategory = (category: ContactNoteCategory) => allNotes.filter((n) => n.category === category);

  return (
    <div className="flex flex-col gap-4" data-testid="notes-tab">
      <div className="rounded-xl border border-primary/30 bg-primary/10 p-4 flex items-center gap-3">
        <span className="w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center shrink-0">
          <Sparkles className="w-4 h-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">Suas notas, mais resultados</p>
          <p className="text-[13px] text-muted-foreground">Registre informações, compromissos e aprendizados para um atendimento cada vez melhor.</p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          data-testid="notes-query-error"
          className="flex items-center gap-3 rounded-xl border border-destructive/40 bg-destructive/5 px-3 py-2"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
          <p className="text-sm text-foreground">Não foi possível carregar as notas deste contato.</p>
          <Button variant="outline" size="sm" className="ml-auto h-8 gap-1.5" onClick={() => { void refetch(); }}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Tentar novamente
          </Button>
        </div>
      )}

      {/* Sem as notas carregadas a lista de promessas registradas vem vazia e o banner anunciaria tudo como pendente. */}
      {!isLoading && !error && (
        <ImportarPromessasBanner contactId={contactId} promessasRegistradas={byCategory('promise').map((n) => n.content)} />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <NoteCategoryCard
          icon={FileText} title="Notas privadas" tone="blue" category="note" placeholder="Escreva uma nota privada..."
          notes={byCategory('note')} currentProfileId={currentProfileId} deleteLabel="Remover nota" isLoading={isLoading} hasError={!!error}
          onAdd={(content, category) => addNote(content, category)} onDelete={deleteNote}
        />

        <NoteCategoryCard
          icon={Lightbulb} title="Fatos relevantes" tone="yellow" category="fact" placeholder="Ex.: Cliente prefere contato por WhatsApp após 18h"
          notes={byCategory('fact')} currentProfileId={currentProfileId} deleteLabel="Remover fato" isLoading={isLoading} hasError={!!error}
          onAdd={(content, category) => addNote(content, category)} onDelete={deleteNote}
        />

        <NoteCategoryCard
          icon={XCircle} title="Objeções" tone="red" category="objection" placeholder="Ex.: [Preço] Acha o valor alto"
          notes={byCategory('objection')} currentProfileId={currentProfileId} deleteLabel="Remover objeção" isLoading={isLoading} hasError={!!error}
          onAdd={(content, category) => addNote(content, category)} onDelete={deleteNote}
          renderItem={(note) => <ObjectionItem note={note} onDelete={deleteNote} canDelete={note.author_id === currentProfileId} deleteLabel="Remover objeção" />}
        />

        <NoteCategoryCard
          icon={Handshake} title="Promessas feitas" tone="green" category="promise" placeholder="Ex.: Enviar catálogo atualizado" withDueDate
          notes={byCategory('promise')} currentProfileId={currentProfileId} deleteLabel="Remover promessa" isLoading={isLoading} hasError={!!error}
          onAdd={(content, category, dueDate) => addNote(content, category, dueDate)} onDelete={deleteNote}
          renderItem={(note) => (
            <>
              <PromiseItem
                note={note}
                onToggle={toggleNoteDone}
                onDelete={deleteNote}
                canDelete={note.author_id === currentProfileId}
                deleteLabel="Remover promessa"
                onStatusChange={setPromiseStatus}
                onDetailsChange={setPromiseDetails}
                onCreateTask={setRascunhoTarefa}
              />
              {rascunhoTarefa?.id === note.id && (
                <PromessaTarefaRascunho
                  contactId={contactId}
                  promessa={note.content}
                  onClose={() => setRascunhoTarefa(null)}
                />
              )}
            </>
          )}
        />

        <SectionCard icon={Clock} title="Pendências" tone="blue" count={openTasks.length}>
          {/* Etapa 71: sem lista duplicada — resumo + atalho para a aba Tarefas + criação rápida. */}
          <p className="text-sm text-muted-foreground" data-testid="tasks-summary">
            {openTasks.length === 0
              ? 'Nenhuma tarefa aberta com este contato'
              : `${openTasks.length} ${openTasks.length > 1 ? 'tarefas abertas' : 'tarefa aberta'} com este contato`}
          </p>
          <Button variant="outline" size="sm" className="h-8 text-xs self-start" onClick={() => onTabChange?.('tasks')}>
            <CheckSquare className="w-3.5 h-3.5" />
            Ver na aba Tarefas
          </Button>
          <QuickAdd
            onAdd={createTask}
            defaultStatus="todo"
            defaultContactId={contactId}
            placeholder="Nova tarefa para este contato…"
            compact
          />
        </SectionCard>

        <SectionCard
          icon={BarChart3} title="Resumo comercial" tone="blue"
          action={!editingSummary ? { label: 'Editar', onClick: () => { setSummaryDraft(summaryNote.summary); setEditingSummary(true); } } : undefined}
        >
          {editingSummary ? (
            <div className="flex flex-col gap-2">
              <Textarea aria-label="Resumo da conversa" value={summaryDraft} onChange={(e) => setSummaryDraft(e.target.value)} rows={4} className="text-sm resize-none" autoFocus />
              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setEditingSummary(false)}>Cancelar</Button>
                <Button size="sm" className="h-7 text-xs" disabled={summaryNote.isSaving} onClick={async () => {
                  try {
                    await summaryNote.save(summaryDraft);
                    // Só depois da gravação confirmada o editor é fechado.
                    setEditingSummary(false);
                  } catch {
                    // Falhou: mantém o formulário aberto com o texto para o usuário tentar de novo.
                    toast({
                      title: 'Erro ao salvar o resumo comercial',
                      description: 'Não foi possível gravar o resumo. O texto foi mantido para você tentar de novo.',
                      variant: 'destructive',
                    });
                  }
                }}>Salvar</Button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground whitespace-pre-wrap">{summaryNote.summary || 'Nenhum resumo comercial registrado.'}</p>
          )}
        </SectionCard>
      </div>

      <div className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 flex items-center gap-3">
        <span className="w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center shrink-0"><Sparkles className="w-4 h-4" /></span>
        <p className="text-[13px] text-muted-foreground">Transforme conversas em resultados — Mantenha suas notas sempre atualizadas e tenha todo o contexto na hora de falar com o cliente.</p>
      </div>
    </div>
  );
}
