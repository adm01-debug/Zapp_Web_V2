import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { log } from '@/lib/logger';
import { ContactService } from '@/services/contact.service';
import { openContactChat } from '@/lib/openContactChat';
import { guardarBroadcastPendente } from '@/lib/broadcastPendente';
import {
  lerDestinoDeepLink,
  referenciaDoRascunho,
  temDestinoDeepLink,
  urlSemDestinoDeepLink,
} from '@/lib/deepLinkZapp';
import { buscarRascunhoDoLink, buscarRascunhoDoZappComResultado } from '@/lib/rascunhoDeepLink';

/**
 * Consome o link externo que abre o Zapp com destinatário e mensagem prontos.
 *
 * Sem isto o emissor manda `?view=inbox&telefone=?&texto=?` e o Zapp ignora a
 * query: a conversa não abre e a mensagem se perde. A navegação passa pelo mesmo
 * caminho de qualquer outro link (`onNavigate`), então a URL e o histórico ficam
 * coerentes.
 */

type Recusa = 'indisponivel' | 'malformado';

export function EntradaDeepLinkZapp({ onNavigate }: { onNavigate: (view: string) => void }) {
  // O mesmo link pode ser processado por dois eventos seguidos (montagem e
  // `zapp:navigate`); a guarda evita duas buscas e dois `abrir conversa`.
  const emAndamento = useRef<string | null>(null);

  useEffect(() => {
    let ativo = true;

    // Aviso de recusa genérica do rascunho por referência (E339): inválida,
    // vencida, consumida ou de outro usuário caem aqui do mesmo jeito, sem
    // revelar qual foi o caso. A conversa abre vazia e o editor fica livre.
    const avisarRecusa = (destino: ReturnType<typeof lerDestinoDeepLink>) => {
      toast.error('Não foi possível abrir o rascunho do link', {
        description: `O rascunho veio de ${destino.origem ?? 'outro sistema'} e não está mais disponível. A conversa abriu sem o texto.`,
      });
    };

    // O emissor (Promo_Finance_V2) pode mandar o rascunho por `draft_url` em vez
    // de `texto` na URL (issue #4086): o texto da cobrança não fica no histórico
    // do navegador. Busca uma vez, com timeout, e cai para vazio se falhar.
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
        temRascunhoUrl: Boolean(destino.rascunhoUrl),
      });
      // Consome antes de navegar: o link não fica pendurado para um F5 ou para o
      // voltar do navegador reabrirem a conversa com o texto já usado.
      window.history.replaceState(window.history.state, '', urlSemDestinoDeepLink(window.location.href));

      try {
        let texto = destino.texto;
        let recusa: Recusa | null = null;
        const referenciaZapp = destino.rascunhoUrl ? referenciaDoRascunho(destino.rascunhoUrl) : null;
        if (!texto && referenciaZapp) {
          // O próprio Zapp emite rascunho por referência (`?draft=`): esse abre
          // pela nossa edge com a sessão de quem clicou; o texto vem no corpo.
          const resultado = await buscarRascunhoDoZappComResultado(destino.rascunhoUrl ?? '');
          if (!ativo) return;
          if (resultado.estado === 'ok') {
            texto = resultado.texto;
          } else if (resultado.estado === 'recusado') {
            recusa = resultado.motivo === 'sem_referencia' ? 'malformado' : 'indisponivel';
            log.warn('Deep link: rascunho por referencia indisponivel', {
              ref: destino.ref,
              motivo: resultado.motivo,
            });
          } else {
            // Rede ou sessão ainda carregando: o texto pode existir, então o
            // aviso diz para tentar de novo sem gastar a referência antes.
            toast.error('Não foi possível buscar o rascunho do link agora', {
              description: `O rascunho veio de ${destino.origem ?? 'outro sistema'}. Verifique a conexão e tente de novo.`,
            });
            log.warn('Deep link: falha ao buscar rascunho por referencia', {
              ref: destino.ref,
              motivo: resultado.motivo,
            });
          }
        } else if (!texto && destino.rascunhoUrl) {
          texto = await buscarRascunhoDoLink(destino.rascunhoUrl, destino.origem, destino.ref);
          if (!ativo) return;
          if (!texto) {
            // Não é erro para quem clicou: a conversa abre vazia e ele escreve.
            log.warn('Deep link: rascunho externo indisponivel', {
              origem: destino.origem,
              ref: destino.ref,
            });
          }
        }
        if (destino.grupos.length > 0) {
          guardarBroadcastPendente(destino.grupos, texto, {
            origem: destino.origem,
            ref: destino.ref,
          });
          if (recusa) avisarRecusa(destino);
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
        if (recusa) avisarRecusa(destino);
        openContactChat(contactId, { rascunho: texto });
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