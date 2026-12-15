/**
 * X048 (TL-106) — estado dos serviços que o Talk X consome, para a Visão geral
 * aplicar o estado "Conexão WhatsApp desconectada" com o botão ligado.
 *
 * `whatsapp.connected` responde "existe conexão ativa?" com a MESMA checagem que
 * o restante do app já usa para essa pergunta
 * (`whatsapp_connections` com `status = 'connected'`, `limit(1)`):
 * `useCatalogSendReadiness` (catálogo) e `useOnboardingChecklist` (onboarding).
 *
 * O valor é tri-estado de propósito:
 *  - `true`  → existe conexão ativa;
 *  - `false` → a consulta RESPONDEU e não existe conexão ativa (a tela mostra o estado);
 *  - `null`  → ainda checando (ou a consulta falhou): sem resposta confiável não se
 *              acusa "desconectado" — a tela não inventa um problema que pode não existir.
 *
 * Isolado em `src/hooks` (e não em `src/components`): a camada de apresentação não
 * fala com o Supabase direto.
 *
 * `crm.available` (opt-in com `{ crm: true }`, só nas telas que dependem do CRM —
 * hoje Segmentos): ação `availability` da edge `crm-integration`, aberta a qualquer
 * operador autenticado, que testa o CRM 360 externo e devolve SÓ o booleano.
 * Mesmo tri-estado: a edge responde `false` quando o CRM não respondeu; qualquer
 * falha da própria chamada (401, 429, 503 "não configurado", rede) vira `null` —
 * sem resposta confiável não se acusa "CRM indisponível". Sem o opt-in, `crm`
 * não vem e o painel mostra "Não monitorado" (nenhuma chamada ao CRM externo).
 *
 * Fora desta entrega (não há sinal no código atual, então não foi inventado):
 *  - `realtime`: nenhum canal do módulo expõe o estado da conexão de tempo real.
 */
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { callCRMIntegration } from '@/lib/crmIntegration';

export interface TalkXServiceStatus {
  whatsapp: {
    /** `true` ativa · `false` sem conexão ativa · `null` ainda não se sabe. */
    connected: boolean | null;
  };
  /** Só presente com `{ crm: true }`. */
  crm?: {
    /** `true` CRM 360 respondeu · `false` não respondeu · `null` ainda não se sabe. */
    available: boolean | null;
  };
}

export interface TalkXServiceStatusOptions {
  /** Checa também o CRM 360 (uma chamada à edge `crm-integration` por montagem). */
  crm?: boolean;
}

export function useTalkXServiceStatus(options: TalkXServiceStatusOptions = {}): TalkXServiceStatus {
  const checkCrm = options.crm === true;
  const [connected, setConnected] = useState<boolean | null>(null);
  const [crmAvailable, setCrmAvailable] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      try {
        const { data, error } = await supabase
          .from('whatsapp_connections')
          .select('id')
          .eq('status', 'connected')
          .limit(1);
        if (cancelled) return;
        setConnected(error || !data ? null : data.length > 0);
      } catch {
        // Falha de consulta ≠ "desconectado": fica indeterminado.
        if (!cancelled) setConnected(null);
      }
    };

    void check();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!checkCrm) return undefined;
    let cancelled = false;

    const check = async () => {
      try {
        const { data } = await callCRMIntegration<{ external_reachable?: unknown }>('availability');
        if (cancelled) return;
        const reachable = data?.external_reachable;
        setCrmAvailable(reachable === true ? true : reachable === false ? false : null);
      } catch {
        // Falha da chamada ≠ "CRM indisponível": fica indeterminado.
        if (!cancelled) setCrmAvailable(null);
      }
    };

    void check();
    return () => { cancelled = true; };
  }, [checkCrm]);

  return checkCrm
    ? { whatsapp: { connected }, crm: { available: crmAvailable } }
    : { whatsapp: { connected } };
}
