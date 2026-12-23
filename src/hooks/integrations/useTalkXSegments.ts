import { useState } from 'react';
import { useQuery, useQueries, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fromTable } from '@/lib/supabaseHelpers';
import { useAuth } from '@/hooks/auth/useAuth';
import { toast } from 'sonner';
import { CONTACT_TYPES } from '@/utils/whatsappFileTypes';
import { CONVERSATION_STATUSES } from '@/types/chat';
import { OPERATIONAL_PRIORITY_VALUES, SENTIMENT_VALUES } from '@/lib/ai-vocabulary';
import { zonedDayStartISO } from '@/lib/localDay';
import { GROUP_CATEGORIES } from '@/hooks/groups/types';

/**
 * Fuso do filtro de segmento. O segmento e gravado como string de filtro e reusado por
 * qualquer usuario (e por contagens no servidor), entao o recorte precisa ser o mesmo para
 * todos: dias de calendario em Sao Paulo, e nao o fuso do navegador de quem montou a regra.
 */
const SEGMENT_TIMEZONE = 'America/Sao_Paulo';

/* ------------------------------------------------------------------ */
/* Modelo de regras                                                   */
/* ------------------------------------------------------------------ */

export type RuleField =
  | 'tags' | 'company' | 'contact_type' | 'conversation_status' | 'channel_type'
  | 'consent_status' | 'lead_score' | 'risk_score' | 'ai_priority' | 'ai_sentiment'
  | 'lead_origin' | 'updated_at' | 'created_at' | 'email'
  | 'city' | 'state' | 'assigned_to' | 'group_category'
  | 'real_sector' | 'real_uf'
  | 'relationship_stage' | 'rfm_segment';
export type RuleOp =
  | 'eq' | 'neq' | 'contains' | 'not_contains' | 'gt' | 'gte' | 'lt' | 'lte'
  | 'in_last_days' | 'not_in_last_days' | 'is_set' | 'is_empty';

export interface SegmentRule { id: string; field: RuleField; op: RuleOp; value: string }
export interface SegmentRuleGroup { id: string; match: 'and' | 'or'; rules: SegmentRule[] }
/**
 * Conector ENTRE grupos: um único valor para o segmento inteiro, sem
 * precedência mista. O motor combina os grupos com OU — a RPC de audiência
 * monta `AND (grupo1 OU grupo2 …)`
 * (`supabase/migrations/20261002391230_talkx_audience_rpc.sql:277`), então 'or'
 * é o padrão e o divisor do construtor mostra exatamente o que ele aplica. Este
 * campo é o único lugar que o divisor lê; 'and' entre grupos só passa a valer
 * quando a etapa de banco ensinar a RPC a ler `join`.
 */
export type SegmentJoin = 'and' | 'or';
/** Grupos são combinados com OU entre si (como no mockup "Grupo 1 OU Grupo 2"). */
export interface SegmentRules { groups: SegmentRuleGroup[]; join?: SegmentJoin }

export interface TalkXSegment {
  id: string;
  name: string;
  description: string | null;
  origin: 'zapp' | 'crm360' | 'custom';
  /** X101: `draft` é o rascunho do ciclo de vida do segmento (coluna `status`). */
  status: 'active' | 'inactive' | 'draft';
  is_favorite: boolean;
  rules: SegmentRules;
  estimated_count: number;
  last_used_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  creator?: { name: string | null } | null;
  // X101 — ciclo de vida (migration 20261207140000). `revision` sobe a cada
  // publicação; `draft_rules` é a regra salva como rascunho e ainda não publicada;
  // `archived_at` marca o segmento fora de cena (N22: arquivar, não excluir).
  tags?: string[] | null;
  details?: string | null;
  icon?: string | null;
  color?: string | null;
  revision?: number;
  draft_rules?: SegmentRules | null;
  draft_saved_at?: string | null;
  published_at?: string | null;
  published_by?: string | null;
  archived_at?: string | null;
}

export const RULE_FIELDS: { value: RuleField; label: string; kind: 'text' | 'array' | 'number' | 'date' | 'enum' | 'uuid'; category: 'basico' | 'comportamento' | 'comercial' | 'lgpd'; options?: string[]; comingSoon?: boolean; ponteOnly?: boolean }[] = [
  { value: 'tags', label: 'Tags', kind: 'array', category: 'basico' },
  { value: 'company', label: 'Empresa', kind: 'text', category: 'basico' },
  { value: 'city', label: 'Cidade', kind: 'text', category: 'basico' },
  { value: 'state', label: 'UF', kind: 'text', category: 'basico' },
  // Setor de atividade e UF REAIS (ponte Singu): o valor vive em
  // companies.ramo_atividade / company_addresses.estado (is_primary) e nao em
  // public.contacts, entao nao vem de texto livre digitado no Zapp. kind enum
  // com igualdade exata (eq/neq/is_empty); sem `options` fixas — a lista de
  // ramos/UFs vem da RPC do Singu, e uma constante local ofereceria valor que a
  // ponte pode recusar. Sem `category` nova: entram no grupo básico junto de
  // Empresa/Cidade/UF. company/city/state seguem intactos (segmentos salvos).
  // ponteOnly: requerem pré-resolução via p_contact_ids — falha fechada em
  // countAudience/resolveAudience/rulesToPostgrest (assertNoPonteOnlyFields).
  { value: 'real_sector', label: 'Setor de atividade (real)', kind: 'enum', category: 'basico', ponteOnly: true },
  { value: 'real_uf', label: 'UF (real)', kind: 'enum', category: 'basico', ponteOnly: true },
  // Valores canônicos dos grupos (mesma lista que classifica public.contacts.group_category),
  // para a regra nunca oferecer categoria que o banco não guarda.
  { value: 'group_category', label: 'Grupo', kind: 'enum', category: 'basico', options: GROUP_CATEGORIES.map((c) => c.value) },
  // X126 — estágio no funil e segmento RFM vivem na projeção comercial
  // (`talkx_contact_attributes.relationship_stage` desde X037 e `rfm_segment`
  // desde X040). O motor de audiência passou a ler os dois por LEFT JOIN
  // (migration 20261205182000), então filtrar por eles deixa de ser inerte.
  // `enum` = igualdade exata, que é o único sentido do valor gravado; um
  // `text` duplicado destes mesmos campos existia aqui e vencia o `.find()`,
  // oferecendo "contém" sobre uma coluna de valor único.
  { value: 'relationship_stage', label: 'Estágio no funil', kind: 'enum', category: 'comercial' },
  { value: 'rfm_segment', label: 'Segmento RFM', kind: 'enum', category: 'comercial' },
  { value: 'email', label: 'E-mail', kind: 'text', category: 'basico' },
  { value: 'channel_type', label: 'Canal de origem', kind: 'text', category: 'basico' },
  // X056 — a origem do lead passa a ser preenchida: `talkx_apply_contact_attributes_batch`
  // reflete o `lead_source` do CRM 360 em `contacts.lead_origin` (lote de atributos),
  // então filtrar por ela deixa de retornar sempre vazio.
  { value: 'lead_origin', label: 'Origem do lead', kind: 'text', category: 'basico' },
  { value: 'assigned_to', label: 'Responsável', kind: 'uuid', category: 'comercial' },
  // X126 ? estágio do funil e segmento RFM vivem na projeção comercial
  // (`talkx_contact_attributes.relationship_stage` desde X037 e `rfm_segment`
  // desde X040). O motor de audiência passou a ler os dois por LEFT JOIN
  // (migration 20261205182000), então filtrar por eles deixa de ser inerte.
  { value: 'relationship_stage', label: 'Estágio no funil', kind: 'enum', category: 'comercial' },
  { value: 'rfm_segment', label: 'Segmento RFM', kind: 'enum', category: 'comercial' },
  // Tipos de contato e status de conversa vem das fontes canonicas: uma regra de segmento
  // nunca pode oferecer valor que o banco rejeita (a lista local tinha 'lead'/'sicoob_gifts',
  // extintos, e omitia 3 dos 6 tipos reais).
  { value: 'contact_type', label: 'Tipo do contato', kind: 'enum', category: 'comercial', options: CONTACT_TYPES.map((t) => t.value) },
  { value: 'conversation_status', label: 'Status da conversa', kind: 'enum', category: 'comportamento', options: [...CONVERSATION_STATUSES] },
  // Nada calcula contacts.lead_score/risk_score (sempre 0/nulo): filtrar por eles nunca muda o
  // resultado. Ficam "em breve" (nao selecionaveis) ate existir calculo real a partir de dado do banco.
  { value: 'lead_score', label: 'Lead score', kind: 'number', category: 'comercial', comingSoon: true },
  { value: 'risk_score', label: 'Risco de churn', kind: 'number', category: 'comportamento', comingSoon: true },
  // Opções vindas do vocabulário canônico (IA-021/IA-022): sentimento em pt-BR
  // e prioridade na escala EN do front. Uma regra de segmento nunca pode
  // oferecer valor que o banco não guarda.
  { value: 'ai_priority', label: 'Prioridade (IA)', kind: 'enum', category: 'comportamento', options: [...OPERATIONAL_PRIORITY_VALUES] },
  { value: 'ai_sentiment', label: 'Sentimento (IA)', kind: 'enum', category: 'comportamento', options: [...SENTIMENT_VALUES] },
  { value: 'updated_at', label: 'Última interação', kind: 'date', category: 'comportamento' },
  { value: 'created_at', label: 'Data de cadastro', kind: 'date', category: 'basico' },
  { value: 'consent_status', label: 'Consentimento (LGPD)', kind: 'enum', category: 'lgpd', options: ['granted', 'unknown', 'revoked'] },
];

export const RULE_OPS: Record<string, { value: RuleOp; label: string }[]> = {
  text: [
    { value: 'eq', label: 'é igual a' }, { value: 'neq', label: 'é diferente de' },
    { value: 'contains', label: 'contém' }, { value: 'not_contains', label: 'não contém' },
    { value: 'is_set', label: 'está preenchido' }, { value: 'is_empty', label: 'está vazio' },
  ],
  enum: [{ value: 'eq', label: 'é igual a' }, { value: 'neq', label: 'é diferente de' }, { value: 'is_empty', label: 'está vazio' }],
  // uuid (ex.: public.contacts.assigned_to) aceita igualdade, mas NAO 'contem':
  // o PostgREST viraria ilike numa coluna uuid e o Postgres rejeita
  // ("operator does not exist: uuid ~~* text").
  uuid: [{ value: 'eq', label: 'é igual a' }, { value: 'neq', label: 'é diferente de' }, { value: 'is_empty', label: 'está vazio' }],
  array: [{ value: 'contains', label: 'contém' }, { value: 'not_contains', label: 'não contém' }, { value: 'is_empty', label: 'está vazio' }],
  number: [
    { value: 'eq', label: 'é igual a' }, { value: 'gt', label: 'maior que' }, { value: 'gte', label: 'maior ou igual a' },
    { value: 'lt', label: 'menor que' }, { value: 'lte', label: 'menor ou igual a' },
  ],
  date: [{ value: 'in_last_days', label: 'nos últimos (dias)' }, { value: 'not_in_last_days', label: 'há mais de (dias)' }],
};

export const emptyRules = (): SegmentRules => ({ groups: [{ id: crypto.randomUUID(), match: 'and', rules: [] }], join: 'or' });
export const newRule = (): SegmentRule => ({ id: crypto.randomUUID(), field: 'tags', op: 'contains', value: '' });

/**
 * O conector que vale para o segmento inteiro. Regras gravadas antes deste
 * campo (e as que o wizard monta) não trazem `join`: o padrão 'or' mantém o que
 * o motor sempre aplicou e evita que a tela prometa um E que a contagem/entrega
 * não fazem.
 */
export const rulesJoin = (rules: SegmentRules | null | undefined): SegmentJoin => (rules?.join === 'and' ? 'and' : 'or');

/**
 * Uma condição só é utilizável quando tem valor para o seu tipo: texto/enum/array
 * exigem valor não vazio; número e data exigem valor numérico válido (dias > 0).
 * `is_set`/`is_empty` não pedem valor. Campo desconhecido nunca é completo — a
 * condição nasce em branco no construtor e não pode ir para o motor.
 */
export function isRuleComplete(rule: SegmentRule): boolean {
  const def = RULE_FIELDS.find((f) => f.value === rule.field);
  if (!def) return false;
  if (rule.op === 'is_set' || rule.op === 'is_empty') return true;
  const value = rule.value.trim();
  if (!value) return false;
  if (def.kind === 'number') return !Number.isNaN(Number(value));
  if (def.kind === 'date') {
    const days = Number(value);
    return Number.isFinite(days) && days > 0;
  }
  return true;
}

/**
 * Separa as condições completas das incompletas. Só as completas podem ir para a
 * estimativa/PostgREST (uma regra vazia derrubaria o count para 0 e o botão para
 * de funcionar); as incompletas viram apenas a contagem que a tela exibe fora da
 * estimativa. Grupos que ficam sem nenhuma condição completa são descartados,
 * como já faz o `rulesToPostgrest`.
 */
export function splitRules(rules: SegmentRules | null | undefined): { complete: SegmentRules; incompleteCount: number; comingSoonCount: number } {
  let incompleteCount = 0;
  // Quantas das descartadas saíram por "em breve". Uma condição em branco é o
  // usuário no meio da digitação (a tela mantém a contagem anterior de propósito);
  // uma condição "em breve" está pronta e vai continuar fora para sempre, então um
  // segmento feito só delas não tem público conhecido — e não é "toda a base".
  let comingSoonCount = 0;
  const groups = (rules?.groups ?? [])
    .map((group) => {
      const completeRules = group.rules.filter((rule) => {
        // "Em breve" (lead_score/risk_score): a regra é completa e bem descrita
        // (isRuleComplete/describeRule dizem a verdade), mas a coluna nunca é
        // calculada — então fica fora da estimativa/PostgREST e barra a
        // publicação via validateSegment, sem quebrar o catálogo v2.
        if (RULE_FIELDS.find((f) => f.value === rule.field)?.comingSoon) {
          incompleteCount += 1;
          comingSoonCount += 1;
          return false;
        }
        if (isRuleComplete(rule)) return true;
        incompleteCount += 1;
        return false;
      });
      return { ...group, rules: completeRules };
    })
    .filter((group) => group.rules.length > 0);
  return { complete: { groups }, incompleteCount, comingSoonCount };
}

// Escapa \ ANTES de escapar " — em um unico passe, para nao deixar uma barra
// invertida do valor original "engolir" a aspa de fechamento do filtro
// PostgREST (js/incomplete-sanitization: sem isso, um valor terminado em \
// fecha a string do filtro antes do previsto). Virgula nao precisa de escape
// aqui: dentro de uma string entre aspas, o parser do PostgREST nao a trata
// como separador de filtros — escapa-la geraria uma barra invertida espuria
// no valor buscado (achado do Codex na PR #896: "Acme, Inc" deixava de bater
// porque o escape da virgula, ao passar por esta funcao, dobrava a barra).
const quoted = (v: string) => `"${v.replace(/[\\"]/g, (c) => (c === '\\' ? '\\\\' : '\\"'))}"`;

function ruleToFilter(r: SegmentRule): string | null {
  const def = RULE_FIELDS.find((f) => f.value === r.field);
  if (!def) return null;
  // "Em breve" nunca gera filtro PostgREST: a coluna não é calculada e qualquer
  // filtro sobre ela seria morto (sempre 0/nulo). Falha fechada via rulesToPostgrest.
  if (def.comingSoon) return null;
  // ponteOnly: requerem pré-resolução via p_contact_ids antes de chegar aqui.
  // Retornar null faz rulesToPostgrest lançar 'Regra de segmento inválida'.
  if (def.ponteOnly) return null;
  const v = r.value.trim();
  switch (r.op) {
    case 'is_set': return `${r.field}.not.is.null`;
    case 'is_empty': {
      if (def.kind === 'array') return `or(${r.field}.is.null,${r.field}.eq.{})`;
      // Coluna uuid nao compara com string vazia (`eq.`): "vazio" aqui e apenas nulo.
      if (def.kind === 'uuid') return `${r.field}.is.null`;
      return `or(${r.field}.is.null,${r.field}.eq.)`;
    }
    // "nos ultimos (dias)" / "ha mais de (dias)" sao DIAS DE CALENDARIO no fuso do produto, nao
    // uma janela de d*24h: as 22h30 em SP a janela de 7 dias alcancava o 8o dia de calendario e a
    // audiencia saia um dia mais larga. Mesma semantica de dias de calendario do R3-06 (timeline).
    case 'in_last_days': {
      const d = Number(v); if (!d) return null;
      return `${r.field}.gte.${zonedDayStartISO(SEGMENT_TIMEZONE, d - 1)}`;
    }
    case 'not_in_last_days': {
      const d = Number(v); if (!d) return null;
      return `${r.field}.lt.${zonedDayStartISO(SEGMENT_TIMEZONE, d - 1)}`;
    }
    default: break;
  }
  if (!v) return null;
  if (def.kind === 'array') {
    if (r.op === 'contains') return `${r.field}.cs.{${quoted(v)}}`;
    if (r.op === 'not_contains') return `or(${r.field}.is.null,${r.field}.not.cs.{${quoted(v)}})`;
    return null;
  }
  if (def.kind === 'number') {
    const n = Number(v); if (Number.isNaN(n)) return null;
    return `${r.field}.${r.op}.${n}`;
  }
  switch (r.op) {
    case 'eq': return `${r.field}.eq.${quoted(v)}`;
    case 'neq': return `or(${r.field}.is.null,${r.field}.neq.${quoted(v)})`;
    case 'contains': return `${r.field}.ilike.${quoted(`*${v}*`)}`;
    case 'not_contains': return `or(${r.field}.is.null,${r.field}.not.ilike.${quoted(`*${v}*`)})`;
    default: return null;
  }
}

/**
 * Converte regras válidas em filtro PostgREST. Um conjunto explicitamente
 * vazio ainda representa a base inteira, mas uma regra inválida nunca pode ser
 * silenciosamente removida: isso ampliaria a audiência sem consentimento.
 */
export function rulesToPostgrest(rules: SegmentRules | null | undefined): string | null {
  const rawGroups = rules?.groups ?? [];
  const groups = rawGroups
    .map((g) => {
      if (g.match !== 'and' && g.match !== 'or') throw new Error('Grupo de segmento inválido');
      const filters = g.rules.map((rule) => {
        const filter = ruleToFilter(rule);
        if (!filter) throw new Error(`Regra de segmento inválida: ${rule.field}`);
        return filter;
      });
      return { match: g.match, filters };
    })
    .filter((g) => g.filters.length > 0);
  if (groups.length === 0) return null;
  const parts = groups.map((g) => (g.filters.length === 1 ? g.filters[0] : `${g.match}(${g.filters.join(',')})`));
  return parts.length === 1 ? parts[0] : parts.join(',');
}

/**
 * Campos ponteOnly (real_sector, real_uf) requerem pré-resolução via
 * p_contact_ids antes de qualquer chamada à RPC de audiência. Usar esses
 * campos sem resolver a ponte primeiro produziria contagem incorreta (sempre
 * zero, porque a coluna não existe em public.contacts). Falha fechada.
 */
function assertNoPonteOnlyFields(rules: SegmentRules | null | undefined): void {
  for (const group of (rules?.groups ?? [])) {
    for (const rule of group.rules) {
      const def = RULE_FIELDS.find((f) => f.value === rule.field);
      if (def?.ponteOnly) {
        throw new Error(`Campo ${rule.field} requer pré-resolução via p_contact_ids`);
      }
    }
  }
}

/** Formato aceito pela RPC talkx_resolve_audience (X016): { groups: [...] }. */
function audienceRulesPayload(rules: SegmentRules | null | undefined): { groups: SegmentRuleGroup[] } {
  return { groups: rules?.groups ?? [] };
}

type TalkXAudienceRpc = (name: string, args: Record<string, unknown>) => Promise<{
  data: unknown;
  error: { message: string } | null;
}>;

/** Teto de uma página da RPC de audiência (X016). */
const AUDIENCE_RPC_PAGE_LIMIT = 1000;

/**
 * A contagem só vira número na tela depois de validada. Antes, `data` fora do
 * formato (null, array, `eligible` ausente ou não numérico) caía em
 * `Number(undefined ?? 0)` = 0: a tela mostrava "0 contatos" e esse zero era
 * salvo no segmento, sem distinguir público vazio de consulta que falhou.
 * Falha fechada, igual ao resto do motor.
 */
function eligibleFromRpc(value: unknown): number {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Resposta inválida da consulta de audiência.');
  }
  const raw = value as Record<string, unknown>;
  if (raw.mode !== undefined && raw.mode !== 'count') {
    throw new Error('Modo inválido na resposta da consulta de audiência.');
  }
  // `typeof === 'number'` antes do inteiro: sem isso, `Number(null)`,
  // `Number('')`, `Number(false)` e `Number([])` são todos 0, e um `eligible`
  // nulo — o caso provável num jsonb — voltaria a virar público zero em
  // silêncio, que é o defeito que esta guarda existe para fechar.
  if (typeof raw.eligible !== 'number' || !Number.isInteger(raw.eligible) || raw.eligible < 0) {
    throw new Error('Contagem inválida (eligible) na resposta da audiência.');
  }
  return raw.eligible;
}

/**
 * X017 — a contagem do público é decidida no servidor pela RPC
 * talkx_resolve_audience (X016), com o MESMO critério de elegibilidade do
 * snapshot (deleted_at/LID/telefone/visibilidade). Antes o navegador contava via
 * PostgREST filtrando só `phone not null`, o que superestimava o público.
 */
export async function countAudience(rules: SegmentRules | null | undefined, segmentIds?: string[]): Promise<number> {
  assertNoPonteOnlyFields(rules);
  const rpc = (supabase as unknown as { rpc: TalkXAudienceRpc }).rpc.bind(supabase);
  const { data, error } = await rpc('talkx_resolve_audience', {
    p_rules: audienceRulesPayload(rules),
    p_segment_ids: segmentIds ?? null,
    p_mode: 'count',
    p_limit: null,
    p_after: null,
  });
  if (error) throw new Error(error.message);
  return eligibleFromRpc(data);
}

export interface AudienceContact { id: string; name: string; nickname: string | null; phone: string; company: string | null; avatar_url: string | null; tags: string[] | null }

/**
 * X017 — a amostra/lista do público passa a vir da RPC talkx_resolve_audience
 * (modo `page`, keyset) em vez do PostgREST no navegador. O telefone chega
 * mascarado pelo servidor e a paginação percorre até `limit` (ou o fim da lista).
 */
export async function resolveAudience(rules: SegmentRules | null | undefined, limit = 5000, segmentIds?: string[]): Promise<AudienceContact[]> {
  assertNoPonteOnlyFields(rules);
  const rpc = (supabase as unknown as { rpc: TalkXAudienceRpc }).rpc.bind(supabase);
  const target = Math.max(0, Math.floor(limit));
  const rows: AudienceContact[] = [];
  let after: string | null = null;

  while (rows.length < target) {
    const pageSize = Math.min(AUDIENCE_RPC_PAGE_LIMIT, target - rows.length);
    const { data, error } = await rpc('talkx_resolve_audience', {
      p_rules: audienceRulesPayload(rules),
      p_segment_ids: segmentIds ?? null,
      p_mode: 'page',
      p_limit: pageSize,
      p_after: after,
    });
    if (error) throw new Error(error.message);
    const page = (data ?? {}) as { rows?: AudienceContact[]; has_more?: boolean; next_after?: string | null };
    const batch = page.rows ?? [];
    rows.push(...batch);
    if (!page.has_more || batch.length === 0) break;
    after = page.next_after ?? null;
    if (!after) break;
  }

  return rows;
}

export function useAudienceEstimate(rules: SegmentRules | null | undefined, enabled = true) {
  const key = JSON.stringify(rules ?? null);
  const { complete, incompleteCount, comingSoonCount } = splitRules(rules);
  return useQuery({
    queryKey: ['talkx-audience-estimate', key],
    queryFn: async () => {
      // Todas as condições do segmento são "em breve": `complete` virou
      // {groups: []}, que para o countAudience significa "toda a base" — a tela
      // mostrava a base inteira como se fosse o público do segmento. Sem condição
      // nenhuma o segmento é mesmo toda a base e a contagem vale; condição em
      // branco (digitação em curso) mantém o comportamento de antes.
      if (complete.groups.length === 0 && comingSoonCount > 0) {
        return { count: null as number | null, sample: [] as AudienceContact[], incompleteCount };
      }
      const [count, sample] = await Promise.all([countAudience(complete), resolveAudience(complete, 5)]);
      return { count: count as number | null, sample, incompleteCount };
    },
    enabled,
    staleTime: 15_000,
  });
}

/* ------------------------------------------------------------------ */
/* X109 — sub-abas "Prévia e Contatos" e "Sobreposição" do segmento     */
/* ------------------------------------------------------------------ */

export interface AudiencePage {
  rows: AudienceContact[];
  hasMore: boolean;
  nextAfter: string | null;
  /**
   * O público não pode ser listado aqui: só condições "em breve" (público
   * desconhecido, não "toda a base") ou setor/UF do CRM (ponteOnly, que a RPC
   * direta não resolve). `notComputableReason` diz qual dos dois.
   */
  notComputable: boolean;
  notComputableReason: string | null;
}

/** Algum campo ponteOnly (setor/UF do CRM) nas regras — a RPC direta não o resolve. */
function usesPonteOnlyFields(rules: SegmentRules | null | undefined): boolean {
  return (rules?.groups ?? []).some((g) => g.rules.some((r) => RULE_FIELDS.find((f) => f.value === r.field)?.ponteOnly));
}

const PONTE_ONLY_REASON = 'usa setor/UF do CRM, que a contagem direta não resolve';
const COMING_SOON_ONLY_REASON = 'só tem condições "em breve" — público desconhecido';

/**
 * Uma página (keyset) do público elegível, com as MESMAS regras que o "Público
 * estimado" conta (splitRules → só condições completas). O telefone já chega
 * mascarado pelo servidor.
 */
export async function fetchAudiencePage(rules: SegmentRules | null | undefined, limit: number, after: string | null): Promise<AudiencePage> {
  if (usesPonteOnlyFields(rules)) {
    return { rows: [], hasMore: false, nextAfter: null, notComputable: true, notComputableReason: PONTE_ONLY_REASON };
  }
  const { complete, comingSoonCount } = splitRules(rules);
  if (complete.groups.length === 0 && comingSoonCount > 0) {
    return { rows: [], hasMore: false, nextAfter: null, notComputable: true, notComputableReason: COMING_SOON_ONLY_REASON };
  }
  assertNoPonteOnlyFields(complete);
  const rpc = (supabase as unknown as { rpc: TalkXAudienceRpc }).rpc.bind(supabase);
  const { data, error } = await rpc('talkx_resolve_audience', {
    p_rules: audienceRulesPayload(complete),
    p_segment_ids: null,
    p_mode: 'page',
    p_limit: Math.min(AUDIENCE_RPC_PAGE_LIMIT, Math.max(1, Math.floor(limit))),
    p_after: after,
  });
  if (error) throw new Error(error.message);
  const page = (data ?? {}) as { rows?: AudienceContact[]; has_more?: boolean; next_after?: string | null };
  const rows = Array.isArray(page.rows) ? page.rows : [];
  const nextAfter = page.next_after ?? null;
  return { rows, hasMore: !!page.has_more && rows.length > 0 && !!nextAfter, nextAfter, notComputable: false, notComputableReason: null };
}

/** Paginação Anterior/Próxima sobre fetchAudiencePage; a pilha de cursores zera quando as regras mudam. */
export function useAudiencePage(
  rules: SegmentRules | null | undefined,
  pageSize = 25,
  enabled = true,
  /** X109 — filtro por nome/telefone/e-mail aplicado sobre a página (o telefone chega mascarado). */
  search: string = '',
) {
  const rulesSig = JSON.stringify(rules ?? null);
  const [cursor, setCursor] = useState<{ forRules: string; stack: (string | null)[] }>({ forRules: rulesSig, stack: [null] });
  const stack = cursor.forRules === rulesSig ? cursor.stack : [null];
  const after = stack[stack.length - 1];
  const query = useQuery({
    queryKey: ['talkx-audience-page', rulesSig, pageSize, after],
    queryFn: () => fetchAudiencePage(rules, pageSize, after),
    enabled,
    staleTime: 15_000,
  });
  const data = query.data;
  // A busca não pode ir para a RPC (o keyset é do servidor, a paginação ficaria
  // furada): filtra a página já carregada, o que basta para achar um contato na prévia.
  const term = search.trim().toLowerCase();
  const filtered = term && data
    ? {
        ...data,
        rows: data.rows.filter((c) =>
          [c.name, c.nickname, c.phone, c.company].some((v) => (v ?? '').toLowerCase().includes(term))),
      }
    : data;
  return {
    data: filtered,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error as Error | null,
    refetch: () => { void query.refetch(); },
    page: stack.length,
    canPrev: stack.length > 1,
    canNext: !!data?.hasMore && !!data.nextAfter,
    next: () => {
      if (!data?.hasMore || !data.nextAfter) return;
      setCursor({ forRules: rulesSig, stack: [...stack, data.nextAfter] });
    },
    prev: () => {
      if (stack.length <= 1) return;
      setCursor({ forRules: rulesSig, stack: stack.slice(0, -1) });
    },
  };
}

/** Teto de segmentos comparados de uma vez: cada um custa 2 contagens na base inteira. */
export const SEGMENT_OVERLAP_MAX = 10;

export type SegmentOverlapRow =
  | { segment: TalkXSegment; status: 'skipped'; reason: string }
  | { segment: TalkXSegment; status: 'loading' }
  | { segment: TalkXSegment; status: 'error'; error: string }
  | { segment: TalkXSegment; status: 'ok'; otherCount: number; intersection: number; pctOfBase: number };

/**
 * Regras que a sobreposição pode contar no servidor. Monta SEMPRE no cliente
 * (splitRules), nunca por p_segment_ids: o servidor leria as regras salvas cruas
 * (campo "em breve" entra na conta, ponteOnly e regra incompleta dão erro) e o
 * número deixaria de bater com o "Público estimado".
 */
function overlapRulesOf(seg: TalkXSegment): { rules: SegmentRules } | { skip: string } {
  if (usesPonteOnlyFields(seg.rules)) return { skip: PONTE_ONLY_REASON };
  const { complete, comingSoonCount } = splitRules(seg.rules);
  if (complete.groups.length === 0 && comingSoonCount > 0) return { skip: COMING_SOON_ONLY_REASON };
  return { rules: complete };
}

/** A ∪ B no motor (grupos com OU). Segmento sem condição é a base inteira, então a união também é. */
function unionRules(a: SegmentRules, b: SegmentRules): SegmentRules {
  if (a.groups.length === 0 || b.groups.length === 0) return { groups: [] };
  return { groups: [...a.groups, ...b.groups] };
}

/**
 * |A ∩ B| = |A| + |B| − |A ∪ B|, com as três contagens na RPC talkx_resolve_audience
 * (modo count). Só consulta com `enabled` (aba aberta): são 1 + 2N varreduras da base.
 */
export function useSegmentOverlap(base: TalkXSegment, others: TalkXSegment[], enabled: boolean) {
  const baseRules = overlapRulesOf(base);
  const compared = others.slice(0, SEGMENT_OVERLAP_MAX);
  const plans = compared.map((segment) => ({ segment, plan: overlapRulesOf(segment) }));
  const baseOk = 'rules' in baseRules;
  const queries = useQueries({
    queries: [
      {
        queryKey: ['talkx-audience-overlap-count', JSON.stringify(baseOk ? baseRules.rules : null)],
        queryFn: () => countAudience(baseOk ? baseRules.rules : null),
        enabled: enabled && baseOk,
        staleTime: 30_000,
      },
      ...plans.flatMap(({ plan }) => {
        const otherRules = 'rules' in plan ? plan.rules : null;
        const run = enabled && baseOk && !!otherRules;
        const union = baseOk && otherRules ? unionRules(baseRules.rules, otherRules) : null;
        return [
          { queryKey: ['talkx-audience-overlap-count', JSON.stringify(otherRules)], queryFn: () => countAudience(otherRules), enabled: run, staleTime: 30_000 },
          { queryKey: ['talkx-audience-overlap-count', JSON.stringify(union)], queryFn: () => countAudience(union), enabled: run, staleTime: 30_000 },
        ];
      }),
    ],
  });
  const baseQuery = queries[0];
  const rows: SegmentOverlapRow[] = plans.map(({ segment, plan }, i) => {
    if ('skip' in plan) return { segment, status: 'skipped', reason: plan.skip };
    const other = queries[1 + i * 2];
    const union = queries[2 + i * 2];
    const failed = [baseQuery, other, union].find((q) => q.isError);
    if (failed) return { segment, status: 'error', error: (failed.error as Error | null)?.message ?? 'Falha ao contar o público' };
    if (baseQuery.data == null || other.data == null || union.data == null) return { segment, status: 'loading' };
    const intersection = Math.max(0, baseQuery.data + other.data - union.data);
    const pctOfBase = baseQuery.data > 0 ? (intersection / baseQuery.data) * 100 : 0;
    return { segment, status: 'ok', otherCount: other.data, intersection, pctOfBase };
  });
  return {
    baseSkipReason: 'skip' in baseRules ? baseRules.skip : null,
    baseCount: baseQuery.data ?? null,
    baseError: baseQuery.isError ? ((baseQuery.error as Error | null)?.message ?? 'Falha ao contar o público') : null,
    rows,
    truncated: others.length > SEGMENT_OVERLAP_MAX,
    refetch: () => { queries.forEach((q) => { if (q.isError) void q.refetch(); }); },
  };
}

/* ------------------------------------------------------------------ */
/* X103 — KPIs da biblioteca de segmentos (RPC talkx_segment_library_stats) */
/* ------------------------------------------------------------------ */

/** Um ponto da série mensal da RPC (`series[8]`), do mês mais antigo ao corrente. */
export interface TalkXSegmentLibraryMonth {
  month: string;
  has_data: boolean;
  total_segments: number | null;
  active_segments: number | null;
  crm360_segments: number | null;
  deliveries: number | null;
  conversions: number | null;
  conversion_pct: number | null;
}

export interface TalkXSegmentLibraryConversion {
  value_pct: number | null;
  previous_pct: number | null;
  delta_pp: number | null;
  has_data: boolean;
  deliveries: number;
  conversions: number;
  previous_deliveries: number;
  previous_conversions: number;
  min_deliveries: number;
}

export interface TalkXSegmentLibraryStats {
  generated_at: string;
  timezone: string;
  month_start: string;
  total_segments: number;
  active_this_month: number;
  active_previous_month: number;
  active_delta: number;
  crm360_connected: number;
  crm360_previous_month: number;
  crm360_delta: number;
  conversion: TalkXSegmentLibraryConversion;
  series: TalkXSegmentLibraryMonth[];
}

type TalkXLibraryStatsRpc = (name: string, args: Record<string, unknown>) => Promise<{
  data: unknown;
  error: { message: string } | null;
}>;

/** Chave da consulta dos KPIs (X103) — a mesma usada para invalidar depois de salvar. */
export const LIBRARY_STATS_QUERY_KEY = ['talkx-segment-library-stats', SEGMENT_TIMEZONE] as const;

/**
 * X103 — os KPIs da biblioteca são decididos no servidor pela RPC
 * `talkx_segment_library_stats`. O navegador não soma mais `estimated_count` nem
 * conta `status = 'active'`: "Ativos este mês" é uso real (campanha iniciada no
 * mês) e "Conversão média" vem das entregas/conversões com base mínima.
 */
export function useSegmentLibraryStats() {
  return useQuery({
    queryKey: LIBRARY_STATS_QUERY_KEY,
    queryFn: async () => {
      const rpc = (supabase as unknown as { rpc: TalkXLibraryStatsRpc }).rpc.bind(supabase);
      const { data, error } = await rpc('talkx_segment_library_stats', { p_timezone: SEGMENT_TIMEZONE });
      if (error) throw new Error(error.message);
      return data as TalkXSegmentLibraryStats;
    },
    staleTime: 60_000,
  });
}

/* ------------------------------------------------------------------ */
/* X115 — filtros e paginação da biblioteca (tela 02)                  */
/* ------------------------------------------------------------------ */

/**
 * X115 — o recorte da biblioteca de segmentos vive na URL (para o endereço ser
 * compartilhável) e o tamanho de página é preferência do operador (localStorage,
 * por usuário). As funções desta seção são puras de propósito: a tela lê e
 * escreve o recorte por elas, e o teste prova a ida (URL -> tela) e a volta
 * (tela -> URL) sem depender de cliques.
 *
 * As chaves levam o prefixo `seg` porque a URL do Talk X já usa `tab`, `sub`,
 * `view`, `wizard` e `step` (`talkxTabRoute`/`talkxWizardRoute`): o mesmo
 * endereço carrega a aba e o recorte sem um sobrescrever o outro.
 */
export const SEGMENT_LIBRARY_URL = {
  search: 'segq',
  origin: 'segorigem',
  status: 'segstatus',
  owner: 'segproprietario',
  page: 'segpagina',
  pageSize: 'segporpagina',
} as const;

/** Valor do filtro de proprietário para o segmento sem `created_by`. */
export const SEGMENT_LIBRARY_OWNER_NONE = 'sem-proprietario';

export interface SegmentLibraryFilters {
  search: string;
  origin: string;
  status: string;
  owner: string;
  page: number;
}

export const DEFAULT_SEGMENT_LIBRARY_FILTERS: SegmentLibraryFilters = {
  search: '', origin: 'all', status: 'all', owner: 'all', page: 1,
};

/** Padrão da biblioteca: 8 por página (o valor que a main já usa; o kit oferece 8/10/20/50). */
export const SEGMENT_LIBRARY_PAGE_SIZE_DEFAULT = 8;

/** As opções do seletor são as do kit (`TalkXPagination`). */
export const SEGMENT_LIBRARY_PAGE_SIZES = [8, 10, 20, 50] as const;

const SEGMENT_LIBRARY_ORIGINS = ['all', 'zapp', 'crm360', 'custom'] as const;
const SEGMENT_LIBRARY_STATUSES = ['all', 'active', 'inactive', 'draft'] as const;

function valorDoDominio(valor: string | null, dominio: readonly string[]): string {
  return valor && dominio.includes(valor) ? valor : 'all';
}

/**
 * Lê o recorte da URL. Valor ausente, vazio ou fora do domínio cai no padrão —
 * um endereço colado com `segstatus=qualquercoisa` não deixa a lista vazia sem
 * que o usuário veja filtro nenhum ativo.
 */
export function parseSegmentLibraryFilters(search: string): SegmentLibraryFilters {
  const params = new URLSearchParams(search);
  const pagina = Number(params.get(SEGMENT_LIBRARY_URL.page));
  const owner = params.get(SEGMENT_LIBRARY_URL.owner) ?? '';
  return {
    search: params.get(SEGMENT_LIBRARY_URL.search) ?? '',
    origin: valorDoDominio(params.get(SEGMENT_LIBRARY_URL.origin), SEGMENT_LIBRARY_ORIGINS),
    status: valorDoDominio(params.get(SEGMENT_LIBRARY_URL.status), SEGMENT_LIBRARY_STATUSES),
    owner: owner || 'all',
    page: Number.isInteger(pagina) && pagina > 0 ? pagina : 1,
  };
}

/** Tamanho de página pedido por um endereço compartilhado (fora do kit → null). */
export function readSegmentLibraryPageSizeFromUrl(search: string): number | null {
  const bruto = Number(new URLSearchParams(search).get(SEGMENT_LIBRARY_URL.pageSize));
  return isSegmentLibraryPageSize(bruto) ? bruto : null;
}

/**
 * Monta a URL com o recorte. Valor no padrão SAI da URL: o endereço de "nenhum
 * filtro" volta a ser o endereço limpo, e os parâmetros do módulo (`tab`, `sub`,
 * `view`, `wizard`, `step`) seguem intactos.
 */
export function formatSegmentLibraryUrl(current: URL, filters: SegmentLibraryFilters, pageSize: number | null): string {
  const url = new URL(current.href);
  escreverParam(url.searchParams, SEGMENT_LIBRARY_URL.search, filters.search, '');
  escreverParam(url.searchParams, SEGMENT_LIBRARY_URL.origin, filters.origin, 'all');
  escreverParam(url.searchParams, SEGMENT_LIBRARY_URL.status, filters.status, 'all');
  escreverParam(url.searchParams, SEGMENT_LIBRARY_URL.owner, filters.owner, 'all');
  escreverParam(url.searchParams, SEGMENT_LIBRARY_URL.page, String(filters.page), '1');
  escreverParam(
    url.searchParams,
    SEGMENT_LIBRARY_URL.pageSize,
    pageSize === null ? '' : String(pageSize),
    String(SEGMENT_LIBRARY_PAGE_SIZE_DEFAULT),
  );
  return `${url.pathname}${url.search}${url.hash}`;
}

function escreverParam(params: URLSearchParams, chave: string, valor: string, padrao: string): void {
  if (valor && valor !== padrao) params.set(chave, valor);
  else params.delete(chave);
}

/**
 * Escreve o recorte na URL sem entrada de histórico: filtrar não é navegar.
 *
 * O estado é PRESERVADO e apenas marcado com `seglib`: passar `null` (ou um
 * objeto novo do zero) apagaria o `idx`/`key` que o roteador gravou em
 * `history.state` e quebraria o voltar/avançar do navegador.
 */
export function syncSegmentLibraryUrl(filters: SegmentLibraryFilters, pageSize: number | null): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  const atual = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  const proxima = formatSegmentLibraryUrl(new URL(window.location.href), filters, pageSize);
  // Endereço já certo: não mexe no histórico (nem no `history.state` do roteador).
  if (proxima === atual) return;
  const estado = { ...(window.history.state ?? {}), seglib: true };
  window.history.replaceState(estado, '', proxima);
}

/**
 * Tira da URL os parâmetros `seg*` do recorte (sem entrada de histórico). A tela
 * chama ao sair, para o recorte não vazar para as outras abas do Talk X.
 */
export function clearSegmentLibraryUrl(): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  const url = new URL(window.location.href);
  let mudou = false;
  Object.values(SEGMENT_LIBRARY_URL).forEach((chave) => {
    if (url.searchParams.has(chave)) { url.searchParams.delete(chave); mudou = true; }
  });
  if (mudou) window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

export function segmentLibraryPageSizeKey(userId: string | null | undefined): string {
  return `zapp.talkx.segments.page-size:${userId ?? 'anonimo'}`;
}

export function isSegmentLibraryPageSize(value: unknown): value is number {
  return typeof value === 'number' && (SEGMENT_LIBRARY_PAGE_SIZES as readonly number[]).includes(value);
}

/**
 * Preferência de tamanho de página do operador. Leitura defensiva: valor fora
 * das opções do kit, chave ausente ou storage indisponível caem no padrão (8).
 */
export function readSegmentLibraryPageSize(userId: string | null | undefined): number {
  try {
    const bruto = Number(window.localStorage.getItem(segmentLibraryPageSizeKey(userId)));
    return isSegmentLibraryPageSize(bruto) ? bruto : SEGMENT_LIBRARY_PAGE_SIZE_DEFAULT;
  } catch {
    return SEGMENT_LIBRARY_PAGE_SIZE_DEFAULT;
  }
}

export function saveSegmentLibraryPageSize(userId: string | null | undefined, size: number): void {
  if (!isSegmentLibraryPageSize(size)) return;
  try {
    window.localStorage.setItem(segmentLibraryPageSizeKey(userId), String(size));
  } catch {
    /* storage indisponível: a escolha vale para esta tela, sem persistir */
  }
}

/* ------------------------------------------------------------------ */
/* X114 — seleção em massa e ações pela RPC guardada                   */
/* (talkx_segment_bulk_action, entregue em t_9c7ad8fc)                 */
/* ------------------------------------------------------------------ */

/**
 * Ações que a RPC guardada aceita. "Excluir" da biblioteca é `archive`
 * (decisão N22: arquivar, não apagar).
 */
export type TalkXSegmentBulkAction = 'draft' | 'activate' | 'deactivate' | 'archive' | 'tag';

/**
 * Uma linha da RPC `talkx_segment_bulk_action`: o resultado é POR SEGMENTO — o
 * lote nunca devolve um único veredito nem para no primeiro item recusado.
 */
export interface TalkXSegmentBulkResult {
  segment_id: string;
  action: TalkXSegmentBulkAction;
  succeeded: boolean;
  status: string | null;
  archived_at: string | null;
  tags: string[] | null;
  error_code: string | null;
  error_message: string | null;
}

/** Teto de ids por chamada da RPC (t_9c7ad8fc); acima disso o lote é dividido. */
export const BULK_ACTION_MAX_IDS = 200;

type TalkXBulkRpc = (name: string, args: Record<string, unknown>) => Promise<{
  data: unknown;
  error: { message: string; code?: string | null } | null;
}>;

/** Resultado de falha de um segmento: nada foi aplicado e o hook diz o porquê. */
const bulkFailure = (
  segmentId: string,
  action: TalkXSegmentBulkAction,
  code: string,
  message: string,
): TalkXSegmentBulkResult => ({
  segment_id: segmentId,
  action,
  succeeded: false,
  status: null,
  archived_at: null,
  tags: null,
  error_code: code,
  error_message: message,
});

/**
 * Aplica uma ação da biblioteca a vários segmentos pela RPC guardada
 * `talkx_segment_bulk_action`. A guarda de uso de X101 é decidida NO SERVIDOR,
 * por segmento: item em campanha `scheduled`/`sending`/`paused` volta
 * `succeeded: false` com `error_code` `P0001` e o nome da campanha dentro de
 * `error_message`. O hook repete o veredito do servidor — item bloqueado nunca
 * aparece como aplicado.
 *
 * O lote é dividido em chamadas de no máximo `BULK_ACTION_MAX_IDS` (a RPC recusa
 * acima disso) e a falha de uma chamada não descarta as outras: cada segmento
 * recebe o próprio resultado.
 */
export async function applySegmentBulkAction(input: {
  action: TalkXSegmentBulkAction;
  ids: string[];
  tag?: string;
}): Promise<TalkXSegmentBulkResult[]> {
  // Ids únicos, como a própria RPC faz — sem isto um id repetido ficaria "sem
  // resposta" na hora de casar as linhas devolvidas.
  const ids = Array.from(new Set(input.ids.filter((id) => typeof id === 'string' && id.trim() !== '')));
  if (ids.length === 0) throw new Error('Selecione ao menos um segmento.');
  const tag = input.tag?.trim();
  // Falha fechada ANTES de chamar o servidor: entrada inválida não aplica nada.
  if (input.action === 'tag' && !tag) throw new Error('Informe a tag para aplicar em massa.');

  const rpc = (supabase as unknown as { rpc: TalkXBulkRpc }).rpc.bind(supabase);
  const results: TalkXSegmentBulkResult[] = [];

  for (let start = 0; start < ids.length; start += BULK_ACTION_MAX_IDS) {
    const chunk = ids.slice(start, start + BULK_ACTION_MAX_IDS);
    const args: Record<string, unknown> = { p_action: input.action, p_segment_ids: chunk };
    if (input.action === 'tag') args.p_tag = tag;
    const { data, error } = await rpc('talkx_segment_bulk_action', args);

    if (error) {
      // Erro de entrada/transporte desta chamada: nada dela foi aplicado. Vira
      // falha item a item em vez de derrubar o lote inteiro.
      for (const id of chunk) results.push(bulkFailure(id, input.action, error.code ?? 'ERRO', error.message));
      continue;
    }

    const rows = (Array.isArray(data) ? data : []) as TalkXSegmentBulkResult[];
    const byId = new Map(rows.map((row) => [row.segment_id, row]));
    for (const id of chunk) {
      const row = byId.get(id);
      // Sem linha para o segmento não há prova de aplicação: falha, não sucesso.
      results.push(row
        ? { ...row, succeeded: row.succeeded === true }
        : bulkFailure(id, input.action, 'SEM_RESPOSTA', 'O servidor não respondeu por este segmento.'));
    }
  }

  return results;
}

/* ------------------------------------------------------------------ */
/* CRUD                                                               */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* X101 — ciclo de vida do segmento (rascunho -> publicado -> arquivado) */
/* ------------------------------------------------------------------ */

/** O que o construtor manda para o servidor: regra + rótulos do cartão. */
export interface TalkXSegmentLifecycleDraft {
  name?: string;
  description?: string | null;
  details?: string | null;
  icon?: string | null;
  color?: string | null;
  tags?: string[];
  rules: SegmentRules;
}

/** Resposta das RPCs de ciclo de vida (todas devolvem jsonb com `ok`). */
export interface TalkXSegmentDraftResult {
  id: string;
  revision: number;
  status: string;
  draft_saved_at: string | null;
}

export interface TalkXSegmentPublishResult {
  id: string;
  revision: number;
  estimated_count: number;
  version_id: string;
  published_at: string | null;
}

type TalkXLifecycleRpc = (name: string, args: Record<string, unknown>) => Promise<{
  data: unknown;
  error: { message: string; code?: string | null } | null;
}>;

const SEGMENT_LIFECYCLE_MESSAGES: Record<string, string> = {
  not_authenticated: 'Sessão expirada: entre novamente para mexer nos segmentos.',
  not_authorized: 'Só quem criou o segmento ou um admin/supervisor pode alterá-lo.',
  segment_not_found: 'Este segmento não existe mais.',
  stale_segment: 'Alguém publicou este segmento enquanto você editava. Recarregue para ver a versão atual antes de salvar.',
  no_draft_to_publish: 'Não há alterações pendentes para publicar.',
  invalid_rules: 'A regra do segmento não é válida para o motor de público.',
  invalid_rules_payload: 'A regra do segmento chegou vazia ou fora do formato esperado.',
  invalid_name: 'O segmento precisa de um nome.',
  invalid_tags: 'As tags do segmento chegaram fora do formato esperado.',
  invalid_payload: 'Os dados do segmento chegaram incompletos.',
  segment_in_use: 'O segmento está em campanha agendada, enviando ou pausada: cancele a campanha antes de arquivar.',
};

/**
 * Traduz o código devolvido pelas RPCs de ciclo de vida. A guarda de uso manda o
 * motivo dentro de `detail` (nome e status da campanha): o aviso na tela precisa
 * dizer QUAL campanha impede o arquivamento, senão o operador fica sem saída.
 */
export function segmentLifecycleErrorMessage(error: unknown): string {
  const mensagem = error instanceof Error ? error.message : String(error ?? '');
  const [codigo, detalhe] = mensagem.split('|');
  if (codigo === 'segment_in_use' && detalhe) {
    return `${SEGMENT_LIFECYCLE_MESSAGES.segment_in_use} ${detalhe}`;
  }
  return SEGMENT_LIFECYCLE_MESSAGES[codigo] ?? mensagem;
}

/**
 * Chama uma RPC de ciclo de vida. Essas funções NÃO devolvem erro PostgREST para
 * recusa de negócio: respondem 200 com `{ok:false, error, detail}`. Sem desembrulhar,
 * a tela trataria segmento barrado pela guarda como sucesso.
 */
async function callSegmentLifecycleRpc(
  name: string,
  args: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const rpc = (supabase as unknown as { rpc: TalkXLifecycleRpc }).rpc.bind(supabase);
  const { data, error } = await rpc(name, args);
  if (error) throw new Error(error.message || 'talkx_rpc_failed');
  const payload = (data ?? {}) as Record<string, unknown>;
  if (payload.ok !== true) {
    const codigo = typeof payload.error === 'string' ? payload.error : 'talkx_rpc_failed';
    const detalhe = typeof payload.detail === 'string' ? payload.detail : '';
    throw new Error(detalhe ? `${codigo}|${detalhe}` : codigo);
  }
  return payload;
}

/** Modo de visualização da biblioteca de segmentos: lista (uma coluna) ou grade. */
export type TalkXSegmentsViewMode = 'list' | 'grid';

export function useTalkXSegments() {
  const qc = useQueryClient();
  const { profile } = useAuth();
  // Alternância lista/grade da biblioteca. O projeto não persiste preferência de
  // modo (Contatos também guarda `viewMode` em estado local): fica na sessão.
  const [viewMode, setViewMode] = useState<TalkXSegmentsViewMode>('list');

  const segmentsQuery = useQuery({
    queryKey: ['talkx-segments'],
    queryFn: async () => {
      const { data, error } = await fromTable('talkx_segments')
        .select('*, creator:created_by(name)')
        .order('is_favorite', { ascending: false })
        .order('updated_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as TalkXSegment[];
    },
  });

  const libraryStatsQuery = useSegmentLibraryStats();

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['talkx-segments'] });
    // Publicar/editar/excluir segmento muda o estoque e a origem dos KPIs: sem
    // isto o total do topo fica velho até o próximo recarregamento.
    qc.invalidateQueries({ queryKey: LIBRARY_STATS_QUERY_KEY });
  };

  const createSegment = useMutation({
    mutationFn: async (input: Partial<TalkXSegment> & { name: string; rules: SegmentRules }) => {
      // O perfil pode ainda não ter carregado quando o clique acontece; sem o id
      // a RLS rejeita o insert (created_by nulo). Falha com mensagem clara em vez
      // de gravar um segmento órfão.
      const userId = profile?.id;
      if (!userId) throw new Error('Perfil ainda não carregado');
      const estimated_count = await countAudience(input.rules);
      const { data, error } = await fromTable('talkx_segments')
        .insert({ ...input, estimated_count, created_by: userId })
        .select().single();
      if (error) throw error;
      return data as TalkXSegment;
    },
    onSuccess: () => { invalidate(); toast.success('Segmento publicado'); },
    onError: (e: Error) => toast.error(`Erro ao salvar segmento: ${e.message}`),
  });

  const updateSegment = useMutation({
    mutationFn: async ({ id, ...updates }: Partial<TalkXSegment> & { id: string }) => {
      if (!profile?.id) throw new Error('Perfil ainda não carregado');
      const patch: Record<string, unknown> = { ...updates };
      delete patch.creator;
      if (updates.rules) patch.estimated_count = await countAudience(updates.rules);
      const { data, error } = await fromTable('talkx_segments').update(patch).eq('id', id).select().single();
      if (error) throw error;
      return data as TalkXSegment;
    },
    onSuccess: () => invalidate(),
    onError: (e: Error) => toast.error(`Erro ao atualizar segmento: ${e.message}`),
  });

  const deleteSegment = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await fromTable('talkx_segments').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => { invalidate(); toast.success('Segmento excluído'); },
    onError: (e: Error) => toast.error(`Erro ao excluir: ${e.message}`),
  });

  const refreshEstimates = useMutation({
    mutationFn: async (segments: TalkXSegment[]) => {
      // O `map` dispara todos os recálculos de uma vez, então o Promise.all NÃO
      // cancelava os outros — eles rodavam até o fim. O que se perdia era a
      // APURAÇÃO: na primeira rejeição o `onSuccess` não rodava, logo não havia
      // `invalidate()` e os números recalculados não chegavam à tela; sem
      // `onError`, ninguém era avisado; e o erro do próprio UPDATE era ignorado,
      // então uma falha de RLS passava como sucesso. `allSettled` conta quem
      // falhou, o `onSettled` sempre atualiza a lista e o aviso chega ao usuário.
      const results = await Promise.allSettled(segments.map(async (s) => {
        const estimated_count = await countAudience(s.rules);
        if (estimated_count === s.estimated_count) return;
        const { error } = await fromTable('talkx_segments').update({ estimated_count }).eq('id', s.id);
        if (error) throw error;
      }));
      const falhas = results.filter((r) => r.status === 'rejected').length;
      if (falhas > 0) throw new Error(`${falhas} de ${segments.length} segmento(s) não recalculado(s)`);
    },
    // Mesmo com falha parcial a lista volta do servidor: o que deu certo já mudou no banco.
    onSettled: () => invalidate(),
    onError: (e: Error) => toast.error(`Recontagem incompleta: ${e.message}`),
  });

  // X101 — rascunho, publicação com revisão e versão, descarte, arquivo e restauração.
  // A tela NÃO grava mais regra por UPDATE direto: `updateSegment` segue servindo
  // metadados (favorito, status, nome do cartão), mas regra que muda de público
  // passa por aqui, que é quem valida o motor, conta o público e versiona.
  const saveSegmentDraft = useMutation({
    mutationFn: async (input: {
      id: string | null;
      expectedRevision?: number | null;
      draft: TalkXSegmentLifecycleDraft;
    }) => {
      const payload = await callSegmentLifecycleRpc('save_talkx_segment_draft', {
        p_segment_id: input.id,
        p_expected_revision: input.expectedRevision ?? null,
        p_payload: input.draft,
      });
      return payload as unknown as TalkXSegmentDraftResult;
    },
    onSuccess: () => { invalidate(); toast.success('Rascunho do segmento salvo'); },
    onError: (e: Error) => toast.error(segmentLifecycleErrorMessage(e)),
  });

  const publishSegment = useMutation({
    mutationFn: async (input: { id: string; expectedRevision?: number | null; note?: string | null }) => {
      const payload = await callSegmentLifecycleRpc('publish_talkx_segment', {
        p_segment_id: input.id,
        p_expected_revision: input.expectedRevision ?? null,
        p_note: input.note ?? null,
      });
      return payload as unknown as TalkXSegmentPublishResult;
    },
    onSuccess: (payload) => {
      invalidate();
      toast.success(`Segmento publicado (revisão ${payload.revision}, ${payload.estimated_count.toLocaleString('pt-BR')} contatos)`);
    },
    onError: (e: Error) => toast.error(segmentLifecycleErrorMessage(e)),
  });

  const discardSegmentDraft = useMutation({
    mutationFn: async (id: string) => {
      const payload = await callSegmentLifecycleRpc('discard_talkx_segment_draft', { p_segment_id: id });
      return Boolean(payload.deleted);
    },
    onSuccess: (deleted) => {
      invalidate();
      toast.success(deleted ? 'Rascunho descartado e segmento removido' : 'Rascunho descartado');
    },
    onError: (e: Error) => toast.error(segmentLifecycleErrorMessage(e)),
  });

  const archiveSegment = useMutation({
    mutationFn: async (id: string) => {
      await callSegmentLifecycleRpc('archive_talkx_segment', { p_segment_id: id });
    },
    onSuccess: () => { invalidate(); toast.success('Segmento arquivado'); },
    onError: (e: Error) => toast.error(segmentLifecycleErrorMessage(e)),
  });

  const restoreSegment = useMutation({
    mutationFn: async (id: string) => {
      await callSegmentLifecycleRpc('restore_talkx_segment', { p_segment_id: id });
    },
    onSuccess: () => { invalidate(); toast.success('Segmento restaurado'); },
    onError: (e: Error) => toast.error(segmentLifecycleErrorMessage(e)),
  });

  // X114 — seleção em massa da biblioteca. Guardamos só os ids: "selecionar
  // todos" é o que a tela considerar visível (filtro/página), não o catálogo.
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const bulkAction = useMutation({
    mutationFn: (input: { action: TalkXSegmentBulkAction; ids?: string[]; tag?: string }) =>
      applySegmentBulkAction({ action: input.action, ids: input.ids ?? selectedIds, tag: input.tag }),
    // A ação pode mudar status/arquivo/tags: lista e KPIs voltam do servidor.
    onSuccess: () => invalidate(),
  });

  return {
    segments: segmentsQuery.data ?? [],
    isLoading: segmentsQuery.isLoading,
    isError: segmentsQuery.isError,
    error: segmentsQuery.error as Error | null,
    refetch: segmentsQuery.refetch,
    // X103 — KPIs da biblioteca; a tela não recalcula nada no navegador.
    libraryStats: libraryStatsQuery.data ?? null,
    libraryStatsLoading: libraryStatsQuery.isLoading,
    libraryStatsError: libraryStatsQuery.error as Error | null,
    refetchLibraryStats: libraryStatsQuery.refetch,
    createSegment, updateSegment, deleteSegment, refreshEstimates,
    // X101 — o ciclo de vida é sempre por RPC: a regra publicada nunca é
    // sobrescrita por um UPDATE vindo da tela.
    saveSegmentDraft, publishSegment, discardSegmentDraft, archiveSegment, restoreSegment,
    viewMode, setViewMode,
    // X114 — seleção e ações em massa (RPC guardada talkx_segment_bulk_action).
    // `runBulkAction` devolve o resultado POR SEGMENTO; a tela decide o que
    // mostrar, mas item barrado pela guarda chega aqui com `succeeded: false`.
    // Preferência de tamanho de página é por usuário (localStorage); a tela lê o id daqui.
    userId: profile?.id ?? null,
    selectedIds,
    isSelected: (id: string) => selectedIds.includes(id),
    toggleSelect: (id: string) => setSelectedIds((prev) =>
      (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])),
    selectAll: (ids: string[]) => setSelectedIds(Array.from(new Set(ids))),
    clearSelection: () => setSelectedIds([]),
    runBulkAction: (input: { action: TalkXSegmentBulkAction; ids?: string[]; tag?: string }) =>
      bulkAction.mutateAsync(input),
    isBulkRunning: bulkAction.isPending,
  };
}
