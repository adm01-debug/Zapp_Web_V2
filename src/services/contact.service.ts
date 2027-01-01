import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { normalizarTelefoneDeepLink } from '@/lib/deepLinkZapp';

export type Contact = Database['public']['Tables']['contacts']['Row'];

type ContactNoteRow = Database['public']['Tables']['contact_notes']['Row'];

/**
 * Tamanho da página da leitura de notas (mesmo teto que o PostgREST aplica no
 * projeto quando a consulta não tem `.range()`).
 */
export const CONTACT_NOTES_PAGE_SIZE = 1000;

function windowChangePercent(current: number | null, previous: number | null): number | null {
  const curr = current ?? 0;
  const prev = previous ?? 0;
  if (prev === 0) return null;
  return Math.round(((curr - prev) / prev) * 100);
}

export interface SearchContactsParams {
  search_term?: string;
  contact_type_filter?: string | null;
  company_filter?: string | null;
  job_title_filter?: string | null;
  tag_filter?: string | null;
  date_from?: string | null;
  sort_field?: string;
  sort_direction?: string;
  page_size?: number;
  page_offset?: number;
  include_legacy?: boolean;
}

export class ContactService {
  static async searchContacts(params: SearchContactsParams) {
    return supabase.rpc('search_contacts', {
      search_term: params.search_term || '',
      contact_type_filter: params.contact_type_filter || undefined,
      company_filter: params.company_filter || undefined,
      job_title_filter: params.job_title_filter || undefined,
      tag_filter: params.tag_filter || undefined,
      date_from: params.date_from || undefined,
      sort_field: params.sort_field || 'name',
      sort_direction: params.sort_direction || 'asc',
      page_size: params.page_size || 50,
      page_offset: params.page_offset || 0,
      // Só enviado quando verdadeiro: sem ele a RPC usa o default (legados fora).
      ...(params.include_legacy ? { include_legacy: true } : {}),
    });
  }

  static async getCountsByType(includeLegacy = false) {
    return supabase.rpc('contacts_count_by_type', includeLegacy ? { include_legacy: true } : {});
  }

  static async getById(id: string) {
    return supabase.from('contacts').select('*').eq('id', id).maybeSingle();
  }

  /**
   * Linha completa de vários contatos por id, numa única consulta (sem N+1).
   * Usada para resolver uma seleção (ex.: mesclagem) que sobreviveu à troca de
   * página/filtro: o selecionado pode não estar mais na lista carregada.
   */
  static async getByIds(ids: string[]) {
    if (!ids.length) return { data: [] as Contact[], error: null };
    return supabase.from('contacts').select('*').in('id', ids);
  }

  /**
   * Retorna a data da última mensagem para cada contact_id da lista.
   * Usa a RPC get_last_message_dates (GROUP BY contact_id, MAX created_at)
   * para evitar truncação pelo limit padrão do PostgREST numa query plana.
   *
   * A RPC retorna exatamente 1 row por contact_id — sem risco de dados
   * incompletos independente do volume de mensagens (hoje: 17.642).
   */
  static async getLastMessageDates(
    contactIds: string[],
  ): Promise<{ data: { contact_id: string; last_message_at: string }[] | null; error: unknown }> {
    if (!contactIds.length) return { data: [], error: null };

    const { data, error } = await supabase.rpc('get_last_message_dates', {
      contact_ids: contactIds,
    });

    return {
      data: (data ?? null) as { contact_id: string; last_message_at: string }[] | null,
      error,
    };
  }

  /**
   * Para os ids de uma página da lista, quem o usuário PODE excluir (mesmo
   * predicado do banco: `can_edit_contact`, ver 20260929770000).
   *
   * Existe para a UI não oferecer "Excluir" em contato fora do alcance do
   * usuário -- antes o item aparecia sempre e o erro só surgia no clique
   * (débito levantado no PR #1187).
   */
  static async getDeletableContacts(
    contactIds: string[],
  ): Promise<{ data: { contact_id: string; can_delete: boolean }[] | null; error: unknown }> {
    if (!contactIds.length) return { data: [], error: null };

    const { data, error } = await supabase.rpc('can_delete_contacts', {
      p_ids: contactIds,
    });

    return {
      data: (data ?? null) as { contact_id: string; can_delete: boolean }[] | null,
      error,
    };
  }

  static async fetchNotes(contactId: string) {
    // Leitura PAGINADA: um `select()` sem `.range()` devolve só a primeira página
    // (teto do projeto, 1000 linhas) e as notas do fim da lista sumiam em silêncio.
    // A ordem `created_at desc` + `id desc` (chave única) é o que garante que a
    // página seguinte continue de onde a anterior parou — sem duplicar nota nem
    // pular a última linha de uma página empatada no mesmo instante.
    const { rows: data, error } = await fetchAllRows<ContactNoteRow>(
      (from, to) =>
        supabase
          .from('contact_notes')
          // `select('*')` de propósito (compatibilidade de deploy): `is_pinned` só vem na
          // linha quando a coluna existe no banco. Uma lista explícita de colunas com
          // `is_pinned` quebraria a LEITURA inteira entre a publicação do front e o apply da
          // migration `20261026200000_contact_notes_pinned.sql` (db-migrate é depois).
          .select('*')
          .eq('contact_id', contactId)
          // Audit ZAPP-18: nota arquivada não aparece.
          .is('deleted_at', null)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(from, to),
      { pageSize: CONTACT_NOTES_PAGE_SIZE },
    );

    // Erro no meio da leitura: sobe em vez de devolver uma lista parcial como se
    // fosse o conjunto inteiro de notas do contato.
    if (error) throw new Error(error.message);

    const authorIds = [...new Set((data || []).map(n => n.author_id).filter(Boolean))];
    let authors: { id: string, name: string | null, avatar_url: string | null }[] = [];

    if (authorIds.length > 0) {
      const { data: authorsData } = await supabase
        .from('profiles')
        .select('id, name, avatar_url')
        .in('id', authorIds);
      authors = authorsData || [];
    }

    const authorsMap = new Map(authors.map(a => [a.id, a]));

    // IA-093: o responsavel pelo compromisso pode ser outra pessoa. Busca os perfis
    // que ainda nao vieram como autor, numa segunda consulta.
    const ownerIds = [...new Set(
      (data || [])
        .map(n => (n as { promise_owner_id?: string | null }).promise_owner_id)
        .filter((id): id is string => !!id && !authorsMap.has(id)),
    )];
    const ownersMap = new Map<string, { id: string; name: string | null }>();
    if (ownerIds.length > 0) {
      const { data: ownerRows } = await supabase
        .from('profiles')
        .select('id, name')
        .in('id', ownerIds);
      for (const row of ownerRows || []) ownersMap.set(row.id, { id: row.id, name: row.name });
    }

    return (data || []).map(note => ({
      ...note,
      ...(() => {
        const ownerId = (note as { promise_owner_id?: string | null }).promise_owner_id;
        if (!ownerId) return {};
        const perfil = authorsMap.get(ownerId) ?? ownersMap.get(ownerId);
        return { owner: perfil ? { id: perfil.id, name: perfil.name ?? null } : null };
      })(),
      // Autor sempre definido: sem perfil correspondente, usa o mesmo placeholder
      // da V3 ("Usuário removido") em vez de deixar `author` undefined na tela.
      author: authorsMap.get(note.author_id) ?? {
        id: note.author_id,
        name: 'Usuário removido',
        avatar_url: null,
      },
    }));
  }

  static async addNote(
    contactId: string,
    authorId: string,
    content: string,
    options?: {
      category?: string;
      dueDate?: string | null;
      isPinned?: boolean;
      promise_status?: string;
      promise_condition?: string | null;
      promise_owner_id?: string | null;
    },
  ) {
    const { data, error } = await supabase
      .from('contact_notes')
      .insert({
        contact_id: contactId,
        author_id: authorId,
        content,
        category: options?.category ?? 'note',
        due_date: options?.dueDate ?? null,
        // `is_pinned` só entra no payload quando for `true` (fixar já na criação). Nunca
        // enviamos `is_pinned: false`: o `DEFAULT false` da coluna já cobre, e o campo
        // ausente mantém o INSERT válido antes de a coluna existir em produção.
        ...(options?.isPinned === true ? { is_pinned: true } : {}),
        // IA-093: so manda os campos de compromisso quando vieram — mantem o INSERT
        // valido para as outras categorias e antes da migration existir.
        ...(options?.promise_status ? { promise_status: options.promise_status } : {}),
        ...(options?.promise_condition !== undefined ? { promise_condition: options.promise_condition } : {}),
        ...(options?.promise_owner_id !== undefined ? { promise_owner_id: options.promise_owner_id } : {}),
      })
      .select()
      .single();

    // O PostgREST responde `{ data, error }` e NÃO rejeita a promise: sem este
    // `throw` a mutation de quem chama cairia em `onSuccess` com a nota não salva.
    if (error) throw error;
    return data;
  }

   // Audit ZAPP-18: a nota não é apagada. O autor arquiva (`deleted_at` +
   // `deleted_by`); a linha fica para auditoria e some das listas. O filtro por
   // autor continua no banco (RLS de UPDATE).
   static async deleteNote(noteId: string, authorId: string | null = null) {
     const { error } = await supabase
       .from('contact_notes')
       .update({ deleted_at: new Date().toISOString(), deleted_by: authorId })
       .eq('id', noteId)
       .is('deleted_at', null);
     if (error) throw error;
   }

   static async updateNote(
     noteId: string,
     updates: Partial<{
       content: string; is_done: boolean; is_pinned: boolean; due_date: string | null;
       promise_status: string; promise_condition: string | null; promise_owner_id: string | null;
     }>,
     ) {
     const { data, error } = await supabase.from('contact_notes').update(updates).eq('id', noteId).select().single();
     if (error) throw error;
     return data;
   }
 
   static async fetchCustomFields(contactId: string) {
     return supabase
       .from('contact_custom_fields')
       .select('*')
       .eq('contact_id', contactId)
       .order('field_name');
   }
 
   static async upsertCustomField(payload: Database['public']['Tables']['contact_custom_fields']['Insert']) {
     // A tabela tem índice ÚNICO em (contact_id, field_name). Sem `onConflict` o PostgREST
     // resolve o conflito pela chave primária e reescrever um campo de mesmo nome devolve
     // 23505 — o Salvar falhava justamente no campo que já existia.
     return supabase
       .from('contact_custom_fields')
       .upsert(payload, { onConflict: 'contact_id,field_name' });
   }

   static async deleteCustomField(fieldId: string) {
     // `.select('id')` faz o PostgREST devolver as linhas realmente removidas: com a RLS
     // bloqueando, o delete afeta ZERO linhas sem erro e o chamador não teria como saber.
     return supabase.from('contact_custom_fields').delete().eq('id', fieldId).select('id');
   }

   static async fetchEnrichedData(contactId: string) {
     return supabase
       .from('contacts')
       // A4-D (onda 2): as 6 colunas de endereço entram aqui. Sem elas o painel abria o editor com
      // `address`/`city`/`postal_code` vazios e o Salvar gravava esse vazio por cima do endereço.
      // Item 5 (onda 2): latitude/longitude entram pelo mesmo motivo — o editor precisa abrir com a
      // coordenada para poder preservá-la (o Salvar é por diferença; não tocar = não gravar).
      .select('company, job_title, nickname, surname, contact_type, ai_sentiment, ai_priority, channel_type, address, address_number, city, neighborhood, postal_code, state, latitude, longitude')
       .eq('id', contactId)
       .single();
   }
 
   static async fetchAITags(contactId: string) {
     return supabase
       .from('ai_conversation_tags')
       .select('id, tag_name, confidence, source')
       .eq('contact_id', contactId)
       .order('confidence', { ascending: false });
   }
 
   static async fetchSLA(contactId: string) {
     return supabase
       .from('conversation_sla')
       .select('first_response_breached, resolution_breached, first_response_at, resolved_at')
       .eq('contact_id', contactId)
       .order('created_at', { ascending: false })
       .limit(1)
       .maybeSingle();
   }

  /** `jaLidos`: ciclos e pesquisas que a leitura conjunta da conversa já trouxe inteiros. */
  static async fetchStats(
    contactId: string,
    jaLidos?: { ciclos: { first_message_at: string | null }[]; pesquisas: { rating: number | null }[] },
  ) {
    const DAY_MS = 24 * 60 * 60 * 1000;
    const windowStart = new Date(Date.now() - 30 * DAY_MS).toISOString();
    const prevWindowStart = new Date(Date.now() - 60 * DAY_MS).toISOString();

    const headCount = async (
      table: 'messages' | 'conversation_sla',
      dateColumn: 'created_at' | 'first_message_at',
      gte: string,
      lt?: string,
    ) => {
      let q = supabase.from(table).select('id', { count: 'exact', head: true }).eq('contact_id', contactId).gte(dateColumn, gte);
      if (lt) q = q.lt(dateColumn, lt);
      const { count, error } = await q;
      if (error) throw error;
      return count ?? 0;
    };

    /**
     * Últimos 30 dias e os 30 anteriores contados pelas próprias datas, num pedido só (eram
     * 3 contagens por tabela a cada conversa aberta). Se a resposta não trouxe todas as
     * linhas dos 60 dias, volta às contagens exatas do banco.
     */
    const contarJanelas = async (
      table: 'messages' | 'conversation_sla',
      dateColumn: 'created_at' | 'first_message_at',
      linhas: unknown[] | null,
      total: number | null,
    ) => {
      const datas = ((linhas ?? []) as Record<string, string | null>[]).map((linha) => Date.parse(linha[dateColumn] ?? ''));
      if (datas.length < (total ?? 0) && !datas.some((data) => data < Date.parse(prevWindowStart))) {
        return Promise.all([headCount(table, dateColumn, windowStart), headCount(table, dateColumn, prevWindowStart, windowStart)]);
      }
      return [
        datas.filter((data) => data >= Date.parse(windowStart)).length,
        datas.filter((data) => data >= Date.parse(prevWindowStart) && data < Date.parse(windowStart)).length,
      ];
    };

    const [primeirasMensagens, mensagensRecentes, ciclos, csat] = await Promise.all([
      // Total de mensagens (contagem exata) junto com as 200 primeiras, que dão o tempo de resposta.
      supabase
        .from('messages')
        .select('created_at, sender', { count: 'exact' })
        .eq('contact_id', contactId)
        .order('created_at', { ascending: true })
        .limit(200),
      supabase
        .from('messages')
        .select('created_at', { count: 'exact' })
        .eq('contact_id', contactId)
        .gte('created_at', prevWindowStart)
        .order('created_at', { ascending: false }),
      jaLidos ? { data: jaLidos.ciclos, count: jaLidos.ciclos.length, error: null } : supabase
        .from('conversation_sla')
        .select('first_message_at', { count: 'exact' })
        .eq('contact_id', contactId)
        .order('first_message_at', { ascending: false, nullsFirst: false }),
      jaLidos ? { data: jaLidos.pesquisas } : supabase.from('csat_surveys').select('rating').eq('contact_id', contactId),
    ]);
    if (primeirasMensagens.error) throw primeirasMensagens.error;
    if (mensagensRecentes.error) throw mensagensRecentes.error;
    if (ciclos.error) throw ciclos.error;

    const [[recentMessageCount, prevMessageCount], [recentConversationCount, prevConversationCount]] = await Promise.all([
      contarJanelas('messages', 'created_at', mensagensRecentes.data, mensagensRecentes.count),
      contarJanelas('conversation_sla', 'first_message_at', ciclos.data, ciclos.count),
    ]);
    const messageCount = primeirasMensagens.count ?? 0;
    const conversationCount = ciclos.count ?? 0;
    const agentMessages = primeirasMensagens.data;
    const csatData = csat.data;
    // convite agendado ainda não tem nota (rating nulo): entra só a pesquisa respondida
    const csatRatings = (csatData ?? [])
      .map((s) => s.rating)
      .filter((r): r is number => r !== null);
    const csatAvg = csatRatings.length > 0 ? csatRatings.reduce((sum, r) => sum + r, 0) / csatRatings.length : null;

    let totalResponseTime = 0;
    let responseCount = 0;
    if (agentMessages) {
      for (let i = 1; i < agentMessages.length; i++) {
        if (agentMessages[i].sender === 'agent' && agentMessages[i - 1].sender === 'contact') {
          const diff = new Date(agentMessages[i].created_at).getTime() - new Date(agentMessages[i - 1].created_at).getTime();
          totalResponseTime += diff;
          responseCount++;
        }
      }
    }

    return {
      totalMessages: messageCount || 0,
      avgResponseTimeMinutes: responseCount > 0 ? Math.round(totalResponseTime / (responseCount * 60000)) : 0,
      totalConversations: conversationCount || 0,
      messagesChangePercent: windowChangePercent(recentMessageCount, prevMessageCount),
      conversationsChangePercent: windowChangePercent(recentConversationCount, prevConversationCount),
      csatAverage: csatAvg,
      csatCount: csatData?.length || 0,
    };
  }

  /**
   * Id do contato dono de um telefone já normalizado (`55` + DDD + número).
   *
   * `contacts.phone` convive com DDI, formatação e JID antigo, então a consulta
   * usa o sufixo do número e quem decide é a comparação normalizada — link
   * externo abre o contato certo ou não abre nada, nunca um parecido.
   */
  static async resolverContatoPorTelefone(telefone: string): Promise<string | null> {
    const sufixo = telefone.slice(-8);
    const { data, error } = await supabase
      .from('contacts')
      .select('id, phone')
      .eq('is_lid_legacy', false)
      .ilike('phone', `%${sufixo}%`)
      .limit(25);
    if (error) return null;
    const linhas = (data ?? []) as Array<{ id: string; phone: string | null }>;
    return linhas.find((linha) => normalizarTelefoneDeepLink(linha.phone) === telefone)?.id ?? null;
  }
}
