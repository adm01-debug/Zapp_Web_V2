import type { KeyboardEvent } from 'react';
import { PhoneOutgoing, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CallChannelBadge } from './CallChannelBadge';
import { CallContactCell } from './CallContactCell';
import { CallDirectionCell } from './CallDirectionCell';
import { CallResultCell } from './CallResultCell';
import { toResult, type CallChannel } from '@/lib/calls/callStatus';
import { formatClock, talkSeconds } from '@/lib/calls/duration';
import { formatarDataHora } from '@/lib/calls/historyFormat';
import type { SearchMyCallsRow } from '@/hooks/calls/useMyCalls';

interface CallRowMobileProps {
  row: SearchMyCallsRow;
  selecionada: boolean;
  onSelecionar: (id: string) => void;
  /** T68: Esc na linha selecionada limpa a seleção. */
  onLimparSelecao?: () => void;
  onLigarDeVolta: (row: SearchMyCallsRow) => void;
}

const SELETOR_LINHA = '[data-testid="tel-row-mobile-select"]';

/**
 * T77: linha do histórico no celular (< 640px), em vez da tabela de 7 colunas.
 * Duas linhas: contato e direção; canal, resultado, data e duração. As ações
 * (Ligar de volta / Ouvir gravação) ficam fora do botão de seleção — botão
 * dentro de botão não é permitido — com as mesmas regras da tabela.
 */
export function CallRowMobile({ row, selecionada, onSelecionar, onLimparSelecao, onLigarDeVolta }: CallRowMobileProps) {
  const result = toResult(row);
  const emAndamento = result === 'in_progress' || result === 'ringing';
  const segundos = talkSeconds(row);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    // Enter/Espaço ficam com o clique nativo do <button>.
    if (e.key === 'Escape' && selecionada) {
      e.preventDefault();
      onLimparSelecao?.();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      // Mesma navegação da tabela (T76): setas andam entre as linhas, sem wrap.
      e.preventDefault();
      const linhas = Array.from(e.currentTarget.closest('ul')?.querySelectorAll<HTMLElement>(SELETOR_LINHA) ?? []);
      linhas[linhas.indexOf(e.currentTarget) + (e.key === 'ArrowDown' ? 1 : -1)]?.focus();
    }
  };

  return (
    <li
      data-testid="tel-row-mobile"
      className={`flex items-center gap-2 border-b border-border px-3 py-2 ${
        selecionada ? 'border-l-2 border-l-primary bg-primary/5' : 'border-l-2 border-l-transparent'
      }`}
    >
      <button
        type="button"
        data-testid="tel-row-mobile-select"
        aria-current={selecionada ? 'true' : undefined}
        onClick={() => onSelecionar(row.id)}
        onKeyDown={onKeyDown}
        className="flex min-w-0 flex-1 flex-col gap-1 rounded-md py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex w-full min-w-0 items-center justify-between gap-2">
          <CallContactCell row={row} />
          <CallDirectionCell direction={row.direction} />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pl-[52px] text-xs text-muted-foreground">
          <CallChannelBadge channel={row.channel as CallChannel} />
          <CallResultCell result={result} emAndamento={emAndamento} />
          <span>{formatarDataHora(row.started_at)}</span>
          {/* sem atendimento não tem duração: some, em vez de "00:00" */}
          {segundos !== null && <span>{formatClock(segundos)}</span>}
        </div>
      </button>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          className="h-9 w-9 p-0"
          aria-label={`Ligar de volta para ${row.peer_name || row.contact_name || row.peer_number || 'este número'}`}
          data-testid="tel-row-callback"
          onClick={() => onLigarDeVolta(row)}
        >
          <PhoneOutgoing className="h-4 w-4" />
        </Button>
        {row.recording_status === 'available' && (
          <Button variant="ghost" size="sm" className="h-9 w-9 p-0" aria-label="Ouvir gravação" data-testid="tel-row-play">
            <Play className="h-4 w-4" />
          </Button>
        )}
      </div>
    </li>
  );
}
