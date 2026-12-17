import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { ContactService } from '@/services/contact.service';
import { openContactChat } from '@/lib/openContactChat';
import { normalizarTelefoneBR, type MotivoTelefoneInvalido } from '@/lib/telefoneBR';
import { criarContatoDoDeepLink } from '@/lib/deepLinkContato';
import { log } from '@/lib/logger';

/**
 * Deep link de telefone: `?view=inbox&telefone=<numero>`.
 *
 * É a porta de entrada do Zapp no ecossistema. Os outros sistemas (Supply,
 * Finance, Loggi Flow, Lalamove, DP, Singu) tinham o WhatsApp do contato como
 * `https://wa.me/55...`, que abre o WhatsApp pessoal de quem clicou: a conversa
 * não fica no Zapp, ninguém mais vê o histórico e a fila não registra o
 * atendimento. Com esta rota o link passa a apontar para o Zapp, que resolve o
 * telefone para o contato e abre a conversa na inbox da equipe.
 *
 * O número chega no formato do sistema de origem (com `+`, pontuação, com ou
 * sem o `55`) e é normalizado para a chave de `contacts.phone`
 * (`normalizarTelefoneBR`).
 *
 * `texto` (opcional) cai no input da conversa, para o sistema de origem mandar
 * a mensagem pronta (a cobrança do Finance, a abordagem de negociação do
 * Supply) sem o atendente redigitar.
 *
 * `nome` (opcional) é o nome que a origem já conhece (o fornecedor do Supply, o
 * cliente do Finance, o candidato do DP). Quando o telefone ainda não tem
 * contato no Zapp, o contato é criado com esse nome — ou com o próprio número,
 * se a origem não mandar nome — e a conversa abre em seguida. Sem isso o link
 * morria em "cadastre o contato" para todo cliente ou fornecedor novo.
 *
 * `origem` e `ref` são aceitos e apenas registrados em log — a atribuição do
 * atendimento à ordem/pedido de origem depende do evento `conversa.aberta` do
 * kit de eventos, que ainda não está neste repo.
 */

/** Teto do texto pré-preenchido: a URL não é lugar para uma mensagem longa. */
const TEXTO_MAX = 2000;

const MENSAGEM_INVALIDO: Record<MotivoTelefoneInvalido, string> = {
  vazio: 'O link não trouxe nenhum telefone.',
  curto: 'O telefone do link está incompleto (falta o DDD).',
  ddd_invalido: 'O DDD do telefone do link não existe.',
  celular_sem_nove: 'O celular do link está sem o nono dígito.',
  fixo_invalido: 'O telefone do link não é um número brasileiro válido.',
  longo: 'O telefone do link tem dígitos demais.',
};

/** Por que o contato do telefone não pôde ser criado, em português de atendente. */
const MENSAGEM_SEM_CONTATO: Record<'sem_conexao' | 'sem_perfil' | 'na_lixeira' | 'erro', string> = {
  sem_conexao:
    'Nenhuma conexão do WhatsApp está ativa — o contato não foi criado. Avise o admin para reconectar.',
  sem_perfil: 'Seu perfil não foi encontrado — o contato não foi criado. Entre novamente no Zapp.',
  na_lixeira:
    'Este telefone pertence a um contato na lixeira. Restaure o contato para abrir a conversa.',
  erro: 'Não foi possível criar o contato deste telefone.',
};

/** Tira os parâmetros do deep link da URL sem empilhar histórico. */
function limparParams(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('telefone')) return;
  for (const chave of ['telefone', 'origem', 'ref', 'texto', 'nome']) url.searchParams.delete(chave);
  window.history.replaceState(window.history.state, '', url.href);
}

export function useDeepLinkTelefone(): void {
  // StrictMode monta duas vezes em desenvolvimento: sem a trava a busca sairia
  // duplicada (a URL já foi limpa na primeira, mas o efeito reentra com o
  // telefone lido antes da limpeza).
  const processado = useRef(false);

  useEffect(() => {
    if (processado.current) return;
    const bruto = new URLSearchParams(window.location.search).get('telefone');
    if (!bruto) return;
    processado.current = true;

    const origem = new URLSearchParams(window.location.search).get('origem') ?? 'desconhecida';
    const ref = new URLSearchParams(window.location.search).get('ref') ?? null;
    const texto = (new URLSearchParams(window.location.search).get('texto') ?? '')
      .slice(0, TEXTO_MAX)
      .trim() || null;
    const nome = (new URLSearchParams(window.location.search).get('nome') ?? '').trim() || null;
    limparParams();

    const normalizado = normalizarTelefoneBR(bruto);
    if (normalizado.chave === null) {
      log.warn('[deep-link-telefone] número recusado', { motivo: normalizado.motivo, origem });
      toast.error(MENSAGEM_INVALIDO[normalizado.motivo]);
      return;
    }

    const { chave } = normalizado;
    let ativo = true;
    (async () => {
      const { data, error } = await ContactService.searchContacts({
        search_term: chave,
        page_size: 5,
        sort_field: 'updated_at',
        sort_direction: 'desc',
      });
      if (!ativo) return;
      if (error) {
        log.error('[deep-link-telefone] busca falhou', { origem, ref, error: error.message });
        toast.error('Não foi possível buscar o contato deste telefone.');
        return;
      }
      // `search_contacts` casa por ILIKE: entre os retornados, só serve o que
      // tem exatamente a chave (um `11987654321` não deve abrir a conversa de
      // um `5511987654321` de outro DDD que o contenha como sufixo).
      const exato = (data ?? []).find((c) => c.phone === chave);
      if (!exato) {
        log.info('[deep-link-telefone] telefone sem contato, criando', { chave, origem, ref });
        const criacao = await criarContatoDoDeepLink(chave, nome);
        if (!ativo) return;
        if (!criacao.ok) {
          log.warn('[deep-link-telefone] contato não criado', { chave, origem, ref, motivo: criacao.motivo });
          toast.error(MENSAGEM_SEM_CONTATO[criacao.motivo]);
          return;
        }
        if (criacao.criado) toast.success('Contato criado para este telefone.');
        log.info('[deep-link-telefone] abrindo conversa do contato criado', {
          contactId: criacao.contactId,
          origem,
          ref,
          criado: criacao.criado,
          comTexto: texto !== null,
        });
        openContactChat(criacao.contactId, { rascunho: texto });
        return;
      }
      log.info('[deep-link-telefone] abrindo conversa', {
        contactId: exato.id,
        origem,
        ref,
        comTexto: texto !== null,
      });
      openContactChat(exato.id, { rascunho: texto });
    })();

    return () => {
      ativo = false;
    };
  }, []);
}
