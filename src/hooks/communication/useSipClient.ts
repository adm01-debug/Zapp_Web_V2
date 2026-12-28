import { useState, useRef, useCallback, useEffect } from 'react';
import { useAuth } from '@/hooks/auth/useAuth';
import { getLogger } from '@/lib/logger';
import { supabase } from '@/integrations/supabase/client';
import { useSipConnection } from '../sip/useSipConnection';
import { criarFilaDePersistencia, type CallEndOutcome } from '@/lib/calls/persistence';
import { phoneQueryVariants, pickUniquePhoneMatch } from '@/lib/calls/phone';
import { SipCallAdapter } from '@/lib/calls/adapters/SipCallAdapter';
import { provisionarSip } from '@/lib/calls/sipProvisioning';
import { claimLeadership, isLeader } from '@/lib/calls/tabLeaderStore';
import { useMicrophoneGuard } from './useMicrophoneGuard';
import { useTabLeaderRole } from './useTabLeaderRole';
import { useCallEngineSink } from './useCallEngineSink';
import { CallEngine } from '@/lib/calls/adapters/CallEngine';
import type { EngineStatus } from '@/lib/calls/adapters/CallEngine';
import type { AdapterDirection } from '@/lib/calls/adapters/CallAdapter';

export type { SipStatus } from '../sip/useSipConnection';
export type CallStatus = EngineStatus;
export type CallDirection = AdapterDirection;

const log = getLogger('SipClient');
/**
 * Onda 0-T do plano de remoção do Bitrix24 (`docs/audits/PLANO_REMOCAO_BITRIX24_2026-11-28.md`):
 * sem provedor SIP próprio, a linha não é mais pedida no login nem na eleição de aba — só
 * pelo clique "Reconectar linha". Sem isto, 1 admin recebia 503 `SIP_NOT_CONFIGURED` todo dia
 * e não havia nenhuma ligação atendida. `false` é o desligamento reversível (`git revert`).
 */
const PROVISIONAMENTO_AUTOMATICO_LIGADO: boolean = false;
/** Promoção a líder dentro desta janela após o clique é fruto do clique (jitter ≤ 120 ms). */
const PEDIDO_EXPLICITO_JANELA_MS = 2_000;

/**
 * T09: estado espelhado do motor, cronômetro, toast e conexão. T11: o banco é
 * gravado por `upsert_my_call` (mesmo id nas 3 gravações) — `useCalls` sai. T12: `onEnd` recebe o desfecho fino do fim (quem encerrou + o código SIP).
 */
export function useSipClient(onEnd?: (outcome: CallEndOutcome) => void) {
  const [callStatus, setCallStatus] = useState<CallStatus>('idle');
  const [callDuration, setCallDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [currentNumber, setCurrentNumber] = useState('');
  const [callDirection, setCallDirection] = useState<CallDirection | null>(null);
  // T11: a linha no banco (= `sessionId` da máquina) e a direção fora do estado
  // (o sink é memoizado: `directionRef` evita closure velha).
  const [currentCallId, setCurrentCallId] = useState<string | null>(null);
  const [filaDePersistencia] = useState(() => criarFilaDePersistencia()); // D3: ordem de chamada = ordem de gravação
  const directionRef = useRef<CallDirection | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopTimer = useCallback(() => { if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; } }, []);
  // Idempotente de propósito: um `Established` reemitido (re-INVITE/reconexão) não pode somar um
  // SEGUNDO intervalo — com dois, o cronômetro anda 2x por segundo e o `stopTimer` mata só um deles.
  const startTimer = useCallback(() => { stopTimer(); setCallDuration(0); timerRef.current = setInterval(() => setCallDuration(p => p + 1), 1000); }, [stopTimer]);
  // T14: correspondência só por E.164 completo (nunca por sufixo de 8 dígitos).
  const findContactByPhone = useCallback(async (phone: string): Promise<string | null> => {
    const variants = phoneQueryVariants(phone);
    if (variants.length === 0) return null;
    try {
      const { data } = await supabase.from('contacts').select('id, phone')
        .or(variants.map(v => `phone.eq.${v}`).join(',')).limit(5);
      return pickUniquePhoneMatch(data ?? [], phone);
    } catch {
      return null;
    }
  }, []);
  const sink = useCallEngineSink({
    setCallStatus, setCallDirection, setCurrentNumber, setIsMuted, setCurrentCallId,
    directionRef, startTimer, stopTimer, findContactByPhone, filaDePersistencia, onEnd,
  });

  // Lazy init (não `useRef`): o motor é criado uma vez e nunca lido em render.
  const [engine] = useState(() => new CallEngine(new SipCallAdapter(log)));
  useEffect(() => { engine.bind(sink); }, [engine, sink]);
  const handleInvitation = useCallback((invitation: Parameters<CallEngine['handleInvitation']>[0]) => engine.handleInvitation(invitation), [engine]);
  const { sipStatus, sipReason, setSipReason, uaRef, connect, disconnect } = useSipConnection(handleInvitation);

  // T17: o microfone é conferido ANTES de discar E de atender — este é o funil
  // real dos dois caminhos (o painel VoIP chama o SIP direto, sem passar pelo
  // provider). Sem isto a negativa virava "Erro ao ligar" genérico.
  const { micReason, garantirMicrofone } = useMicrophoneGuard();
  // O `sessionId` vem do provider: é o id da linha e o mesmo do evento `DIAL`.
  const makeCall = useCallback(async (number: string, sessionId?: string) => {
    if (!(await garantirMicrofone())) return;
    engine.makeCall(number, uaRef.current, sipStatus === 'registered', sessionId);
  }, [engine, sipStatus, uaRef, garantirMicrofone]);
  const hangUp = useCallback(() => engine.hangUp(), [engine]);
  const toggleMute = useCallback(() => engine.toggleMute(), [engine]);
  const sendDTMF = useCallback((digit: string) => engine.sendDTMF(digit), [engine]);
  const acceptIncomingCall = useCallback(async () => { if (await garantirMicrofone()) await engine.accept(); }, [engine, garantirMicrofone]);
  const rejectIncomingCall = useCallback(async () => { await engine.reject(); }, [engine]);

  // Explícito (botão "reconectar") ignora a trava "SIP não configurado"; a aba
  // líder, ao assumir, respeita a trava (sem 503 a cada carregamento) — e só age
  // quando `PROVISIONAMENTO_AUTOMATICO_LIGADO` (Onda 0-T: desligado).
  // Sem sessão (tela de login) `get-sip-password` responde 401 e virava toast falso.
  // A ref é atualizada no efeito de login ABAIXO, que roda DEPOIS do de transição:
  // uma promoção no mesmo render do login vê a ref ainda vazia e não pede a linha.
  const userId = useAuth().user?.id ?? null;
  const userIdRef = useRef(userId);

  // A busca da senha pertence ao usuário que a pediu: se ele saiu (ou trocou)
  // enquanto `get-sip-password` respondia, a credencial chega tarde e é descartada
  // — senão a linha voltava a registrar na tela de login, sem usuário.
  const connectWithStoredCredentials = useCallback(async ({ ignorarTrava = true }: { ignorarTrava?: boolean } = {}) => {
    const dono = userIdRef.current;
    if (!dono) return;
    const config = await provisionarSip({ ignorarTrava });
    if (!config || userIdRef.current !== dono) return;
    await connect(config);
  }, [connect]);

  // Clique do usuário ("Reconectar linha"). Aba já líder: provisiona na hora,
  // ignorando a trava. Aba ainda não líder: reivindica a liderança e marca o
  // pedido — a promoção que vier em seguida (jitter de até 120 ms) é deste
  // clique e ignora a trava; uma promoção automática fora da janela a respeita.
  const pedidoExplicitoAteRef = useRef(0);
  const reconectarLinha = useCallback(async () => {
    if (isLeader()) { await connectWithStoredCredentials({ ignorarTrava: true }); return; }
    pedidoExplicitoAteRef.current = Date.now() + PEDIDO_EXPLICITO_JANELA_MS;
    claimLeadership();
  }, [connectWithStoredCredentials]);

  // Fila das desconexões (papel e usuário): quem conecta espera a anterior —
  // enquanto o `disconnect()` aguarda unregister/stop, `uaRef` segue preenchido e
  // o `connect()` seria descartado pela guarda de UA único.
  const desconexaoPendenteRef = useRef<Promise<void>>(Promise.resolve());

  // T20: só a TRANSIÇÃO de papel age (o papel de nascença não conecta). Os
  // callbacks vão numa ref dentro do hook — a identidade deles não agenda o
  // efeito, então não há loop de disconnect a cada render.
  const tabRole = useTabLeaderRole({
    onBecameLeader: () => {
      // `userId` é o deste render (o callback é renovado a cada commit). Troca de
      // usuário ainda não processada pelo efeito de usuário (logout ou login no
      // mesmo render da promoção): quem decide é aquele efeito.
      const explicito = Date.now() <= pedidoExplicitoAteRef.current;
      pedidoExplicitoAteRef.current = 0;
      // Onda 0-T: promoção automática não pede a linha; só o clique "Reconectar linha".
      if (!explicito && !PROVISIONAMENTO_AUTOMATICO_LIGADO) return;
      if (!userId || userIdRef.current !== userId) return;
      void desconexaoPendenteRef.current.then(() => {
        if (isLeader() && userIdRef.current) void connectWithStoredCredentials({ ignorarTrava: explicito });
      });
    },
    onBecameFollower: () => {
      desconexaoPendenteRef.current = desconexaoPendenteRef.current.then(() => disconnect());
      void desconexaoPendenteRef.current.then(() => { if (!isLeader()) setSipReason('line_in_use_other_tab'); });
    },
  });

  // Logout (ou troca de usuário na mesma aba): a linha registrada é do usuário
  // anterior — derruba antes. Com `PROVISIONAMENTO_AUTOMATICO_LIGADO` (Onda 0-T:
  // desligado) o login não pede a linha: fica só o caminho explícito do clique
  // "Reconectar linha" (`reconectarLinha` → `connectWithStoredCredentials`).
  useEffect(() => {
    const anterior = userIdRef.current;
    userIdRef.current = userId;
    if (anterior === userId) return;
    if (anterior) desconexaoPendenteRef.current = desconexaoPendenteRef.current.then(() => disconnect());
    if (!PROVISIONAMENTO_AUTOMATICO_LIGADO) return;
    if (!userId || (!anterior && tabRole !== 'leader')) return;
    const alvo = userId;
    void desconexaoPendenteRef.current.then(() => {
      if (userIdRef.current === alvo && isLeader()) void connectWithStoredCredentials({ ignorarTrava: false });
    });
  }, [userId, tabRole, connectWithStoredCredentials, disconnect]);

  useEffect(() => () => { stopTimer(); engine.dispose(); }, [stopTimer, engine]);

  return {
    sipStatus, sipReason, micReason, callStatus, callDuration, isMuted, currentNumber, callDirection, currentCallId,
    connect, connectWithStoredCredentials, reconectarLinha, disconnect, makeCall, hangUp, toggleMute, sendDTMF,
    acceptIncomingCall, rejectIncomingCall, garantirMicrofone,
  };
}
