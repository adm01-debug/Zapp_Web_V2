import { useEffect } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { fmtInt } from '@/components/talkx/talkxShared';
import { useMultiplixSendConnections } from '@/hooks/integrations/useMultiplixSendConnections';

const AUTOMATICA = 'auto';

interface MultiplixConnectionPickerProps {
  /** Conexão escolhida; `null` = automática (o worker escolhe, como antes do F60). */
  value: string | null;
  onChange: (connectionId: string | null) => void;
  /** Tamanho do texto da mensagem, para o aviso de `max_chars` declarado. */
  messageLength: number;
}

/**
 * F60 — "Conexão de envio" do compositor do Multiplix. A lista já vem filtrada
 * pelo departamento do operador (`useMultiplixSendConnections`). Falha ou lista
 * vazia nunca bloqueia o disparo: "Automática" continua disponível.
 */
export function MultiplixConnectionPicker({ value, onChange, messageLength }: MultiplixConnectionPickerProps) {
  const { data, isLoading, isError } = useMultiplixSendConnections();
  const connections = data ?? [];
  const chosen = value ? connections.find((c) => c.id === value) ?? null : null;

  // A conexão escolhida caiu (ou saiu do escopo) desde a escolha: volta para
  // automática em vez de mandar um id que o worker não vai usar.
  useEffect(() => {
    if (value && data && !data.some((c) => c.id === value)) onChange(null);
  }, [value, data, onChange]);

  const maxChars = chosen?.capabilities.max_chars;
  const overMaxChars = typeof maxChars === 'number' && Number.isFinite(maxChars) && messageLength > maxChars;

  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-muted-foreground">Conexão de envio</span>
      <Select
        value={value ?? AUTOMATICA}
        onValueChange={(next) => onChange(next === AUTOMATICA ? null : next)}
        disabled={isLoading}
      >
        <SelectTrigger aria-label="Conexão de envio" className="w-full">
          <SelectValue placeholder="Automática" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={AUTOMATICA}>Automática</SelectItem>
          {connections.map((c) => (
            <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      {isLoading && <p className="text-2xs text-muted-foreground">Carregando conexões…</p>}
      {isError && (
        <p role="alert" className="text-2xs text-destructive">
          Não foi possível carregar as conexões. O disparo segue pela conexão automática.
        </p>
      )}
      {!isLoading && !isError && connections.length === 0 && (
        <p className="text-2xs text-muted-foreground">
          Nenhuma conexão conectada disponível para você. O disparo usa a conexão automática.
        </p>
      )}
      {overMaxChars && (
        <p role="status" className="text-2xs text-warning">
          A conexão {chosen?.name} aceita até {fmtInt(maxChars as number)} caracteres por mensagem
          (a sua tem {fmtInt(messageLength)}). O disparo fica travado até o texto caber nessa conexão.
        </p>
      )}
    </div>
  );
}
