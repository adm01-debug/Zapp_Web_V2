import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { log } from '@/lib/logger';
import { ContactService } from '@/services/contact.service';
import { openContactChat } from '@/lib/openContactChat';
import { guardarBroadcastPendente } from '@/lib/broadcastPendente';
import {
  lerDestinoDeepLink,
  temDestinoDeepLink,
  urlSemDestinoDeepLink,
} from '@/lib/deepLinkZapp';

/**
 * Consome o link externo que abre o Zapp com destinatário e mensagem prontos.
 *
 * Sem isto o emissor manda `?view=inbox&telefone=?&texto=?` e o Zapp ignora a
 * query: a conversa não abre e a mensagem se perde. A navegação passa pelo
 * mesmo caminho de qualquer outro link (`onNavigate`), então a URL e o histórico
 * ficam coerentes.
 */
export function EntradaDeepLinkZapp({ onNavigate }: { onNavigate: (view: string) => void }) {
  // O mesmo link pode ser processado por dois eventos seguidos (montagem e
  // `zapp:navigate`); a guarda evita duas buscas e dois `abrir conversa`.
  const emAndamento = useRef<string | null>(null);

  useEffect(() => {
    let ativo = true;

    const processar = async () => {
      const search = window.location.search;
      if (!temDestinoDeepLink(search)) return;
      if (emAndamento.current === search) return;
      emAndamento.current = search;

      const destino = lerDestinoDeepLink(search);
      // Origem e referencia ficam registradas: sem isto o Zapp nao sabia qual
      // sistema pediu o envio e qual documento (cobranca, cotacao) o motivou.
      log.info('deep_link_consumido', {
        origem: destino.origem,
        ref: destino.ref,
        telefone: destino.telefone ? `${destino.telefone.slice(0, 4)}...` : null,
        grupos: destino.grupos.length,
        temTexto: Boolean(destino.texto),
      });
      // Consome antes de navegar: o link não fica pendurado para um F5 ou para o
      // voltar do navegador reabrirem a conversa com o texto já usado.
      window.history.replaceState(window.history.state, '', urlSemDestinoDeepLink(window.location.href));

      try {
        if (destino.grupos.length > 0) {
          guardarBroadcastPendente(destino.grupos, destino.texto, {
            origem: destino.origem,
            ref: destino.ref,
          });
          onNavigate('groups');
          return;
        }
        if (!destino.telefone) return;
        const contactId = await ContactService.resolverContatoPorTelefone(destino.telefone);
        if (!ativo) return;
        if (!contactId) {
          log.warn(`Deep link: nenhum contato com o telefone ${destino.telefone.slice(0, 4)}...`);
          // Visivel, nao silencio: quem clicou no link precisa saber que o texto
          // nao foi para o compositor e procurar o contato na mao.
          toast.error('Nenhum contato com o telefone do link', {
            description: `O link veio de ${destino.origem ?? 'outro sistema'} e o texto nao foi aplicado.`,
          });
          return;
        }
        openContactChat(contactId, { rascunho: destino.texto });
      } finally {
        emAndamento.current = null;
      }
    };

    void processar();
    const aoNavegar = () => void processar();
    window.addEventListener('popstate', aoNavegar);
    window.addEventListener('zapp:navigate', aoNavegar);
    return () => {
      ativo = false;
      window.removeEventListener('popstate', aoNavegar);
      window.removeEventListener('zapp:navigate', aoNavegar);
    };
  }, [onNavigate]);

  return null;
}
