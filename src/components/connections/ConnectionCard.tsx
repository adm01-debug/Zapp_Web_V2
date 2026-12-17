import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button, MotionButton } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Smartphone, MoreVertical, Archive, Copy, QrCode, Wifi, WifiOff,
  Star, Clock, Loader2, RefreshCw, History, Link2, Settings,
  BatteryCharging, BatteryLow, BatteryMedium, BatteryFull, FileClock, HeartPulse, KeyRound, SlidersHorizontal,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/ui/use-toast';
import { motion } from 'framer-motion';
import { useUserRole } from '@/hooks/system/useUserRole';
import { BusinessHoursIndicator } from './BusinessHoursIndicator';
import { ConnectionDisconnectDialog } from './ConnectionDisconnectDialog';
import { ConnectionDeleteDialog } from './ConnectionDeleteDialog';
import { ConnectionAuditDialog } from './ConnectionAuditDialog';
import { ConnectionCapabilitiesDialog } from './ConnectionCapabilitiesDialog';
import type { WhatsAppConnection } from '@/hooks/inbox/useConnectionsManager';

const statusConfig: Record<string, { label: string; color: string; icon: typeof Wifi }> = {
  connected: { label: 'Conectado', color: 'bg-status-online', icon: Wifi },
  disconnected: { label: 'Desconectado', color: 'bg-status-offline', icon: WifiOff },
  connecting: { label: 'Conectando...', color: 'bg-status-away', icon: RefreshCw },
  pending: { label: 'Aguardando QR', color: 'bg-status-away', icon: QrCode },
  qr_pending: { label: 'Aguardando QR', color: 'bg-status-away', icon: QrCode },
};

interface ConnectionCardProps {
  connection: WhatsAppConnection;
  syncingHistory: string | null;
  disconnecting?: boolean;
  onShowQrCode: (c: WhatsAppConnection) => void;
  onCopyId: (id: string) => void;
  onDisconnect: (c: WhatsAppConnection) => void | boolean | Promise<void | boolean>;
  onSetDefault: (id: string) => void;
  onDelete: (c: WhatsAppConnection) => void;
  onBusinessHours: (id: string, name: string) => void;
  onQueues: (id: string, name: string) => void;
  onSettings: (instanceName: string, name: string) => void;
  onSyncHistory: (connection: WhatsAppConnection) => void;
  /** Provedor atual recusou o histórico (Evolution GO): esconde a ação. */
  historyNotSupported?: boolean;
  /** Health check por conexão (staff/admin). Ausente = item não aparece. */
  onHealthCheck?: (connection: WhatsAppConnection) => void;
  /** id da conexão com health check em andamento. */
  checkingHealth?: string | null;
}

export function ConnectionCard({
  connection, syncingHistory, disconnecting = false,
  onShowQrCode, onCopyId, onDisconnect, onSetDefault, onDelete,
  onBusinessHours, onQueues, onSettings, onSyncHistory,
  historyNotSupported = false, onHealthCheck, checkingHealth,
}: ConnectionCardProps) {
  const status = statusConfig[connection.status] || statusConfig.disconnected;
  const StatusIcon = status.icon;

  // Exclusão de conexão é destrutiva (apaga a instância na Evolution e o
  // vínculo local): só admin vê o item. As duas ações destrutivas passam por
  // confirmação — nada executa no primeiro clique.
  const { isAdmin, isSupervisor } = useUserRole();
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [disconnectPending, setDisconnectPending] = useState(false);
  const [disconnectError, setDisconnectError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [capabilitiesOpen, setCapabilitiesOpen] = useState(false);

  // Enquanto o desconectar está em voo (estado `disconnecting` vindo da view),
  // o diálogo fica aberto com o spinner; só fecha quando onDisconnect resolve.
  const handleDisconnectDialogOpenChange = (open: boolean) => {
    if (disconnecting || disconnectPending) return;
    setConfirmDisconnect(open);
    if (!open) setDisconnectError(null);
  };

  const handleConfirmDisconnect = async () => {
    if (disconnecting || disconnectPending) return;
    setDisconnectPending(true);
    setDisconnectError(null);
    try {
      const disconnected = await onDisconnect(connection);
      if (disconnected === false) {
        setDisconnectError('Não foi possível desconectar esta conexão. Verifique o estado e tente novamente.');
        return;
      }
      setConfirmDisconnect(false);
    } catch (error) {
      setDisconnectError(
        error instanceof Error && error.message
          ? error.message
          : 'Não foi possível desconectar esta conexão. Tente novamente.',
      );
    } finally {
      setDisconnectPending(false);
    }
  };

  return (
    <motion.div whileHover={{ y: -2, boxShadow: '0 8px 30px hsl(var(--primary) / 0.1)' }}>
      <Card data-testid="connection-card" className="border border-secondary/20 bg-card hover:border-secondary/40 transition-all min-w-0">
        <CardContent className="p-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <motion.div
                animate={connection.status === 'connecting' ? { rotate: 360 } : {}}
                transition={{ duration: 1, repeat: connection.status === 'connecting' ? Infinity : 0, ease: 'linear' }}
                className={cn('w-12 h-12 shrink-0 rounded-xl flex items-center justify-center', connection.status === 'connected' ? 'bg-whatsapp/10' : 'bg-muted')}
              >
                <Smartphone className={cn('w-6 h-6', connection.status === 'connected' ? 'text-whatsapp' : 'text-muted-foreground')} />
              </motion.div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="truncate font-semibold">{connection.name}</h3>
                  {connection.is_default && <Badge variant="secondary" className="text-xs"><Star className="w-3 h-3 mr-1" />Padrão</Badge>}
                  <Badge variant="outline" className={cn('text-xs',
                    connection.status === 'connected' && 'border-status-online text-status-online',
                    !['connected', 'connecting', 'pending', 'qr_pending'].includes(connection.status) && 'border-status-offline text-status-offline',
                    ['connecting', 'pending', 'qr_pending'].includes(connection.status) && 'border-status-away text-status-away'
                  )}>
                    <StatusIcon className={cn('w-3 h-3 mr-1', connection.status === 'connecting' && 'animate-spin')} />
                    {status.label}
                  </Badge>
                  <BusinessHoursIndicator connectionId={connection.id} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm text-muted-foreground">{connection.phone_number}</p>
                  {connection.battery_level != null && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      {connection.is_plugged ? <BatteryCharging className="w-3.5 h-3.5 text-success" /> :
                       connection.battery_level <= 20 ? <BatteryLow className="w-3.5 h-3.5 text-destructive" /> :
                       connection.battery_level <= 50 ? <BatteryMedium className="w-3.5 h-3.5 text-warning" /> :
                       <BatteryFull className="w-3.5 h-3.5 text-success" />}
                      {connection.battery_level}%
                    </span>
                  )}
                  {(connection.retry_count ?? 0) > 0 && (
                    <Badge variant="outline" className="text-3xs border-warning/30 text-warning">
                      Tentativa {connection.retry_count}/{connection.max_retries || 5}
                    </Badge>
                  )}
                </div>
                {connection.health_status && (
                  <div className="flex flex-wrap items-center gap-2 mt-1" data-testid="connection-health">
                    <span className="relative flex h-2 w-2">
                      {connection.health_status === 'healthy' && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75" />}
                      <span className={cn('relative inline-flex rounded-full h-2 w-2',
                        connection.health_status === 'healthy' && 'bg-success',
                        (connection.health_status === 'degraded' || connection.health_status === 'no_credentials') && 'bg-warning',
                        (connection.health_status === 'error' || connection.health_status === 'timeout' || connection.health_status === 'disconnected') && 'bg-destructive',
                      )} />
                    </span>
                    {/* E13: a checagem grava 'no_credentials' quando a instância não tem
                        credencial própria ou o provedor recusa a que temos (401/403).
                        Não é queda de sessão: mostrar "Desconectado" mandava o admin
                        para o lugar errado. Estado desconhecido segue "Desconectado". */}
                    {connection.health_status === 'no_credentials' && (
                      <KeyRound className="w-3 h-3 text-warning" aria-hidden="true" data-testid="health-no-credentials" />
                    )}
                    <span className="text-3xs text-muted-foreground" data-testid="connection-health-label">
                      {connection.health_status === 'healthy' ? 'Saudável' : connection.health_status === 'degraded' ? 'Degradado' :
                       connection.health_status === 'timeout' ? 'Timeout' : connection.health_status === 'error' ? 'Erro' :
                       connection.health_status === 'no_credentials' ? 'Sem credencial' : 'Desconectado'}
                      {connection.health_response_ms != null && <> · {connection.health_response_ms}ms</>}
                    </span>
                    {connection.health_status === 'no_credentials' && !isAdmin && (
                      <span className="text-3xs text-muted-foreground" data-testid="health-no-credentials-hint">
                        Peça a um administrador para sincronizar a credencial.
                      </span>
                    )}
                    {connection.health_status === 'no_credentials' && isAdmin && connection.status !== 'connected' && (
                      <span className="text-3xs text-muted-foreground" data-testid="health-no-credentials-hint">
                        Clique em Conectar e use “Sincronizar credencial”.
                      </span>
                    )}
                  </div>
                )}
                {connection.last_health_check && !Number.isNaN(new Date(connection.last_health_check).getTime()) && (
                  <p className="text-3xs text-muted-foreground mt-1">
                    Último check {formatDistanceToNow(new Date(connection.last_health_check), { addSuffix: true, locale: ptBR })}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                <Button variant="outline" size="sm" onClick={() => onCopyId(connection.id)}><Copy className="w-4 h-4 mr-2" />Copiar ID</Button>
              </motion.div>
              {connection.status !== 'connected' && isAdmin && (
                <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                  <Button variant="outline" size="sm" onClick={() => onShowQrCode(connection)} className="border-whatsapp text-whatsapp hover:bg-whatsapp hover:text-primary-foreground">
                    <QrCode className="w-4 h-4 mr-2" />Conectar
                  </Button>
                </motion.div>
              )}
              {connection.status !== 'connected' && !isAdmin && (
                <span className="text-xs text-muted-foreground" data-testid="qr-only-admin">Reconexão por QR Code: só admin</span>
              )}
              {connection.status === 'connected' && (
                <motion.div whileHover={{ scale: disconnecting ? 1 : 1.05 }} whileTap={{ scale: disconnecting ? 1 : 0.95 }}>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={disconnecting}
                    aria-busy={disconnecting}
                    className={cn(disconnecting && 'motion-safe:animate-pulse')}
                    onClick={() => setConfirmDisconnect(true)}
                  >
                    {disconnecting
                      ? <><Loader2 className="w-4 h-4 mr-2 motion-safe:animate-spin" />Desconectando…</>
                      : <><WifiOff className="w-4 h-4 mr-2" />Desconectar</>}
                  </Button>
                </motion.div>
              )}

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <MotionButton variant="ghost" size="icon" aria-label={`Ações da conexão ${connection.name}`}><MoreVertical className="w-4 h-4" /></MotionButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => onSetDefault(connection.id)}><Star className="w-4 h-4 mr-2" />Definir como padrão</DropdownMenuItem>
                  {/* QR Code é só admin (regras.md §4.2, 2026-11-03); supervisor vê a conexão mas não pareia. */}
                  {isAdmin && (
                    <DropdownMenuItem onClick={() => onShowQrCode(connection)}><QrCode className="w-4 h-4 mr-2" />Gerar QR Code</DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => onBusinessHours(connection.id, connection.name)}><Clock className="w-4 h-4 mr-2" />Horário de Atendimento</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onQueues(connection.id, connection.name)}><Link2 className="w-4 h-4 mr-2" />Vincular Filas</DropdownMenuItem>
                  {connection.instance_id && (
                    <DropdownMenuItem onClick={() => onSettings(connection.instance_id!, connection.name)}><Settings className="w-4 h-4 mr-2" />Configurações & Perfil</DropdownMenuItem>
                  )}
                  {connection.instance_id && !historyNotSupported && (
                    <DropdownMenuItem disabled={syncingHistory === connection.id} onClick={() => onSyncHistory(connection)}>
                      {syncingHistory === connection.id ? <Loader2 className="w-4 h-4 mr-2 motion-safe:animate-spin" /> : <History className="w-4 h-4 mr-2" />}
                      Sincronizar Histórico
                    </DropdownMenuItem>
                  )}
                  {isSupervisor && onHealthCheck && (
                    <DropdownMenuItem disabled={checkingHealth === connection.id} onClick={() => onHealthCheck(connection)}>
                      {checkingHealth === connection.id ? <Loader2 className="w-4 h-4 mr-2 motion-safe:animate-spin" /> : <HeartPulse className="w-4 h-4 mr-2" />}
                      Checar agora
                    </DropdownMenuItem>
                  )}
                  {isAdmin && (
                    <>
                      {connection.instance_id && (
                        <DropdownMenuItem onClick={() => setAuditOpen(true)}><FileClock className="w-4 h-4 mr-2" />Auditoria da conexão</DropdownMenuItem>
                      )}
                      {/* F60: capacidades declaradas (lidas pelo worker do Multiplix). */}
                      <DropdownMenuItem onClick={() => setCapabilitiesOpen(true)}><SlidersHorizontal className="w-4 h-4 mr-2" />Capacidades de envio</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="text-destructive" onClick={() => setConfirmDelete(true)}><Archive className="w-4 h-4 mr-2" />Desativar</DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </CardContent>
      </Card>

      <ConnectionDisconnectDialog
        open={confirmDisconnect}
        onOpenChange={handleDisconnectDialogOpenChange}
        connectionName={connection.name}
        phoneNumber={connection.phone_number}
        pending={disconnecting || disconnectPending}
        errorMessage={disconnectError ?? undefined}
        onConfirm={handleConfirmDisconnect}
      />
      {isAdmin && (
        <ConnectionDeleteDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          connectionName={connection.name}
          onConfirm={() => onDelete(connection)}
        />
      )}
      {isAdmin && (
        <ConnectionAuditDialog
          open={auditOpen}
          onOpenChange={setAuditOpen}
          connectionName={connection.name}
          instanceId={connection.instance_id ?? null}
          connectionId={connection.id}
        />
      )}
      {/* Monta só aberto: cada abertura relê o jsonb atual antes do merge. */}
      {isAdmin && capabilitiesOpen && (
        <ConnectionCapabilitiesDialog
          open={capabilitiesOpen}
          onOpenChange={setCapabilitiesOpen}
          connectionId={connection.id}
          connectionName={connection.name}
        />
      )}
    </motion.div>
  );
}
