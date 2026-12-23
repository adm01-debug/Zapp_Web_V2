import { useState, useCallback, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fromTable } from '@/lib/supabaseHelpers';
import { toast } from 'sonner';
import { uniqueRealtimeTopic } from '@/lib/realtimeTopic';
import { TALKX_OVERVIEW_STATS_KEY } from './useTalkXOverviewStats';
import { fetchAllTalkXPages } from '@/hooks/talkx/paginacao';

// A função é introduzida pela migration desta mesma mudança. O types-sync gera
// a assinatura canônica somente depois que o banco canônico receber a migration.
// Não editar o arquivo gerado `types.ts` antecipadamente, pois isso mascararia
// drift entre código e banco.
type PendingDatabaseRpc = (name: string, args: Record<string, unknown>) => Promise<{
  data: unknown;
  error: { message: string } | null;
}>;

// O cast vem ANTES do `.bind`, de proposito. Com ele depois
// (`supabase.rpc.bind(supabase) as unknown as PendingDatabaseRpc`) o TypeScript
// ainda precisa instanciar a assinatura generica de `rpc`, que e indexada pela
// uniao de todas as funcoes do `Database` — hoje 594 — e estoura em
// `TS2589: Type instantiation is excessively deep`. Esse erro so aparece com o
// `types.ts` regenerado do banco atual, e era o que travava o Gate 1 do
// `types-sync.yml` e, com ele, toda a sincronizacao do catalogo.

export interface TalkXCampaign {
  id: string;
  name: string;
  message_template: string;
  variables_config: string[];
  typing_delay_min: number;
  typing_delay_max: number;
  send_interval_min: number;
  send_interval_max: number;
  status: string;
  total_recipients: number;
  sent_count: number;
  failed_count: number;
  delivered_count: number;
  read_count?: number;
  replied_count?: number;
  outcome_unknown_count?: number;
  whatsapp_connection_id: string | null;
  created_by: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  media_url: string | null;
  media_type: string | null;
  scheduled_at: string | null;
  // Introduzido por 20260911200000. Mantido opcional até o types-sync ser
  // gerado a partir do banco canônico após a migration ser aplicada.
  schedule_timezone?: string | null;
  // migration 20260908120000 — wizard / agendamento / supressao
  description?: string | null;
  objective?: string;
  audience_source?: 'contacts' | 'segment' | 'crm360';
  audience_filters?: Record<string, unknown>;
  segment_id?: string | null;
  segment_ids?: string[] | null;
  template_id?: string | null;
  // V26 — versão do template (talkx_template_versions.id) que originou a
  // mensagem. Opcional até o types-sync canônico após a migration da coluna.
  template_version_id?: string | null;
  // X119/X130 — botoes ou enquete da mensagem (migration 20261129190000).
  // Opcional ate o types-sync canonico rodar sobre o banco com a migration.
  interactive?: { buttons?: unknown[]; poll?: unknown } | null;
  // X065 — teste A/B da campanha (migration 20261118190000). Opcionais ate o
  // types-sync canonico rodar sobre o banco com a migration aplicada.
  ab_enabled?: boolean | null;
  ab_metric?: 'reply_rate' | 'click_rate' | 'delivery_rate' | null;
  ab_min_sample?: number | null;
  ab_winner_variant_id?: string | null;
  ab_winner_decided_at?: string | null;
  ab_winner_decided_by?: string | null;
  send_window_start?: string | null;
  send_window_end?: string | null;
  business_hours_only?: boolean;
  speed_profile?: 'slow' | 'moderate' | 'fast';
  paused_at?: string | null;
  /** profiles.id de quem pausou (coluna `paused_by` de talkx_campaigns). */
  paused_by?: string | null;
  respect_suppression?: boolean;
  confirm_consent?: boolean;
  // V23 — passo do wizard persistido no rascunho (migration via hermes-db-migrar --nova).
  draft_step?: number | null;
  // V25 — responsável da campanha (profiles.id). Opcional até o types-sync
  // canônico após a migration que adiciona a coluna `owner`.
  owner?: string | null;
  launched_by?: string | null;
  launched_at?: string | null;
  // Introduzido por 20260912130000. Opcional até o types-sync canônico após
  // aplicar a migration; o editor usa 1 como revisão de linhas legadas.
  revision?: number;
  // N-102: dias da semana permitidos para envio (0=dom, 6=sáb; nulo=todos).
  send_weekdays?: number[] | null;
  // N-102: respeitar a janela "não perturbe" (dnd_hours) do setting.
  respect_dnd?: boolean | null;
  // Recorrência (migration 20261006232024). Opcionais até o types-sync canônico.
  // `null` = não repete. Só diária/semanal existem; "Personalizado" é futuro.
  recurrence_frequency?: TalkXRecurrenceFrequency | null;
  // 0 = domingo … 6 = sábado (extract(dow)); obrigatório quando semanal.
  recurrence_weekdays?: number[] | null;
  recurrence_end_at?: string | null;
  // Controle da série: gravado só pelo servidor, nunca enviado pelo front.
  recurrence_series_id?: string | null;
  recurrence_next_campaign_id?: string | null;
  recurrence_closed_at?: string | null;
  recurrence_closed_reason?: string | null;
}

/** Linha crua do embed `talkx_campaign_segments` do PostgREST. */
type LinhaDeSegmentoDaCampanha = { segment_id?: string | null; position?: number | null };

/**
 * X057 — deriva `segment_ids` (na ordem de `position`) a partir do embed de
 * `talkx_campaign_segments` e descarta a chave crua.
 *
 * A IDA já existia: o wizard manda `segment_ids` no payload,
 * `save_talkx_campaign_draft` valida (1 a 10, sem repetição, só segmento
 * `active`) e chama `talkx_sync_campaign_segments`, que grava a lista ordenada
 * na tabela. A VOLTA não existia: `public.talkx_campaigns` NÃO tem coluna
 * `segment_ids`, então `campaign.segment_ids` chegava sempre `undefined` e os
 * dois leitores caíam no `segment_id` espelhado (o primeiro da lista) —
 * reabrir uma campanha de 3 segmentos mostrava 1
 * (`useCampaignEditor.ts`, semente de `segmentIds`) e o card do agendamento
 * dizia "1 segmento(s)" (`TalkXCampaignScheduled.tsx`).
 *
 * Lista vazia volta como `null`, e não `[]`, porque os dois leitores usam
 * `campaign.segment_ids ?? (campaign.segment_id ? [campaign.segment_id] : …)`:
 * com `[]` o `??` não cairia no fallback legado e a campanha antiga (que tem
 * só `segment_id`, sem linha na tabela) perderia o segmento na tela.
 */
export function comSegmentIdsDoEmbed<T extends Record<string, unknown>>(row: T): T {
  const { talkx_campaign_segments: embed, ...resto } = row as T & {
    talkx_campaign_segments?: LinhaDeSegmentoDaCampanha[] | null;
  };
  // Sem embed (payload de realtime, fixture antiga) nada é derivado nem apagado.
  if (!Array.isArray(embed)) return row;
  const ids = [...embed]
    .sort((a, b) => (a?.position ?? 0) - (b?.position ?? 0))
    .map((linha) => linha?.segment_id)
    .filter((id): id is string => typeof id === 'string' && id !== '');
  return { ...resto, segment_ids: ids.length > 0 ? ids : null } as unknown as T;
}

export type TalkXRecurrenceFrequency = 'daily' | 'weekly';

export interface TalkXRecipient {
  id: string;
  campaign_id: string;
  contact_id: string;
  personalized_message: string | null;
  status: string;
  sent_at: string | null;
  delivered_at: string | null;
  error_message: string | null;
  manual_retry_count: number | null;
  created_at: string;
  contacts?: {
    name: string;
    nickname: string | null;
    phone: string;
    company: string | null;
    avatar_url: string | null;
  };
}

type TalkXActionResponse = {
  success?: unknown;
  accepted?: unknown;
  reason?: unknown;
  error?: unknown;
};

/**
 * Edge Functions can deliberately return HTTP 200 for an operational refusal
 * (for example, a campaign outside its send window). Supabase exposes that as
 * `error: null`, so every lifecycle action must validate the body as well.
 * X013: o lançamento assíncrono responde `{ accepted: true, status: 'sending' }`
 * (o lote roda em outra invocação) — o corpo não traz `success`.
 */
function assertTalkXActionAccepted(data: unknown): asserts data is TalkXActionResponse {
  const response = data && typeof data === 'object' ? data as TalkXActionResponse : null;
  if (response && (response.success === true || response.accepted === true)) return;

  const reason = typeof response?.reason === 'string'
    ? response.reason
    : typeof response?.error === 'string'
      ? response.error
      : 'Solicitação de campanha não foi aceita';
  throw new Error(reason);
}

type CampaignPayload = Omit<Partial<TalkXCampaign>, 'id' | 'created_at' | 'updated_at'>;

/**
 * Colunas gerenciadas pelo servidor da recorrência (refazer 2, Ponto 2): série,
 * próximo elo e encerramento nunca saem do front — só a RPC de avanço os escreve.
 */
const RECURRENCE_MANAGED_KEYS = [
  'recurrence_series_id',
  'recurrence_next_campaign_id',
  'recurrence_closed_at',
  'recurrence_closed_reason',
] as const;

/** Colunas editáveis da recorrência (só existem depois da migration canônica). */
const RECURRENCE_EDITABLE_KEYS = [
  'recurrence_frequency',
  'recurrence_weekdays',
  'recurrence_end_at',
] as const;

/**
 * Detecta erro de coluna de recorrência inexistente (migration canônica ainda
 * não aplicada): PostgREST devolve PGRST204/"schema cache" e o PG direto
 * "column ... does not exist". Qualquer erro citando `recurrence_*` indica
 * exatamente isso, pois essas colunas só nascem na migration canônica.
 */
export function isMissingRecurrenceColumnError(error: unknown): boolean {
  const message =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : typeof error === 'object' && error !== null && 'message' in error
          ? String((error as { message: unknown }).message)
          : '';
  return /recurrence_(frequency|weekdays|end_at|series_id|next_campaign_id|closed_at|closed_reason)/i.test(
    message,
  );
}

/** Remove do payload as colunas gerenciadas pelo servidor (nunca editadas no front). */
export function stripRecurrenceManagedColumns<T extends Record<string, unknown>>(updates: T): T {
  const clean = { ...updates };
  for (const key of RECURRENCE_MANAGED_KEYS) delete clean[key as keyof T];
  return clean;
}

/** Remove do payload todas as colunas de recorrência (fallback sem migration). */
function stripAllRecurrenceColumns<T extends Record<string, unknown>>(updates: T): T {
  const clean = stripRecurrenceManagedColumns(updates);
  for (const key of RECURRENCE_EDITABLE_KEYS) delete clean[key as keyof T];
  return clean;
}

export type TalkXDraftSaveResult = {
  campaignId: string;
  revision: number;
  creationReplayed: boolean;
};

function parseDraftSaveResult(data: unknown): TalkXDraftSaveResult {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') throw new Error('O banco não confirmou o salvamento do rascunho.');
  const result = row as Record<string, unknown>;
  const campaignId = result.campaign_id;
  const revision = result.revision;
  if (typeof campaignId !== 'string' || !Number.isInteger(revision) || (revision as number) < 1) {
    throw new Error('Resposta inválida ao salvar o rascunho Talk X.');
  }
  return {
    campaignId,
    revision: revision as number,
    creationReplayed: result.creation_replayed === true,
  };
}

export function useTalkX() {
  const queryClient = useQueryClient();
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null);
  const [isLive, setIsLive] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // R2-MOD-026: acumula os UPDATEs pendentes POR campanha. Um único timer
  // global (com clearTimeout a cada evento) descartava a atualização da
  // campanha anterior quando outra chegava dentro dos 500 ms.
  const pendingUpdatesRef = useRef<Map<string, TalkXCampaign>>(new Map());

  const campaignsQuery = useQuery({
    queryKey: ['talkx-campaigns'],
    queryFn: async () => {
      // X057 — o embed traz a lista ordenada de segmentos de
      // `talkx_campaign_segments` (a coluna `segment_ids` não existe em
      // `talkx_campaigns`); `comSegmentIdsDoEmbed` a converte em
      // `campaign.segment_ids` para os dois leitores da tela.
      const { data, error } = await supabase
        .from('talkx_campaigns')
        .select('*, talkx_campaign_segments(segment_id, position)')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []).map((row) =>
        comSegmentIdsDoEmbed(row as unknown as Record<string, unknown>),
      ) as unknown as TalkXCampaign[];
    },
    // Fallback polling quando o canal realtime nao esta conectado
    refetchInterval: isLive ? false : 15_000,
  });

  // E27 — Canal realtime talkx:campaigns (UPDATE pontual + INSERT invalida)
  useEffect(() => {
    const channel = supabase
      .channel(uniqueRealtimeTopic('talkx:campaigns'))
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'talkx_campaigns' },
        (payload) => {
          // Debounce 500ms para rajadas durante envio ativo. O acumulador é por
          // id: um UPDATE de outra campanha não pode mais descartar o pendente.
          const updated = payload.new as TalkXCampaign;
          pendingUpdatesRef.current.set(updated.id, updated);
          if (debounceRef.current) clearTimeout(debounceRef.current);
          debounceRef.current = setTimeout(() => {
            debounceRef.current = null;
            const pending = pendingUpdatesRef.current;
            if (pending.size === 0) return;
            // Novo mapa: eventos que chegarem durante o flush formam o próximo lote.
            pendingUpdatesRef.current = new Map();
            queryClient.invalidateQueries({ queryKey: [TALKX_OVERVIEW_STATS_KEY] });
            queryClient.setQueryData<TalkXCampaign[]>(['talkx-campaigns'], (old) => {
              if (!old) return old;
              return old.map((c) => {
                const update = pending.get(c.id);
                return update ? { ...c, ...update } : c;
              });
            });
          }, 500);
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'talkx_campaigns' },
        () => {
          queryClient.invalidateQueries({ queryKey: ['talkx-campaigns'] });
          queryClient.invalidateQueries({ queryKey: [TALKX_OVERVIEW_STATS_KEY] });
        }
      )
      .subscribe((status) => {
        setIsLive(status === 'SUBSCRIBED');
      });

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = null;
      pendingUpdatesRef.current = new Map();
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  const recipientsQuery = useQuery({
    queryKey: ['talkx-recipients', selectedCampaignId],
    queryFn: async () => {
      if (!selectedCampaignId) return [];
      // HZ2-012 — sem `.range()` o PostgREST devolvia só a primeira fatia (teto
      // de linhas do projeto) e a tela mostrava uma campanha com menos
      // destinatários do que ela tem. Ordem com desempate (`id`) porque a fatia
      // é calculada sobre a lista ordenada.
      return fetchAllTalkXPages<TalkXRecipient>((from, to) => supabase
        .from('talkx_recipients')
        .select('*, contacts:contact_id(name, nickname, phone, company, avatar_url)')
        .eq('campaign_id', selectedCampaignId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, to));
    },
    enabled: !!selectedCampaignId,
  });

  const updateCampaign = useMutation({
    mutationFn: async ({ id, ...updates }: CampaignPayload & { id: string }) => {
      // Ponto 2: sem a migration canônica o update com recurrence_* falharia e
      // derrubaria também o agendamento simples (mesma chamada). Tenta com
      // recorrência; se o backend disser que a coluna não existe, retenta uma
      // única vez sem nenhuma coluna de recorrência.
      const payload = stripRecurrenceManagedColumns(updates);
      const attempt = (body: typeof payload) =>
        fromTable('talkx_campaigns').update(body).eq('id', id).select().single();
      let { data, error } = await attempt(payload);
      if (error && isMissingRecurrenceColumnError(error)) {
        ({ data, error } = await attempt(stripAllRecurrenceColumns(payload)));
      }
      if (error) throw error;
      return data as unknown as TalkXCampaign;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['talkx-campaigns'] });
    },
  });

  /**
   * Authoritative editor save path. The database derives authorship from the
   * session, recovers an idempotent create, and rejects a stale revision.
   */
  const saveDraftCampaign = useMutation({
    mutationFn: async ({
      campaignId,
      expectedRevision,
      creationKey,
      payload,
    }: {
      campaignId: string | null;
      expectedRevision: number | null;
      creationKey: string | null;
      payload: CampaignPayload;
    }) => {
      const rpc = (supabase as unknown as { rpc: PendingDatabaseRpc }).rpc.bind(supabase);
      const { data, error } = await rpc('save_talkx_campaign_draft', {
        p_campaign_id: campaignId,
        p_expected_revision: expectedRevision,
        p_creation_key: creationKey,
        p_payload: payload,
      });
      if (error) throw error;
      return parseDraftSaveResult(data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['talkx-campaigns'] });
    },
  });

  const updateCampaignLimits = useMutation({
    mutationFn: async ({
      id,
      expectedRevision,
      limits,
    }: {
      id: string;
      expectedRevision: number | null;
      limits: Record<string, unknown>;
    }) => {
      const rpc = (supabase as unknown as { rpc: PendingDatabaseRpc }).rpc.bind(supabase);
      const { data, error } = await rpc('update_talkx_campaign_limits', {
        p_campaign_id: id,
        p_expected_revision: expectedRevision,
        p_limits: limits,
      });
      if (error) throw new Error(error.message);
      return data as { campaign_id: string; revision: number };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['talkx-campaigns'] });
    },
  });

  const deleteCampaign = useMutation({
    mutationFn: async (id: string) => {
      // X026: a exclusão passa pela RPC (draft ou scheduled, sem envio). O delete
      // direto no PostgREST só alcançava rascunho e não deixava rastro/autorização.
      const rpc = (supabase as unknown as { rpc: PendingDatabaseRpc }).rpc.bind(supabase);
      const { error } = await rpc('delete_talkx_campaign', { p_campaign_id: id });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['talkx-campaigns'] });
      toast.success('Campanha excluída');
    },
    onError: (e: Error) => toast.error(`Erro ao excluir: ${e.message}`),
  });

  /**
   * X026: duplicar deixa de ser estado do cliente — a RPC cria um rascunho novo
   * no banco copiando mensagem, mídia, segmento, limites e janela, sem
   * destinatários e sem agendamento, e devolve a linha criada.
   */
  const duplicateCampaign = useMutation({
    mutationFn: async (id: string) => {
      const rpc = (supabase as unknown as { rpc: PendingDatabaseRpc }).rpc.bind(supabase);
      const { data, error } = await rpc('duplicate_talkx_campaign', { p_campaign_id: id });
      if (error) throw new Error(error.message);
      const row = Array.isArray(data) ? data[0] : data;
      if (!row || typeof row !== 'object') throw new Error('O banco não confirmou a duplicação da campanha.');
      return row as unknown as TalkXCampaign;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['talkx-campaigns'] });
      toast.success('Campanha duplicada como rascunho');
    },
    onError: (e: Error) => toast.error(`Erro ao duplicar: ${e.message}`),
  });

  const addRecipients = useMutation({
    mutationFn: async ({
      campaignId,
      contactIds,
    }: {
      campaignId: string;
      contactIds: string[];
    }) => {
      // Compatibilidade do hook antigo: destinatários agora só podem ser
      // gravados pelo snapshot transacional. Insert direto violaria o trigger
      // de integridade e permitiria contador/audiência divergentes.
      const rpc = (supabase as unknown as { rpc: PendingDatabaseRpc }).rpc.bind(supabase);
      const { error } = await rpc('replace_talkx_draft_recipients', {
        p_campaign_id: campaignId,
        p_contact_ids: contactIds,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['talkx-recipients'] });
      queryClient.invalidateQueries({ queryKey: ['talkx-campaigns'] });
      toast.success('Audiência atualizada!');
    },
    // HZ2-012 — o hook antigo engolia a falha: a tela dizia "Audiência
    // atualizada!" só no caminho de sucesso, mas o erro subia sem aviso nenhum.
    onError: (e: Error) => toast.error(`Erro ao atualizar a audiência: ${e.message}`),
  });

  /**
   * Substitui o snapshot de destinatários de um rascunho em uma única transação
   * no banco. A RPC rejeita campanhas que já começaram a ser enviadas.
   */
  const replaceDraftRecipients = useMutation({
    mutationFn: async ({
      campaignId,
      contactIds,
    }: {
      campaignId: string;
      contactIds: string[];
    }) => {
      const rpc = (supabase as unknown as { rpc: PendingDatabaseRpc }).rpc.bind(supabase);
      const { data, error } = await rpc('replace_talkx_draft_recipients', {
        p_campaign_id: campaignId,
        p_contact_ids: contactIds,
      });
      if (error) throw error;
      return data as number;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['talkx-recipients'] });
      queryClient.invalidateQueries({ queryKey: ['talkx-campaigns'] });
    },
    // HZ2-012 — sem `onError` a RPC que recusa (campanha já em envio) falhava muda.
    onError: (e: Error) => toast.error(`Erro ao substituir a audiência: ${e.message}`),
  });

  /**
   * X017 — gera o snapshot de destinatários NO SERVIDOR a partir do rascunho
   * salvo: a RPC relê origem/segmento/audience_filters/seleção manual, aplica o
   * critério de elegível (talkx_audience_query, X016), regrava talkx_recipients +
   * total_recipients e exige a revisão corrente (controle otimista). Devolve
   * { eligible, suppressed, skipped_invalid }.
   */
  const snapshotDraftAudience = useMutation({
    mutationFn: async ({
      campaignId,
      expectedRevision,
    }: {
      campaignId: string;
      expectedRevision: number;
    }) => {
      const rpc = (supabase as unknown as { rpc: PendingDatabaseRpc }).rpc.bind(supabase);
      const { data, error } = await rpc('snapshot_talkx_campaign_audience', {
        p_campaign_id: campaignId,
        p_expected_revision: expectedRevision,
      });
      if (error) throw error;
      return data as { eligible: number; suppressed: number; skipped_invalid: number };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['talkx-recipients'] });
      queryClient.invalidateQueries({ queryKey: ['talkx-campaigns'] });
    },
  });

  const startCampaign = useCallback(async (campaignId: string) => {
    try {
      const { data, error } = await supabase.functions.invoke('talkx-send', {
        body: { campaignId, action: 'start' },
      });
      if (error) throw error;
      assertTalkXActionAccepted(data);
      queryClient.invalidateQueries({ queryKey: ['talkx-campaigns'] });
      toast.success('Envio iniciado; acompanhe no monitor');
      return true;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Erro desconhecido';
      toast.error(`Erro ao iniciar: ${msg}`);
      return false;
    }
  }, [queryClient]);

  const pauseCampaign = useCallback(async (campaignId: string, reason?: string) => {
    const { data, error } = await supabase.functions.invoke('talkx-send', {
      body: { campaignId, action: 'pause', reason: reason ?? null },
    });
    if (error) throw error;
    assertTalkXActionAccepted(data);
    queryClient.invalidateQueries({ queryKey: ['talkx-campaigns'] });
  }, [queryClient]);

  const cancelCampaign = useCallback(async (campaignId: string, reason?: string) => {
    const { data, error } = await supabase.functions.invoke('talkx-send', {
      body: { campaignId, action: 'cancel', reason: reason ?? null },
    });
    if (error) throw error;
    assertTalkXActionAccepted(data);
    queryClient.invalidateQueries({ queryKey: ['talkx-campaigns'] });
  }, [queryClient]);

  const sendTest = useCallback(async (connectionId: string, templateContent: string, phone: string, mediaUrl?: string | null, mediaType?: string | null, idempotencyKey?: string | null) => {
    const { data, error } = await supabase.functions.invoke('talkx-send', {
      body: { action: 'test', connectionId, templateContent, phone, mediaUrl, mediaType, idempotencyKey },
    });
    if (error) throw error;
    assertTalkXActionAccepted(data);
    return data as { success: boolean; provider_message_id?: string };
  }, []);

  return {
    campaigns: campaignsQuery.data || [],
    isLoading: campaignsQuery.isLoading,
    isError: campaignsQuery.isError,
    error: (campaignsQuery.error as Error | null) ?? null,
    isFetching: campaignsQuery.isFetching,
    isLive,
    recipients: recipientsQuery.data || [],
    recipientsLoading: recipientsQuery.isLoading,
    selectedCampaignId,
    setSelectedCampaignId,
    updateCampaign,
    updateCampaignLimits,
    saveDraftCampaign,
    deleteCampaign,
    duplicateCampaign,
    addRecipients,
    replaceDraftRecipients,
    snapshotDraftAudience,
    startCampaign,
    pauseCampaign,
    cancelCampaign,
    sendTest,
    refetchCampaigns: campaignsQuery.refetch,
  };
}
