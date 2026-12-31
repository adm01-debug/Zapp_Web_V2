import { useCallback, useState } from 'react';
import type { ConversationTab } from '@/components/inbox/chat/ConversationTabs';
import { resolverAbaAtiva, type TabState } from '@/components/inbox/resolveActiveTab';

/**
 * Escopo da aba ativa da conversa (refazer 1, ponto 2): "trocar o canal deve
 * filtrar — a consulta e o erro por canal".
 *
 * Extração dedicada do estado de aba que vivia inline na RealtimeInboxView
 * (mesma regra do `resolverAbaAtiva`: preferência restaurada do reload vale
 * para a sessão; escolha do usuário ancora no contato e volta a `chat` ao
 * trocar de conversa). O hook sela a aba como filtro:
 *
 * - `scopeKey` (`contato:aba`) identifica a consulta/erro vigentes — trocar a
 *   aba troca o escopo, então busca e erro de uma aba nunca vazam para outra;
 * - `isChatScope` diz se o painel de erro das mensagens pode aparecer: ele
 *   pertence à aba de chat; nas demais abas o erro fica guardado no escopo e
 *   a aba mostra o próprio conteúdo (antes o alerta de mensagens cobria
 *   qualquer aba ativa).
 */
export interface ConversationTabScope {
  /** Aba efetiva (já resolvida contra o contato selecionado). */
  activeTab: ConversationTab;
  /** Troca a aba e ancora a escolha no contato atual. */
  setActiveTab: (tab: ConversationTab) => void;
  /** `contato:aba` — chave do escopo vigente de busca + erro. */
  scopeKey: string;
  /** Verdadeiro quando o escopo vigente é a aba de chat. */
  isChatScope: boolean;
}

export function useConversationTabScope(
  selectedContactId: string | null,
  externalTab: ConversationTab,
  setExternalTab: (tab: ConversationTab) => void,
): ConversationTabScope {
  const [tabState, setTabState] = useState<TabState>(() => ({
    contactId: null,
    tab: externalTab,
    restaurada: true,
  }));

  const activeTab: ConversationTab = resolverAbaAtiva(tabState, selectedContactId);

  const setActiveTab = useCallback(
    (tab: ConversationTab) => {
      setTabState({ contactId: selectedContactId, tab, restaurada: false });
      setExternalTab(tab);
    },
    [selectedContactId, setExternalTab],
  );

  const scopeKey = `${selectedContactId ?? 'sem-contato'}:${activeTab}`;

  return { activeTab, setActiveTab, scopeKey, isChatScope: activeTab === 'chat' };
}
