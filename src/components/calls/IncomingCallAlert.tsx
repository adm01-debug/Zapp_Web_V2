import { useState, useEffect, useRef, forwardRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Phone, PhoneOff, Video } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { CallDialog } from './CallDialog';
import { useIncomingCallListener, type IncomingCall } from '@/hooks/communication/useIncomingCallListener';
import { CallChannelBadge } from './CallChannelBadge';
import { useCallChannels } from '@/hooks/calls/useCallChannels';
import { ROTULO_IGNORAR_WHATSAPP } from '@/lib/calls/WhatsAppCallAdapter';
import { deveTocar, proximoToque, type EstadoDeToque } from '@/lib/calls/toqueDaChamada';
import { useTerminoRemoto } from '@/hooks/calls/useTerminoRemoto';
import { useAcoesDoAlerta } from '@/hooks/calls/useAcoesDoAlerta';
import { useFotoDoContato } from '@/hooks/calls/useFotoDoContato';
import { useNotificationSettings } from '@/hooks/system/useNotificationSettings';
import { useCallSession } from '@/providers/CallSessionProvider';
import { cn } from '@/lib/utils';

import { getLogger } from '@/lib/logger';
const log = getLogger('IncomingCallAlert');

/**
 * Teto de ganho do toque da chamada recebida (achado B10 / etapa S45 do plano
 * `docs/plans/PLANO_CONTROLES_VOLUME_SIDEBAR_50_ETAPAS_2026-10-07.md`).
 *
 * O toque soa em `soundVolume/100 * RING_GAIN_CAP` — no MÁXIMO 20 % de ganho, bem
 * abaixo do ganho cheio dos outros alertas do sistema.
 *
 * **MOTIVO (histórico; não há justificativa registrada).** O valor nasceu no commit
 * gerado `eb269c0b5` ("Som alerta som operou", 20/03/2026), quando o ganho FIXO de
 * `0.15` passou a acompanhar `settings.soundVolume` — `soundVolume/100 * 0.2`. Nem o
 * commit, nem ADR, nem doc do projeto explicam a escolha do 0,2. O plano de controles
 * de volume registra este teto como intencionalidade **NÃO confirmada** (B10 + decisão
 * D09): o dono ainda não respondeu se quer mudar e o padrão combinado é **MANTER**.
 * Não mexa neste valor sem decisão do dono; o cartão Q10 só documenta e prova o
 * comportamento atual (teste em `__tests__/IncomingCallAlert.volume.test.tsx`).
 */
export const RING_GAIN_CAP = 0.2;

/**
 * ÂNCORA (não unificar): o toque da chamada entrante é um **alerta**, não mídia de
 * conversa. Sai por WebAudio (oscilador → gain → `ctx.destination`) com o ganho vindo de
 * `settings.soundVolume` — o mesmo caminho de `utils/notificationSound*.ts` — e o
 * `AudioContext` aqui é uma instância PRÓPRIA.
 *
 * O controle de volume das mídias (`mediaVolumeStore` / `lib/mediaVolumeElement.ts`)
 * nunca deve ser plugado neste componente: quem abaixa o áudio do cliente não pode, sem
 * querer, silenciar a chamada que está entrando. A separação é garantida por teste em
 * `src/components/inbox/__tests__/MediaVolume.test.tsx` (E38–E41).
 */

/**
 * R2-CALL-006 (#282) — identidade do alerta em cena.
 *
 * O `callId` (a linha de `calls` do provedor) é a chave FORTE: é a mesma que o
 * término remoto observa (`useTerminoRemoto`). Sem ele, o id da própria
 * notificação ainda distingue um alerta do outro.
 */
function identidadeDaChamada(chamada: IncomingCall): string {
  return chamada.callId || chamada.id;
}

export const IncomingCallAlert = forwardRef<HTMLDivElement>(
  function IncomingCallAlert(_props, ref) {
  // T75: o banner desce do topo com mola e o icone pulsa. Sob
  // `prefers-reduced-motion` o banner aparece no lugar e o icone para de pulsar.
  const reduzirMovimento = useReducedMotion();
  const { incomingCall, dismissCall } = useIncomingCallListener();
  const { settings: notifSettings, isQuietHours } = useNotificationSettings();
  // Atender/ignorar são encaminhados pelo CANAL da notificação
  // (`useAcoesDoAlerta`): WhatsApp executa o contrato local daquele canal (grava
  // o desfecho e abre a conversa) e NUNCA fala com o SIP; VoIP continua na
  // máquina da sessão. O componente não conhece nem um nem outro.
  const { atender, ignorar } = useAcoesDoAlerta();
  const { voip, whatsapp, rotuloLinhaWhatsApp } = useCallChannels();
  // O provedor da sessão é a fonte única de "esta chamada acabou" (T28/R2-CALL-006).
  const { session } = useCallSession();
  // Foto do contato que está ligando (paridade com o alerta da V3): lida da
  // tabela `contacts` sob a RLS do agente; sem foto (ou com erro), iniciais.
  const fotoDoContato = useFotoDoContato(incomingCall?.contact_id);
  // T28: quando o outro lado desliga, a linha em `calls` encerra a sessao e o alerta
  // sai de cena sozinho (o listener para de entrega-la).
  useTerminoRemoto(incomingCall?.callId);
  /**
   * R2-CALL-006 (#282): o estado "atendido" pertence à CHAMADA, não à tela. Um
   * booleano solto sobrevivia ao fim da notificação e a ligação seguinte abria
   * direto no diálogo da anterior — com `initialStatus="answered"`, sem nunca ter
   * tocado. Guardar a identidade ATENDIDA faz o diálogo valer só enquanto ela
   * ainda é a notificação em cena: outra ligação (ou nenhuma) cai no alerta.
   */
  const [chamadaAtendida, setChamadaAtendida] = useState<string | null>(null);
  const identidadeEmCena = incomingCall ? identidadeDaChamada(incomingCall) : null;
  const showDialog = identidadeEmCena !== null && chamadaAtendida === identidadeEmCena;

  /**
   * Foto que não carrega não pode virar um quadrado vazio: a falha fica ancorada
   * na identidade da chamada EM CENA, então a próxima ligação volta a tentar a
   * foto dela. (Sem `setState` síncrono em efeito, que o lint do projeto reprova.)
   */
  const [fotoFalhouEm, setFotoFalhouEm] = useState<string | null>(null);
  const mostrarFoto = fotoDoContato !== null && fotoFalhouEm !== identidadeEmCena;

  /**
   * R2-CALL-006 (#282): quem sabe que a chamada acabou é o PROVEDOR. Sem
   * acompanhar o estado terminal dele, a notificação ficava na tela (e o toque,
   * alto) por uma ligação já encerrada — o listener só solta a notificação no
   * dismiss do agente. Aqui: encerrada a MESMA chamada SEM ter sido atendida (o
   * outro lado desligou/cancelou enquanto tocava), a notificação sai de cena. A
   * chamada ATENDIDA continua com o diálogo, que mostra o próprio desfecho.
   */
  const encerradaSemAtender =
    incomingCall?.callId != null
    && session.sessionId === incomingCall.callId
    && session.status === 'ended'
    && session.answeredAt === null;

  useEffect(() => {
    if (encerradaSemAtender) dismissCall();
  }, [encerradaSemAtender, dismissCall]);
  // O canal vem do próprio chamado: quem chega com `whatsapp_connection_id` é WhatsApp;
  // sem ele, a linha é a do VoIP.
  const canal = incomingCall?.whatsapp_connection_id ? 'whatsapp' : 'voip';
  const capacidade = canal === 'whatsapp' ? whatsapp : voip;
  /**
   * Estado do toque na máquina PURA da etapa T27: a chamada chegando é o
   * `INVITE_RECEIVED`; quando ela sai da tela (atendida, recusada, timeou ou o outro
   * lado desligou) o listener para de entregá-la e o toque para. Quem decide o
   * desfecho continua sendo a máquina da sessão — aqui só se decide se SOA.
   */
  const [toque, setToque] = useState<EstadoDeToque>('parado');

  useEffect(() => {
    setToque((atual) => proximoToque(atual, incomingCall ? 'INVITE_RECEIVED' : 'TIMEOUT'));
  }, [incomingCall]);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Play ringtone only if sound is enabled and not in quiet hours
  useEffect(() => {
    const soundAllowed = notifSettings.soundEnabled && !isQuietHours();
    // Não basta estar tocando: o canal precisa poder RECEBER (etapa T27).
    if (incomingCall && !showDialog && soundAllowed && deveTocar(toque) && capacidade.canReceive) {
      try {
        const ctx = new AudioContext();
        // A chamada chega pelo Realtime, não por um gesto do usuário: o navegador cria
        // o AudioContext SUSPENSO e o toque fica MUDO, sem erro nenhum. Os outros dois
        // caminhos de alerta (`notificationSounds`, chat interno) já retomam — aqui faltava.
        // E retomar não basta quando a aba ainda não recebeu NENHUMA interação (aí o navegador
        // ignora o resume em silêncio): nesse caso retomamos no primeiro gesto — a única janela
        // que o navegador oferece.
        const retomar = () => {
          if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
        };
        retomar();
        document.addEventListener('pointerdown', retomar);
        document.addEventListener('keydown', retomar);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 440;
        const vol = (notifSettings.soundVolume ?? 70) / 100 * RING_GAIN_CAP;
        gain.gain.value = vol;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();

        const interval = setInterval(() => {
          gain.gain.value = gain.gain.value > 0 ? 0 : vol;
        }, 500);

        return () => {
          clearInterval(interval);
          document.removeEventListener('pointerdown', retomar);
          document.removeEventListener('keydown', retomar);
          osc.stop();
          void ctx.close();
        };
      } catch (err) { log.error('Unexpected error in IncomingCallAlert:', err); }
    }
  }, [incomingCall, showDialog, notifSettings.soundEnabled, notifSettings.soundVolume, isQuietHours, toque, capacidade.canReceive]);

  // O timeout de toque NÃO mora mais aqui: quem conta os 30s é a máquina da sessão
  // (provider). O alerta só reage — quando a chamada sai de `ringing_in` o listener
  // deixa de entregá-la e o `if (!incomingCall) return null` abaixo o remove. Nada de
  // decidir desfecho por tempo na UI.

  const handleAnswer = () => {
    const notificacao = incomingCall;
    if (!notificacao) return;
    // O estado "atendido" só abre com o desfecho VÁLIDO da operação do canal
    // alvo (o id da notificação, não a sessão corrente): falhou a gravação local,
    // o alerta não finge que a chamada foi atendida.
    const identidadeDaNotificacao = identidadeDaChamada(notificacao);
    void atender(notificacao).then((resultado) => {
      if (resultado.ok) setChamadaAtendida(identidadeDaNotificacao);
    });
  };

  const handleDecline = () => {
    const notificacao = incomingCall;
    // Ignorar silencia o PRÓPRIO alerta na hora; o desfecho é do canal.
    dismissCall();
    if (notificacao) void ignorar(notificacao);
  };

  const handleDialogEnd = () => {
    setChamadaAtendida(null);
    dismissCall();
  };

  const getInitials = (name: string) => {
    return name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  };

  if (!incomingCall) return null;

  if (showDialog) {
    return (
      <CallDialog
        open={true}
        onOpenChange={(open) => { if (!open) handleDialogEnd(); }}
        contact={{
          id: incomingCall.contact_id || undefined,
          name: incomingCall.contact_name,
          phone: incomingCall.contact_phone,
        }}
        direction="inbound"
        whatsappConnectionId={incomingCall.whatsapp_connection_id || undefined}
        existingCallId={incomingCall.callId}
        initialStatus="answered"
        onAnswer={() => {}}
        onEnd={handleDialogEnd}
      />
    );
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={reduzirMovimento ? false : { y: -100, opacity: 0, scale: 0.9 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={reduzirMovimento ? undefined : { y: -100, opacity: 0, scale: 0.9 }}
        transition={reduzirMovimento ? { duration: 0 } : { type: 'spring', stiffness: 300, damping: 25 }}
        className="fixed top-4 right-4 z-[9999] w-80"
      >
        <div className="bg-card border border-border rounded-2xl shadow-2xl overflow-hidden">
          {/* Pulsing header */}
          <div className={cn(
            "px-4 py-3 flex items-center gap-2 text-sm font-medium text-primary-foreground",
            incomingCall.is_video
              ? "bg-info"
              : "bg-success"
          )}>
            <motion.div
              animate={reduzirMovimento ? undefined : { scale: [1, 1.2, 1] }}
              transition={reduzirMovimento ? undefined : { repeat: Infinity, duration: 1.5 }}
            >
              {incomingCall.is_video ? <Video className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
            </motion.div>
            {incomingCall.is_video ? 'Chamada de vídeo' : 'Chamada de voz'}
            <CallChannelBadge
              linha={whatsapp.canReceive || whatsapp.canDial ? rotuloLinhaWhatsApp : null}
              channel={canal}
              motivo={capacidade.reason ?? null}
              className="ml-auto bg-primary-foreground/20 text-primary-foreground"
            />
          </div>

          {/* Contact info */}
          <div className="p-4 flex items-center gap-3">
            <Avatar className="h-12 w-12">
              {mostrarFoto ? (
                <img
                  src={fotoDoContato ?? undefined}
                  // Decorativa: o nome do contato é lido no texto ao lado.
                  alt=""
                  data-testid="foto-do-contato"
                  className="h-full w-full object-cover"
                  onError={() => setFotoFalhouEm(identidadeEmCena)}
                />
              ) : (
                <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                  {getInitials(incomingCall.contact_name)}
                </AvatarFallback>
              )}
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-foreground truncate">
                {incomingCall.contact_name}
              </p>
              <p className="text-sm text-muted-foreground truncate">
                {incomingCall.contact_phone}
              </p>
            </div>
          </div>

          {/* Actions: o que aparece depende da capacidade REAL do canal (T23/T27). */}
          <div className="px-4 pb-4 flex gap-2">
            <Button
              variant="destructive"
              className="flex-1 gap-2"
              onClick={handleDecline}
            >
              <PhoneOff className="h-4 w-4" />
              {canal === 'whatsapp' ? ROTULO_IGNORAR_WHATSAPP : 'Recusar'}
            </Button>
            {capacidade.canReceive ? (
            <Button
              className={cn(
                "flex-1 gap-2 text-primary-foreground",
                incomingCall.is_video
                  ? "bg-info hover:bg-info/90"
                  : "bg-success hover:bg-success/90"
              )}
              onClick={handleAnswer}
            >
              <Phone className="h-4 w-4" />
              Atender
            </Button>
            ) : null}
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
});
