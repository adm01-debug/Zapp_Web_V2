import { useEffect } from 'react';

import { useAuth } from '@/hooks/auth/useAuth';
import { drainOfflineSendQueue, isOfflineQueueDurable, listOfflineQueueForCurrentUser } from '@/services/outbound-message.service';

/**
 * Drenagem da fila offline na ABERTURA do app (SL-070 — item 025).
 *
 * O evento `online` sozinho não cobre o cenário do usuário que compõe offline,
 * FECHA a aba e reabre já com rede: nenhum `online` dispara e a mensagem fica
 * parada no IndexedDB até a próxima queda/volta de rede (ou para sempre).
 *
 * A fila é POR USUÁRIO: o efeito só drena quando há sessão autenticada — nunca
 * antes do login, nem depois do logout. A checagem de rede e o dedupe ficam na
 * própria fila (`drainOfflineQueueOnOpen`/`drain`): offline não é tentativa
 * perdida e a chave estável `clientMessageId` impede entrega dupla.
 *
 * E009: além da abertura, a fila também tenta sair quando a aba volta a ficar
 * visível (troca de aba, volta do app no celular — onde `online` pode não
 * disparar), e a falha transitória reagenda sozinha dentro da própria fila.
 *
 * E009: com o driver de MEMÓRIA (navegador sem IndexedDB / modo privado) tudo que
 * está pendente some ao fechar a aba — nesse caso o usuário é avisado pelo
 * `beforeunload` em vez de perder a mensagem em silêncio.
 */
export function useOfflineSendQueueDrain(): void {
  const { session } = useAuth();
  const userId = session?.user?.id ?? null;

  useEffect(() => {
    if (!userId) return;
    void drainOfflineSendQueue();

    const drenarSeVisivel = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      void drainOfflineSendQueue();
    };
    document.addEventListener('visibilitychange', drenarSeVisivel);

    return () => {
      document.removeEventListener('visibilitychange', drenarSeVisivel);
    };
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    // Fila durável (IndexedDB) sobrevive ao fechamento: nada a avisar. A checagem
    // vem antes de qualquer espera — é o caso de todo dia, e não custa timer.
    if (isOfflineQueueDurable()) return;
    let cancelado = false;
    const pedirConfirmacao = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Navegadores antigos só mostram o diálogo com returnValue preenchido.
      event.returnValue = 'Há mensagens aguardando envio nesta aba. Não feche para não perdê-las.';
      return event.returnValue;
    };

    const instalar = async () => {
      const pendentes = await listOfflineQueueForCurrentUser().catch(() => []);
      if (cancelado || pendentes.length === 0) return;
      window.addEventListener('beforeunload', pedirConfirmacao);
    };
    void instalar();

    return () => {
      cancelado = true;
      window.removeEventListener('beforeunload', pedirConfirmacao);
    };
  }, [userId]);
}
