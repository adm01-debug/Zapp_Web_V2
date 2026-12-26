import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useTalkX, TalkXCampaign } from '@/hooks/integrations/useTalkX';
import { useTalkXSegments, resolveAudience, countAudience, RULE_FIELDS, RULE_OPS, emptyRules, type SegmentRules, type SegmentRule, type SegmentRuleGroup, type RuleField, type RuleOp } from '@/hooks/integrations/useTalkXSegments';
import { useTalkXTemplates } from '@/hooks/integrations/useTalkXTemplates';
import { fromTable } from '@/lib/supabaseHelpers';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { useAuth } from '@/hooks/auth/useAuth';
import { gravarTalkXCampaignAb, type TalkXAbMetric } from '@/hooks/integrations/useTalkXAbStats';
import { SPEED_PROFILES, estimateSeconds, fmtDurationShort } from './talkxShared';
import { hydrateTalkxInteractive, validateTalkxInteractive, type TalkxInteractive } from './talkxInteractive';
import { ALL_WEEKDAYS, normalizeSendWeekdays } from './tracking/talkxCampaignRules';

/**
 * X128 — chips de variável do passo 2 na ORDEM DO MOCK 08 (`{{nome}}`,
 * `{{empresa}}`, `{{saudacao}}`, `{{vendedor}}`, `{{data_atual}}`, `{{link}}`).
 * Todas resolvem em `personalizePreview` (prévia) e no envio real: as chaves
 * novas já estão no conjunto reservado do kernel de personalização.
 */
export const VARIABLES = [
  { key: '{{nome}}', label: 'Primeiro Nome', desc: 'Insere o primeiro nome do contato' },
  { key: '{{empresa}}', label: 'Empresa', desc: 'Nome da empresa do contato' },
  { key: '{{saudacao}}', label: 'Saudação', desc: 'Automático: Bom dia / Boa tarde / Boa noite' },
  { key: '{{vendedor}}', label: 'Vendedor', desc: 'Nome do vendedor do contato' },
  { key: '{{data_atual}}', label: 'Data atual', desc: 'Data do envio em dd/mm/aaaa' },
  { key: '{{link}}', label: 'Link', desc: 'Link rastreável da campanha' },
];

/** X128 — as demais variáveis do passo 2 ficam em "Mais variáveis" (mock 08). */
export const MORE_VARIABLES = [
  { key: '{{nome_completo}}', label: 'Nome Completo', desc: 'Insere o nome completo do contato' },
  { key: '{{apelido}}', label: 'Apelido', desc: 'Usa apelido se disponível, senão primeiro nome' },
  { key: '{{telefone}}', label: 'Telefone', desc: 'Telefone do contato como está no cadastro' },
  { key: '{{data}}', label: 'Data', desc: 'Data do envio em dd/mm/aaaa (igual a Data atual)' },
];

/**
 * X128 — limite do corpo da mensagem. É o mesmo teto que a RPC de rascunho/
 * lançamento aplica (`length(v_message_template) > 4096` recusa): passar daqui
 * só produziria um erro no fim do wizard.
 */
export const MESSAGE_LIMIT = 4096;

export const MESSAGE_TEMPLATES = [
  { name: 'Saudação simples', template: '{{saudacao}}, {{nome}}! Tudo bem? 😊' },
  { name: 'Promoção', template: '{{saudacao}}, {{nome}}! 🎉 Temos uma oferta especial para você! Entre em contato para saber mais.' },
  { name: 'Follow-up', template: 'Oi, {{apelido}}! Passando para saber se conseguiu ver nossa última mensagem. Fico à disposição! 🙏' },
  { name: 'Boas-vindas', template: '{{saudacao}}, {{nome}}! Seja muito bem-vindo(a) à {{empresa}}! Estamos felizes em ter você conosco. 🤝' },
  { name: 'Lembrete', template: 'Oi, {{apelido}}! Só passando para lembrar sobre nosso compromisso. Qualquer dúvida, estou por aqui! 📌' },
  { name: 'Agradecimento', template: '{{saudacao}}, {{nome}}! Muito obrigado pela confiança! Foi um prazer atender você. ⭐' },
];

export const MEDIA_TYPES = [
  { value: 'image', label: 'Imagem', icon: 'Image' as const },
  { value: 'video', label: 'Vídeo', icon: 'Video' as const },
  { value: 'document', label: 'Documento', icon: 'FileText' as const },
  { value: 'audio', label: 'Áudio', icon: 'Music' as const },
];

export type WizardStep = 1 | 2 | 3 | 4;
export type AudienceSource = 'contacts' | 'segment' | 'crm360';

export const DEFAULT_SCHEDULE_TIMEZONE = 'America/Sao_Paulo';

/**
 * X124 — limites do nome da campanha (coluna `talkx_campaigns.name`). Vivem
 * aqui para o passo 1 (mensagem/aria-invalid) e o bloqueio de avanço usarem a
 * MESMA régua, em vez de repetir o número em cada ponto.
 */
export const CAMPAIGN_NAME_MIN_LENGTH = 3;
export const CAMPAIGN_NAME_MAX_LENGTH = 200;
const DRAFT_CREATION_KEY_STORAGE = 'talkx:draft-creation-key:v1';

/**
 * A Talk X campaign can only be configured against a connection that the
 * delivery worker can actually address. The database repeats this check in
 * `save_talkx_campaign_draft`; keeping it here avoids presenting a choice
 * which is guaranteed to fail when the user saves.
 */
export function isLiveTalkXConnection(connection: {
  status: string | null;
  instance_id: string | null;
}): boolean {
  return connection.status === 'connected' && Boolean(connection.instance_id?.trim());
}

/**
 * X123 — a RPC do rascunho recusa com códigos técnicos. O rodapé do wizard
 * mostrava o código cru dentro do aviso de salvamento; aqui cada código vira uma
 * frase que diz o que fazer. Mensagem desconhecida devolve `null`: o chamador
 * mantém a mensagem original — nunca inventamos a causa de uma falha.
 */
const DRAFT_SAVE_ERROR_MESSAGES: { code: string; message: string }[] = [
  {
    code: 'talkx_campaign_stale_revision',
    message: 'Outra sessão alterou esta campanha — recarregue a página e tente novamente.',
  },
  {
    code: 'selected_whatsapp_connection_unavailable',
    message: 'A conexão de WhatsApp escolhida não está disponível — escolha outra no passo 1 e tente novamente.',
  },
  {
    code: 'invalid_talkx_campaign_draft',
    message: 'O rascunho não passou na validação do servidor — revise público, mensagem e entrega e tente novamente.',
  },
];

export function explainDraftSaveError(message: string | null | undefined): string | null {
  if (!message) return null;
  return DRAFT_SAVE_ERROR_MESSAGES.find((entry) => message.includes(entry.code))?.message ?? null;
}

type LocalDateTimeParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
};

const LOCAL_DATE_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

function parseLocalDateTime(value: string): LocalDateTimeParts {
  const match = LOCAL_DATE_TIME_PATTERN.exec(value);
  if (!match) throw new Error('Informe uma data e hora locais válidas.');

  const [, yearText, monthText, dayText, hourText, minuteText] = match;
  const parts = {
    year: Number(yearText), month: Number(monthText), day: Number(dayText),
    hour: Number(hourText), minute: Number(minuteText),
  };
  const probe = new Date(Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute));
  if (
    probe.getUTCFullYear() !== parts.year || probe.getUTCMonth() !== parts.month - 1
    || probe.getUTCDate() !== parts.day || probe.getUTCHours() !== parts.hour
    || probe.getUTCMinutes() !== parts.minute
  ) {
    throw new Error('Informe uma data e hora locais válidas.');
  }
  return parts;
}

function zonedParts(instantMs: number, timezone: string): LocalDateTimeParts & { second: number } {
  try {
    const values = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      calendar: 'iso8601',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(instantMs)).map((part) => [part.type, part.value]));
    return {
      year: Number(values.year), month: Number(values.month), day: Number(values.day),
      hour: Number(values.hour), minute: Number(values.minute), second: Number(values.second),
    };
  } catch {
    throw new Error('O fuso horário selecionado é inválido.');
  }
}

function isWizardStep(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 4;
}

/** Passo inicial: a URL manda; sem passo válido nela, vale o salvo no rascunho (V23). */
function initialWizardStep(savedStep?: number | null): WizardStep {
  const raw = new URLSearchParams(window.location.search).get('step');
  const step = Number(raw);
  if (isWizardStep(step)) return step as WizardStep;
  const saved = Number(savedStep);
  return isWizardStep(saved) ? saved as WizardStep : 1;
}

function newDraftCreationKey(): string {
  if (typeof globalThis.crypto?.randomUUID !== 'function') {
    throw new Error('O navegador não oferece uma fonte segura para identificar o rascunho.');
  }
  return globalThis.crypto.randomUUID();
}

/**
 * A create response can be lost after PostgreSQL committed it. Keep the key in
 * the browser tab so refresh/retry can ask the server for that exact draft,
 * rather than creating a second one. It is not an authorization credential.
 */
function restoreOrCreateDraftCreationKey(): string {
  try {
    const stored = window.sessionStorage.getItem(DRAFT_CREATION_KEY_STORAGE);
    if (stored && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(stored)) return stored;
    const key = newDraftCreationKey();
    window.sessionStorage.setItem(DRAFT_CREATION_KEY_STORAGE, key);
    return key;
  } catch {
    // Storage may be unavailable in hardened browser contexts. The server still
    // protects a retry within this mounted editor via the in-memory key.
    return newDraftCreationKey();
  }
}

export function utcToLocalInTimezone(utc: string, tz: string): string {
  if (!utc) return '';
  const instantMs = new Date(utc).getTime();
  if (!Number.isFinite(instantMs)) throw new Error('O instante UTC informado é inválido.');
  const parts = zonedParts(instantMs, tz);
  return `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}T${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}


/**
 * E69 fix: converte datetime-local string (sem TZ) para ISO UTC usando o fuso selecionado.
 * Ex: localToUTCInTimezone('2026-09-15T10:00', 'America/New_York') -> '2026-09-15T14:00:00.000Z'
 */
export function localToUTCInTimezone(localStr: string, tz: string): string {
  if (!localStr) return '';
  const parts = parseLocalDateTime(localStr);
  const localAsUtcMs = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0);

  // A offset único calculado no horário "equivalente em UTC" falha depois de
  // uma transição de DST. Coletamos os offsets vigentes numa janela de 72 h e
  // aceitamos somente o instante que reconstrói exatamente a parede local.
  const offsets = new Set<number>();
  for (let deltaMinutes = -2160; deltaMinutes <= 2160; deltaMinutes += 30) {
    const sampleMs = localAsUtcMs + deltaMinutes * 60_000;
    const local = zonedParts(sampleMs, tz);
    offsets.add(Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second) - sampleMs);
  }
  const candidates = [...offsets]
    .map((offsetMs) => localAsUtcMs - offsetMs)
    .filter((candidateMs) => utcToLocalInTimezone(new Date(candidateMs).toISOString(), tz) === localStr)
    .sort((left, right) => left - right);

  if (candidates.length === 0) {
    throw new Error('O horário selecionado não existe no fuso informado devido ao horário de verão. Escolha outro horário.');
  }
  if (candidates.length > 1) {
    throw new Error('O horário selecionado é ambíguo devido ao horário de verão. Escolha outro horário.');
  }
  return new Date(candidates[0]).toISOString();
}

/** "5 minutos" / "2 horas" / "3 dias", no singular quando é 1. */
function pluralize(value: number, singular: string, plural: string): string {
  return `${value} ${value === 1 ? singular : plural}`;
}

/**
 * X134 — a revisão mostra o agendamento no fuso da campanha com o relativo do
 * mock 09 ("Hoje, 16:12 · Em 5 minutos"). O "hoje/ontem" é o dia da CAMPANHA,
 * não o do navegador, e um horário já vencido é anunciado como "Há N …" — nunca
 * "Em N …", que prometeria um envio que não vai acontecer.
 *
 * `nowMs` é injetável para o teste; no uso real vem do relógio do navegador.
 */
export function formatScheduleRelative(
  localDateTime: string,
  timezone: string,
  nowMs: number = Date.now(),
): { when: string; relative: string } | null {
  if (!localDateTime) return null;
  let instantMs: number;
  try {
    instantMs = new Date(localToUTCInTimezone(localDateTime, timezone)).getTime();
  } catch {
    // Horário inexistente ou ambíguo naquele fuso (virada de horário de verão).
    return null;
  }
  if (!Number.isFinite(instantMs)) return null;

  const [datePart = '', timePart = ''] = localDateTime.split('T');
  const todayLocal = utcToLocalInTimezone(new Date(nowMs).toISOString(), timezone).split('T')[0] ?? '';
  const yesterdayLocal = utcToLocalInTimezone(new Date(nowMs - 86_400_000).toISOString(), timezone).split('T')[0] ?? '';
  const [year = '', month = '', day = ''] = datePart.split('-');
  const when = datePart === todayLocal
    ? `Hoje, ${timePart}`
    : datePart === yesterdayLocal
      ? `Ontem, ${timePart}`
      : `${day}/${month}/${year} ${timePart}`;

  const deltaMinutes = Math.round((instantMs - nowMs) / 60_000);
  const abs = Math.abs(deltaMinutes);
  const prefix = deltaMinutes >= 0 ? 'Em' : 'Há';
  const relative = abs < 1
    ? 'Agora'
    : abs < 60
      ? `${prefix} ${pluralize(abs, 'minuto', 'minutos')}`
      : abs < 1440
        ? `${prefix} ${pluralize(Math.round(abs / 60), 'hora', 'horas')}`
        : `${prefix} ${pluralize(Math.round(abs / 1440), 'dia', 'dias')}`;

  return { when, relative };
}

/* ------------------------------------------------------------------ */
/* V24 — filtros de audiência como regras (motor dos segmentos)        */
/* ------------------------------------------------------------------ */

/** Debounce das regras antes de consultar o motor (não consultar a cada tecla). */
const AUDIENCE_FILTER_DEBOUNCE_MS = 350;
/**
 * Teto da amostra do passo 1 — mesmo teto que o motor usa em `resolveAudience`.
 * Não é o snapshot de destinatários: quem gera os recipients é `persistSave`.
 */
export const AUDIENCE_PREVIEW_LIMIT = 5000;
/** Chave do snapshot antigo (V23) que guardava a busca textual livre. */
const AUDIENCE_SEARCH_KEY = 'search';

/**
 * Converte o snapshot solto do V23 (`company`/`city`/`state`/`status`) nas
 * regras do motor. `group`/`inactive`/`birthday` eram filtros MORTOS — as
 * colunas nunca entravam no SELECT e eles nunca filtraram nada — então são
 * descartados em vez de convertidos. O `tag` do V23 também sai: a função de
 * tags de contato não existe mais no Talk X (12/10/2026).
 */
function legacySnapshotToRules(snapshot: Record<string, unknown>): SegmentRules {
  const rules: SegmentRule[] = [];
  const add = (field: RuleField, op: RuleOp, value: unknown) => {
    if (typeof value !== 'string') return;
    const trimmed = value.trim();
    if (!trimmed || trimmed === 'all') return;
    rules.push({ id: crypto.randomUUID(), field, op, value: trimmed });
  };
  add('company', 'eq', snapshot.company);
  add('city', 'eq', snapshot.city);
  add('state', 'eq', snapshot.state);
  add('conversation_status', 'eq', snapshot.status);
  return { groups: [{ id: crypto.randomUUID(), match: 'and', rules }] };
}

/** Campo de tag de contato (tipo `string`: não depende mais do catálogo de campos). */
const TAG_FIELD: string = 'tags';

/**
 * Regra de tag não entra em nenhum rascunho: com o campo fora do catálogo ela
 * não teria controle na tela (ficaria invisível) e ainda filtraria a audiência
 * em silêncio. Sai na hidratação, do V23 e do V24.
 */
function withoutTagRules(rules: SegmentRules): SegmentRules {
  return {
    groups: rules.groups.map((group) => ({
      ...group,
      rules: group.rules.filter((rule) => rule.field !== TAG_FIELD),
    })),
  };
}

/** Já está no formato de regras do motor quando traz `groups` com `rules`. */
export function isSegmentRules(value: unknown): value is SegmentRules {
  if (!value || typeof value !== 'object') return false;
  const groups = (value as { groups?: unknown }).groups;
  return Array.isArray(groups)
    && groups.every((group) => !!group && Array.isArray((group as { rules?: unknown }).rules));
}

/** Hidratação: usa as regras do V24 quando existem; senão converte o snapshot do V23. */
export function hydrateAudienceRules(filters: Record<string, unknown> | null | undefined): SegmentRules {
  // Normaliza (`{ groups }` e só): o payload do V24 carrega também a busca
  // textual como chave irmã, que não pode viajar dentro das regras.
  if (isSegmentRules(filters)) return withoutTagRules({ groups: filters.groups });
  return filters ? legacySnapshotToRules(filters) : emptyRules();
}

/**
 * A busca textual continua em estado separado: nome/apelido/telefone não são
 * campos do catálogo de regras, então a busca só refina a lista já filtrada
 * pelo motor, sem ir ao servidor.
 */
export function hydrateContactSearch(filters: Record<string, unknown> | null | undefined): string {
  const search = filters?.[AUDIENCE_SEARCH_KEY];
  return typeof search === 'string' ? search : '';
}

/**
 * Uma regra ainda em branco não pode ir para o motor: `rulesToPostgrest` lança
 * em regra inválida (de propósito — nunca ampliar a audiência em silêncio).
 */
function isRuleComplete(rule: SegmentRule): boolean {
  if (!RULE_FIELDS.some((field) => field.value === rule.field)) return false;
  if (rule.op === 'is_set' || rule.op === 'is_empty') return true;
  return rule.value.trim().length > 0;
}

/** Remove as regras incompletas antes de consultar e antes de persistir. */
export function completedRules(rules: SegmentRules): SegmentRules {
  return {
    groups: rules.groups.map((group) => ({ ...group, rules: group.rules.filter(isRuleComplete) })),
  };
}

/** Valor atual de uma regra simples de um campo (atalho Empresa do seletor). */
function findRuleValue(rules: SegmentRules, field: RuleField, op: RuleOp): string | null {
  for (const group of rules.groups) {
    const found = group.rules.find((rule) => rule.field === field && rule.op === op && rule.value.trim());
    if (found) return found.value;
  }
  return null;
}

/**
 * Garante pelo menos um grupo. O id do grupo novo chega pronto de fora para que
 * a geração de id (`crypto.randomUUID`) nunca aconteça dentro do updater.
 */
function ensureGroups(rules: SegmentRules, freshGroupId: string): SegmentRuleGroup[] {
  return rules.groups.length > 0 ? rules.groups : [{ id: freshGroupId, match: 'and', rules: [] }];
}

/** Acrescenta (ou substitui) a regra de um campo no primeiro grupo. */
function upsertFieldRule(rules: SegmentRules, rule: SegmentRule, freshGroupId: string): SegmentRules {
  const [first, ...rest] = ensureGroups(rules, freshGroupId);
  const alreadyPresent = first.rules.some((item) => item.field === rule.field && item.op === rule.op && item.value === rule.value);
  const kept = first.rules.filter((item) => item.field !== rule.field);
  return { groups: [{ ...first, rules: alreadyPresent ? kept : [...kept, rule] }, ...rest] };
}

/** Acrescenta a regra informada ao primeiro grupo (sem deduplicar). */
function appendFieldRule(rules: SegmentRules, rule: SegmentRule, freshGroupId: string): SegmentRules {
  const [first, ...rest] = ensureGroups(rules, freshGroupId);
  return { groups: [{ ...first, rules: [...first.rules, rule] }, ...rest] };
}

/** Remove todas as regras de um campo. */
function removeFieldRules(rules: SegmentRules, field: RuleField): SegmentRules {
  return {
    groups: rules.groups.map((group) => ({ ...group, rules: group.rules.filter((rule) => rule.field !== field) })),
  };
}

/** Debounce de um valor qualquer (as regras mudam a cada tecla digitada). */
function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export function useCampaignEditor(campaign: TalkXCampaign | null, onClose: () => void, initial?: { segmentIds?: string[]; templateId?: string; step?: WizardStep }) {
  const { saveDraftCampaign, updateCampaign, updateCampaignLimits, snapshotDraftAudience, startCampaign, sendTest } = useTalkX();
  const {
    segments,
    isLoading: segmentsLoading,
    isError: segmentsIsError,
    error: segmentsError,
    refetch: refetchSegments,
  } = useTalkXSegments();
  const { templates } = useTalkXTemplates();
  const { profile } = useAuth();

  const [step, setStep] = useState<WizardStep>(() => initial?.step ?? initialWizardStep(campaign?.draft_step));
  const [name, setName] = useState(campaign?.name || '');
  const [description, setDescription] = useState(campaign?.description || '');
  const [objective, setObjective] = useState(campaign?.objective || 'engajamento');
  // X017: a supressão passa a ser calculada pelo servidor no snapshot; o último
  // resultado confirma quantos contatos foram excluídos do público.
  const [snapshotSuppressedCount, setSnapshotSuppressedCount] = useState(0);
  const [lastAutosave, setLastAutosave] = useState<Date | null>(null); // E68
  const [autosaveStatus, setAutosaveStatus] = useState<'idle' | 'saving' | 'error' | 'offline'>('idle');
  const [autosaveError, setAutosaveError] = useState<string | null>(null);
  const [persistedAutosaveSnapshot, setPersistedAutosaveSnapshot] = useState<string | null>(null);
  const initialScheduleTimezone = campaign?.schedule_timezone || DEFAULT_SCHEDULE_TIMEZONE;
  const [scheduleTimezone, setScheduleTimezone] = useState(initialScheduleTimezone); // E69
  const [scheduleConfigError, setScheduleConfigError] = useState<string | null>(null);
  const [scheduleNowMs, setScheduleNowMs] = useState(() => Date.now());
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null); // E68
  const handleSaveRef = useRef<((mode?: 'draft' | 'schedule' | 'launch', source?: 'manual' | 'autosave') => Promise<string | null>) | null>(null); // E68
  const autosaveInitialRef = useRef<string | null>(null); // E68: snapshot de abertura
  // E73: snapshot corrente (lido por callbacks estáveis, fora do render) e
  // indicador de alteração ainda não confirmada no servidor.
  const autosaveFieldsRef = useRef('');
  const pendingChangesRef = useRef(false);
  const autosaveNameRef = useRef(name);
  const [audienceSource, setAudienceSource] = useState<AudienceSource>(campaign?.audience_source || (initial?.segmentIds && initial.segmentIds.length > 0 ? 'segment' : 'contacts'));
  const [segmentIds, setSegmentIds] = useState<string[]>(campaign?.segment_ids ?? (campaign?.segment_id ? [campaign.segment_id] : (initial?.segmentIds ?? [])));
  const [segmentSearch, setSegmentSearch] = useState('');

  const toggleSegmentId = useCallback((id: string) => {
    setSegmentIds((prev) => prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]);
  }, []);
  const [templateId, setTemplateId] = useState(campaign?.template_id || initial?.templateId || '');
  // V26 — versão do template que originou a mensagem (talkx_template_versions.id).
  // Resolvida a partir de `talkx_templates.current_version_id`, o ponteiro para a
  // versão do conteúdo VIVO (mantido pela RPC update_talkx_template_with_snapshot).
  // NÃO usar `max(version_number)` do histórico: até a V26 essa linha mais recente
  // era o estado ANTERIOR à edição, então apontaria para o template errado numa
  // coluna de auditoria (decisão 20261001-223527-33aa). O campo pode continuar
  // nulo quando o template não tem versão corrente (ex.: criado antes do backfill
  // e nunca editado) — nesse caso não há ponteiro correto a gravar.
  const [templateVersionId, setTemplateVersionId] = useState<string | null>(campaign?.template_version_id ?? null);
  const [messageTemplate, setMessageTemplate] = useState(campaign?.message_template || '');
  const [typingDelay, setTypingDelay] = useState([
    (campaign?.typing_delay_min || 1500) / 1000,
    (campaign?.typing_delay_max || 4000) / 1000,
  ]);
  const [sendInterval, setSendInterval] = useState([
    (campaign?.send_interval_min || 8000) / 1000,
    (campaign?.send_interval_max || 20000) / 1000,
  ]);
  const [speedProfile, setSpeedProfileState] = useState<'slow' | 'moderate' | 'fast'>(campaign?.speed_profile || 'moderate');
  const [connectionId, setConnectionId] = useState(campaign?.whatsapp_connection_id || '');
  // V25 — responsável da campanha (profiles.id). Hidrata do rascunho; sem
  // responsável gravado, cai no perfil do usuário logado (efeito abaixo).
  const [owner, setOwner] = useState<string | null>(campaign?.owner ?? null);
  const [selectedContacts, setSelectedContacts] = useState<string[]>([]);
  const [hydratedRecipientCampaignId, setHydratedRecipientCampaignId] = useState<string | null>(null);
  // Estado React sozinho não é suficiente para saves enfileirados: o callback
  // seguinte pode ter capturado o render anterior, ainda sem o ID recém-criado.
  const draftCampaignIdRef = useRef<string | null>(campaign?.id || null);
  const [draftCampaignId, setDraftCampaignId] = useState<string | null>(campaign?.id || null);
  const draftRevisionRef = useRef<number>(campaign?.revision ?? 1);
  const [draftRevision, setDraftRevision] = useState<number>(campaign?.revision ?? 1);
  const [draftCreationKey] = useState<string | null>(() => campaign?.id ? null : restoreOrCreateDraftCreationKey());
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const [showPreview, setShowPreview] = useState(true);
  // V24: o recorte do passo 1 é um conjunto de REGRAS do mesmo motor dos
  // segmentos (antes era um snapshot solto, em parte com filtros mortos).
  // A hidratação aceita o formato novo e converte o rascunho antigo do V23.
  const savedFilters = (campaign?.audience_filters ?? null) as Record<string, unknown> | null;
  const [audienceRules, setAudienceRules] = useState<SegmentRules>(() => hydrateAudienceRules(savedFilters));
  // A busca textual não tem campo no catálogo (nome/apelido/telefone não são
  // regra), por isso continua como estado próprio — só refina a lista.
  const [contactSearch, setContactSearch] = useState(() => hydrateContactSearch(savedFilters));
  const [saving, setSaving] = useState(false);
  const [mediaUrl, setMediaUrl] = useState(campaign?.media_url || '');
  const [mediaType, setMediaType] = useState(campaign?.media_type || '');
  // X119: botoes ou enquete da mensagem. `{}` e "sem interativo" (mesma forma
  // que o banco aceita); o payload manda `null` quando o operador escolhe nenhum.
  const [interactive, setInteractive] = useState<TalkxInteractive | null>(
    hydrateTalkxInteractive(campaign?.interactive),
  );
  const [hasMedia, setHasMedia] = useState(!!campaign?.media_url);
  const [isScheduled, setIsScheduled] = useState(!!campaign?.scheduled_at);
  const [scheduledAt, setScheduledAtState] = useState(
    campaign?.scheduled_at ? utcToLocalInTimezone(campaign.scheduled_at, initialScheduleTimezone) : ''
  );
  const [sendWindowEnabled, setSendWindowEnabled] = useState(!!campaign?.send_window_start);
  const [sendWindowStart, setSendWindowStart] = useState(campaign?.send_window_start?.slice(0, 5) || '08:00');
  const [sendWindowEnd, setSendWindowEnd] = useState(campaign?.send_window_end?.slice(0, 5) || '18:00');
  const [businessHoursOnly, setBusinessHoursOnly] = useState(!!campaign?.business_hours_only);
  const [respectSuppression, setRespectSuppression] = useState(campaign?.respect_suppression ?? true);
  // X133 — dias da semana (0=dom … 6=sáb; os 7 marcados = sem restrição) e
  // "não perturbe" por campanha. `save_talkx_campaign_draft` não conhece
  // `send_weekdays`/`respect_dnd` (lista explícita de campos); eles seguem pela
  // RPC de limites, só quando mudam (mesmo motivo do A/B logo abaixo).
  const [sendWeekdays, setSendWeekdays] = useState<number[]>(
    () => normalizeSendWeekdays(campaign?.send_weekdays) ?? [...ALL_WEEKDAYS],
  );
  const [respectDnd, setRespectDnd] = useState(campaign?.respect_dnd !== false);
  const regrasPersistidasRef = useRef({
    weekdays: normalizeSendWeekdays(campaign?.send_weekdays),
    dnd: campaign?.respect_dnd !== false,
  });
  // X065 — teste A/B. As colunas existem desde 20261118190000 e o painel de
  // resultado ja le `ab_*`, mas nenhum fluxo da UI ligava a flag: a campanha
  // nascia com `ab_enabled` falso e o teste era inalcancavel pelo app.
  const [abEnabled, setAbEnabled] = useState(campaign?.ab_enabled ?? false);
  const [abMetric, setAbMetric] = useState<TalkXAbMetric>((campaign?.ab_metric as TalkXAbMetric) ?? 'reply_rate');
  const [abMinSample, setAbMinSample] = useState<number>(campaign?.ab_min_sample ?? 50);
  // O que o banco ja tem. Serve para NAO chamar a RPC quando nada mudou: ela
  // incrementa `revision`, e revisao nova a cada save quebraria o contrato
  // otimista que o snapshot e o autosave usam.
  const abPersistidoRef = useRef({
    enabled: campaign?.ab_enabled ?? false,
    metric: (campaign?.ab_metric as TalkXAbMetric) ?? 'reply_rate',
    minSample: campaign?.ab_min_sample ?? 50,
  });
  const [confirmConsent, setConfirmConsent] = useState(!!campaign?.confirm_consent);
  const [confirmContent, setConfirmContent] = useState(false);
  const [confirmSuppression, setConfirmSuppression] = useState(false);

  useEffect(() => {
    if (!isScheduled) return undefined;
    const timer = window.setInterval(() => setScheduleNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [isScheduled]);

  // Template inicial (vindo da galeria) preenche a mensagem e a versão uma vez.
  useEffect(() => {
    if (!campaign && templateId && !messageTemplate) {
      const t = templates.find((x) => x.id === templateId);
      /* eslint-disable react-hooks/set-state-in-effect -- hidratação única do template inicial */
      if (t) {
        setMessageTemplate(t.content);
        // V26 — mesma regra do applyTemplate: a versão vem do ponteiro da coluna
        // (conteúdo vivo), não do histórico; ausente/no nulo => permanece nulo.
        setTemplateVersionId(t.current_version_id ?? null);
        if (t.media_url) { setHasMedia(true); setMediaUrl(t.media_url); setMediaType(t.media_type || 'image'); }
      }
      /* eslint-enable react-hooks/set-state-in-effect */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateId, templates.length]);

  const connectionQuery = useQuery({
    queryKey: ['wa-connections-talkx'],
    queryFn: async () => {
      const { data, error } = await supabase.from('whatsapp_connections')
        .select('id, name, phone_number, status, instance_id')
        .eq('status', 'connected')
        .not('instance_id', 'is', null)
        .neq('instance_id', '');
      // Engolir o erro transformava falha de rede/RLS em "nenhuma conexão": a
      // tela mostrava "WhatsApp desconectado" e o passo 1 liberava mesmo assim.
      if (error) throw new Error(error.message);
      return data || [];
    },
  });
  const { data: connectionCandidates } = connectionQuery;

  // The query excludes the common bad states. This in-memory guard covers
  // whitespace-only instance IDs and protects callers/tests that hydrate a
  // stale query result while the connection changes in real time.
  const connections = useMemo(
    () => (connectionCandidates ?? []).filter(isLiveTalkXConnection),
    [connectionCandidates],
  );
  const connectionQueryError = connectionQuery.isError ? connectionQuery.error as Error : null;
  const connectionQueryLoading = connectionQuery.isLoading;
  // Uma conexão só vale depois de CONFIRMADA ativa pelo servidor; id salvo em
  // rascunho não substitui a confirmação.
  const connectionIsReady = connectionQuery.isSuccess
    && !connectionQuery.isError
    && connections.some((connection) => connection.id === connectionId);
  const refetchConnections = useCallback(() => connectionQuery.refetch(), [connectionQuery]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!connectionId && connections && connections.length > 0) setConnectionId(connections[0].id);
  }, [connections, connectionId]);

  // V25 — responsáveis elegíveis: perfis ativos. Exibimos `name` (fallback
  // e-mail) e gravamos `id` (uuid de profiles.id), como em TalkXSuppression.
  // X124 — quem responde pela campanha é admin ou supervisor: o papel entra no
  // filtro do banco (não só uma peneira na tela), então um agente nunca aparece
  // como responsável.
  const { data: ownerProfiles } = useQuery({
    queryKey: ['talkx-owner-profiles'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles')
        .select('id, name, email')
        .eq('is_active', true)
        .in('role', ['admin', 'supervisor'])
        .order('name');
      if (error) throw error;
      return (data ?? []) as { id: string; name: string | null; email: string | null }[];
    },
  });

  // Sem responsável gravado no rascunho, assume o perfil do usuário logado.
  // Nunca sobrescreve uma escolha explícita (owner já definido).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!owner && profile?.id) setOwner(profile.id);
  }, [owner, profile?.id]);



  // V24 — o passo 1 consulta o MESMO motor dos segmentos: a lista e a contagem
  // passam a respeitar cidade/UF/grupo/última interação (antes o SELECT não
  // trazia essas colunas e os filtros correspondentes nunca filtravam nada).
  // Debounce nas regras para não consultar a cada tecla.
  const debouncedAudienceRules = useDebouncedValue(audienceRules, AUDIENCE_FILTER_DEBOUNCE_MS);
  const effectiveAudienceRules = useMemo(() => completedRules(debouncedAudienceRules), [debouncedAudienceRules]);
  const audienceRulesKey = JSON.stringify(effectiveAudienceRules);

  // `resolveAudience`/`countAudience` ainda não aceitam AbortSignal; o
  // cancelamento é aplicado aqui, no ponto de uso (sem tocar no arquivo do
  // motor): o resultado de uma consulta já substituída não hidrata a lista.
  const contactsQuery = useQuery({
    queryKey: ['talkx-audience-contacts', audienceRulesKey],
    queryFn: async ({ signal }) => {
      const rows = await resolveAudience(effectiveAudienceRules, AUDIENCE_PREVIEW_LIMIT);
      if (signal.aborted) throw new DOMException('Consulta de audiência cancelada', 'AbortError');
      return rows;
    },
    enabled: audienceSource === 'contacts',
  });
  const { data: contacts } = contactsQuery;

  const audienceCountQuery = useQuery({
    queryKey: ['talkx-audience-count', audienceRulesKey],
    queryFn: async ({ signal }) => {
      const total = await countAudience(effectiveAudienceRules);
      if (signal.aborted) throw new DOMException('Consulta de audiência cancelada', 'AbortError');
      return total;
    },
    enabled: audienceSource === 'contacts',
  });
  const { data: audienceCount } = audienceCountQuery;

  // Um draft existente precisa reabrir a sua audiência real. Sem este
  // round-trip, um autosave posterior poderia substituir destinatários por uma
  // seleção vazia mesmo sem o usuário ter alterado o público.
  const { data: persistedRecipientIds } = useQuery({
    queryKey: ['talkx-draft-recipient-ids', campaign?.id],
    enabled: !!campaign?.id && (campaign.status === 'draft' || campaign.status === 'scheduled'),
    queryFn: async () => {
      // #103: `select()` sem `range` devolve só a primeira página (teto do
      // PostgREST). A audiência hidratada truncada era depois regravada pelo
      // autosave como se fosse a seleção inteira. Paginação estável por `id`
      // (chave única); se a leitura não cobrir tudo, o erro sobe em vez de
      // hidratar uma lista parcial — um save com público incompleto voltaria a
      // reduzir a audiência sem ação do usuário.
      const { rows, error, incomplete } = await fetchAllRows<{ contact_id: string }>(
        (from, to) => supabase.from('talkx_recipients')
          .select('contact_id')
          .eq('campaign_id', campaign!.id)
          .order('id')
          .range(from, to),
      );
      if (error) throw new Error(error.message);
      if (incomplete) throw new Error('Não foi possível carregar toda a audiência do rascunho.');
      return [...new Set(rows.map((recipient) => recipient.contact_id))];
    },
  });

  // X123 — restaurar o rascunho inteiro exige o CTA tambem: quando a campanha
  // chega DEPOIS da primeira renderizacao (load assincrono do rascunho), o
  // estado inicial ficava vazio e o autosave apagava os botoes gravados.
  const hydratedInteractiveCampaignIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!campaign?.id || hydratedInteractiveCampaignIdRef.current === campaign.id) return;
    hydratedInteractiveCampaignIdRef.current = campaign.id;
    const restored = hydrateTalkxInteractive(campaign.interactive);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hidrata o CTA uma vez por campanha carregada.
    if (restored) setInteractive(restored);
  }, [campaign?.id, campaign?.interactive]);

  useEffect(() => {
    if (!campaign?.id || !persistedRecipientIds || hydratedRecipientCampaignId === campaign.id) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrates a remote snapshot only when its query key changes.
    setSelectedContacts(persistedRecipientIds);
    setHydratedRecipientCampaignId(campaign.id);
  }, [campaign?.id, persistedRecipientIds, hydratedRecipientCampaignId]);

  // A ausência de `data` é diferente de uma audiência vazia: antes da
  // hidratação, um save poderia substituir um snapshot existente por `[]`.
  // A referência só é marcada depois que o efeito aplicou o resultado ao estado.
  const recipientSnapshotReady = !campaign?.id
    || (campaign.status !== 'draft' && campaign.status !== 'scheduled')
    || hydratedRecipientCampaignId === campaign.id;

  // X017: a lista de supressão (talkx_blacklist) deixou de ser lida no navegador.
  // O servidor aplica o critério de elegível/suprimido no snapshot; nada aqui
  // filtra ids antes de salvar (era a origem de divergência entre tela e disparo).

  const selectedSegments = useMemo(() => segments.filter((s) => segmentIds.includes(s.id)), [segments, segmentIds]);
  const selectedTemplate = useMemo(() => templates.find((t) => t.id === templateId) ?? null, [templates, templateId]);

  const { data: segmentEstimates } = useQuery({
    queryKey: ['talkx-wizard-segment-counts', segmentIds, JSON.stringify(selectedSegments.map((s) => s.rules))],
    queryFn: async () => {
      const counts: Record<string, number> = {};
      await Promise.all(
        selectedSegments.map(async (s) => {
          counts[s.id] = await countAudience(s.rules as SegmentRules);
        })
      );
      return counts;
    },
    enabled: audienceSource === 'segment' && selectedSegments.length > 0,
  });

  // União dos segmentos via RPC (p_segment_ids com a lista completa): o
  // servidor deduplica contatos presentes em mais de um segmento. O total
  // NUNCA é soma das contagens individuais (soma conta duplicado duas
  // vezes) nem fallback para estimated_count de um segmento só.
  const segmentUnionQuery = useQuery({
    queryKey: ['talkx-wizard-segment-union-total', segmentIds],
    queryFn: () => countAudience(null, segmentIds),
    enabled: audienceSource === 'segment' && segmentIds.length > 0,
  });
  const { data: segmentUnionTotal } = segmentUnionQuery;

  // X125 — público CRM 360: o servidor devolve o universo real dos contatos
  // vinculados (talkx_crm360_contact_count). Roda desde o início (não só depois
  // de escolher a origem): é essa contagem que decide se o cartão "CRM 360°"
  // pode ser clicado, não "segmentos salvos com origin=crm360" (métrica errada,
  // ficava sempre zerada mesmo com contato elegível vinculado — X125).
  const crm360CountQuery = useQuery({
    queryKey: ['talkx-crm360-contact-count'],
    queryFn: async () => {
      const rpc = (supabase as unknown as { rpc: (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }> }).rpc.bind(supabase);
      const { data, error } = await rpc('talkx_crm360_contact_count', {});
      if (error) throw new Error(error.message);
      // O jsonb pode voltar com shape inesperado (ex.: payload de outra RPC):
      // nunca deixe a contagem chegar à tela como NaN.
      const parsed = Number(data ?? 0);
      return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
    },
  });

  // Falha ou carregamento das consultas de audiência NÃO é público vazio: o
  // passo 1 só libera depois de o servidor confirmar a origem escolhida e a
  // contagem correspondente.
  const audienceQueryError = (audienceSource === 'contacts'
    ? contactsQuery.error ?? audienceCountQuery.error
    : audienceSource === 'segment'
      ? segmentsError ?? segmentUnionQuery.error
      : audienceSource === 'crm360'
        ? crm360CountQuery.error
        : null) as Error | null;
  const audienceQueryLoading = audienceSource === 'contacts'
    ? contactsQuery.isLoading || audienceCountQuery.isLoading
    : audienceSource === 'segment'
      ? segmentsLoading || (segmentIds.length > 0 && segmentUnionQuery.isLoading)
      : audienceSource === 'crm360'
        ? crm360CountQuery.isLoading
        : false;
  const audienceQueryReady = audienceSource === 'contacts'
    ? contactsQuery.isSuccess && audienceCountQuery.isSuccess && !audienceQueryError
    : audienceSource === 'segment'
      ? !segmentsLoading
        && !segmentsIsError
        && segmentIds.length > 0
        && selectedSegments.length === segmentIds.length
        && selectedSegments.every((segment) => segment.status === 'active')
        && segmentUnionQuery.isSuccess
        && !audienceQueryError
      : audienceSource === 'crm360'
        ? crm360CountQuery.isSuccess && !audienceQueryError
        : false;

  const refetchAudience = useCallback(async () => {
    if (audienceSource === 'contacts') {
      await Promise.all([contactsQuery.refetch(), audienceCountQuery.refetch()]);
    } else if (audienceSource === 'segment') {
      await Promise.all([refetchSegments(), ...(segmentIds.length > 0 ? [segmentUnionQuery.refetch()] : [])]);
    } else if (audienceSource === 'crm360') {
      await crm360CountQuery.refetch();
    }
  }, [audienceSource, contactsQuery, audienceCountQuery, refetchSegments, segmentIds.length, segmentUnionQuery, crm360CountQuery]);

  const companies = useMemo(() => {
    if (!contacts) return [] as string[];
    const companySet = new Set<string>();
    contacts.forEach((c) => {
      if (c.company) companySet.add(c.company);
    });
    return Array.from(companySet).sort((a, b) => a.localeCompare(b));
  }, [contacts]);

  // V24 — o filtro de Empresa do seletor vira atalho para uma regra do motor: o
  // valor é lido das próprias regras e a lista já chega filtrada.
  const companyFilter = findRuleValue(audienceRules, 'company', 'eq') ?? 'all';
  const setCompanyFilter = useCallback((value: string) => {
    const rule: SegmentRule = { id: crypto.randomUUID(), field: 'company', op: 'eq', value };
    const freshGroupId = crypto.randomUUID();
    setAudienceRules((prev) => (value === 'all' ? removeFieldRules(prev, 'company') : upsertFieldRule(prev, rule, freshGroupId)));
  }, []);

  // A busca textual refina a lista recebida do motor (nome/apelido/telefone não
  // são campos do catálogo de regras), sem ir ao servidor.
  const filteredContacts = useMemo(() => {
    if (!contacts) return [];
    const query = contactSearch.trim().toLowerCase();
    if (!query) return contacts;
    return contacts.filter((c) =>
      c.name?.toLowerCase().includes(query) || c.nickname?.toLowerCase().includes(query) ||
      c.phone?.includes(query) || c.company?.toLowerCase().includes(query)
    );
  }, [contacts, contactSearch]);

  const addAudienceRule = useCallback((field: RuleField = 'city') => {
    const kind = RULE_FIELDS.find((definition) => definition.value === field)?.kind ?? 'text';
    const op = RULE_OPS[kind]?.[0]?.value ?? 'eq';
    const rule: SegmentRule = { id: crypto.randomUUID(), field, op, value: '' };
    const freshGroupId = crypto.randomUUID();
    setAudienceRules((prev) => appendFieldRule(prev, rule, freshGroupId));
  }, []);

  const updateAudienceRule = useCallback((id: string, patch: Partial<Omit<SegmentRule, 'id'>>) => {
    setAudienceRules((prev) => ({
      groups: prev.groups.map((group) => ({
        ...group,
        rules: group.rules.map((rule) => (rule.id === id ? { ...rule, ...patch } : rule)),
      })),
    }));
  }, []);

  const removeAudienceRule = useCallback((id: string) => {
    setAudienceRules((prev) => ({
      groups: prev.groups.map((group) => ({ ...group, rules: group.rules.filter((rule) => rule.id !== id) })),
    }));
  }, []);

  const setGroupMatch = useCallback((groupId: string, match: 'and' | 'or') => {
    setAudienceRules((prev) => ({
      groups: prev.groups.map((group) => (group.id === groupId ? { ...group, match } : group)),
    }));
  }, []);

  /** Público total: união dos segmentos via RPC (deduplica contatos em mais de um segmento). */
  // X125 — CRM 360 não usa seleção manual: o público é o universo vinculado.
  const audienceTotal = audienceSource === 'segment'
    ? (segmentUnionTotal ?? 0)
    : audienceSource === 'crm360'
      ? (crm360CountQuery.data ?? 0)
      : selectedContacts.length;
  /** Bloqueados por supressão dentro do público (calculado no servidor — X017). */
  const suppressedCount = useMemo(() => {
    if (audienceSource !== 'contacts') return 0;
    return snapshotSuppressedCount;
  }, [audienceSource, snapshotSuppressedCount]);
  const eligibleCount = Math.max(0, audienceTotal - suppressedCount);

  const previewMessage = useMemo(() => {
    const sample = contacts?.[0] || { name: 'João Silva', nickname: 'Joãozinho', company: 'Acme' };
    const firstName = (sample.name || '').split(' ')[0];
    const hour = new Date().getHours();
    const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
    return messageTemplate
      .replace(/\{\{nome\}\}/gi, firstName)
      .replace(/\{\{nome_completo\}\}/gi, sample.name || '')
      .replace(/\{\{apelido\}\}/gi, sample.nickname || firstName)
      .replace(/\{\{empresa\}\}/gi, sample.company || '')
      .replace(/\{\{saudacao\}\}/gi, greeting);
  }, [messageTemplate, contacts]);

  const estimatedSeconds = useMemo(() => estimateSeconds(eligibleCount, typingDelay[0] * 1000, typingDelay[1] * 1000, sendInterval[0] * 1000, sendInterval[1] * 1000), [eligibleCount, typingDelay, sendInterval]);
  const estimatedTime = eligibleCount > 0 ? fmtDurationShort(estimatedSeconds) : null;
  const messagesPerMinute = useMemo(() => {
    const avg = (typingDelay[0] + typingDelay[1]) / 2 + (sendInterval[0] + sendInterval[1]) / 2;
    return avg > 0 ? Math.round((60 / avg) * 10) / 10 : 0;
  }, [typingDelay, sendInterval]);

  const setSpeedProfile = useCallback((p: 'slow' | 'moderate' | 'fast') => {
    setSpeedProfileState(p);
    const prof = SPEED_PROFILES.find((s) => s.value === p);
    if (prof) setSendInterval([prof.interval[0], prof.interval[1]]);
  }, []);

  // X128 — a inserção de variável passou a ser do editor único (handle
  // `insertAtCursor`, na posição do cursor). O helper que anexava no FIM do
  // texto saiu: com ele vivo, o chip voltaria a inserir fora do cursor.
  const applyTemplate = useCallback((id: string) => {
    const t = templates.find((x) => x.id === id);
    setTemplateId(id);
    if (t) {
      setMessageTemplate(t.content);
      if (t.media_url) {
        setHasMedia(true);
        setMediaUrl(t.media_url);
        setMediaType(t.media_type || 'image');
      } else {
        setHasMedia(false);
        setMediaUrl('');
        setMediaType('');
      }
      // V26 — grava o ponteiro da versão do conteúdo VIVO do template
      // (talkx_templates.current_version_id), e NÃO o max(version_number) do
      // histórico: até a V26 essa linha mais recente era o estado ANTERIOR à
      // edição (update_talkx_template_with_snapshot gravava a linha lida antes
      // do UPDATE), então apontaria para o template errado numa coluna de
      // auditoria (decisão 20261001-223527-33aa). Template sem versão corrente
      // resulta em nulo — não há ponteiro correto a gravar.
      setTemplateVersionId(t.current_version_id ?? null);
    }
  }, [templates]);

  const toggleContact = useCallback((id: string) => {
    setSelectedContacts((prev) => prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]);
  }, []);

  const setScheduledAt = useCallback((nextScheduledAt: string) => {
    setScheduledAtState(nextScheduledAt);
    setScheduleConfigError(null);
  }, []);

  const changeScheduleTimezone = useCallback((nextTimezone: string) => {
    if (!scheduledAt) {
      setScheduleTimezone(nextTimezone);
      setScheduleConfigError(null);
      return;
    }
    try {
      const instant = localToUTCInTimezone(scheduledAt, scheduleTimezone);
      setScheduledAtState(utcToLocalInTimezone(instant, nextTimezone));
      setScheduleTimezone(nextTimezone);
      setScheduleConfigError(null);
    } catch (error) {
      setScheduleConfigError(error instanceof Error ? error.message : 'Não foi possível converter o horário no fuso selecionado.');
    }
  }, [scheduleTimezone, scheduledAt]);

  const scheduleConfigIsValid = useMemo(() => {
    if (!isScheduled) return true;
    if (!scheduledAt) return false;
    if (sendWindowEnabled && sendWindowStart >= sendWindowEnd) return false;
    try {
      return new Date(localToUTCInTimezone(scheduledAt, scheduleTimezone)).getTime() > scheduleNowMs;
    } catch {
      return false;
    }
  }, [isScheduled, scheduledAt, scheduleTimezone, sendWindowEnabled, sendWindowStart, sendWindowEnd, scheduleNowMs]);

  const minimumScheduledAt = useMemo(
    () => utcToLocalInTimezone(new Date(scheduleNowMs).toISOString(), scheduleTimezone),
    [scheduleNowMs, scheduleTimezone],
  );

  const selectAll = useCallback(() => {
    const ids = filteredContacts.map((c) => c.id);
    const allSelected = ids.every((id) => selectedContacts.includes(id));
    setSelectedContacts((prev) => allSelected ? prev.filter((id) => !ids.includes(id)) : [...new Set([...prev, ...ids])]);
  }, [filteredContacts, selectedContacts]);

  const canProceed = useMemo(() => ({
    1: name.trim().length >= CAMPAIGN_NAME_MIN_LENGTH
      && name.trim().length <= CAMPAIGN_NAME_MAX_LENGTH
      && connectionIsReady
      && audienceQueryReady
      && (audienceSource === 'segment'
        ? segmentIds.length > 0 && selectedSegments.length === segmentIds.length && (segmentUnionTotal ?? 0) > 0
        : audienceSource === 'contacts' ? selectedContacts.length > 0
        : audienceSource === 'crm360' ? (crm360CountQuery.data ?? 0) > 0 : false),
    // V26 — só-mídia passa: aceita texto OU uma mídia real (URL preenchida; a RPC
    // exige media_url e media_type juntos, então um tipo sem URL não pode avançar).
    // X128 — o teto do provedor bloqueia o passo: acima de MESSAGE_LIMIT a própria
    // RPC recusa o rascunho/lançamento, então o "Continuar" tem de travar aqui.
    // X119 — o CTA inválido (4 botões, link sem https, enquete com 1 opção)
    // também trava: o CHECK do banco recusaria o rascunho inteiro.
    2: messageTemplate.length <= MESSAGE_LIMIT
      && (messageTemplate.trim().length > 0 || (hasMedia && mediaUrl.trim().length > 0))
      && validateTalkxInteractive(interactive).ok,
    // X133: nenhum dia marcado viraria "todos os dias" no servidor.
    3: scheduleConfigIsValid && sendWeekdays.length > 0,
    4: confirmConsent && confirmContent && confirmSuppression,
  }), [name, connectionIsReady, audienceQueryReady, audienceSource, segmentIds, selectedSegments.length, selectedContacts.length, segmentUnionTotal, crm360CountQuery.data, messageTemplate, hasMedia, mediaUrl, interactive, scheduleConfigIsValid, sendWeekdays.length, confirmConsent, confirmContent, confirmSuppression]);

  const buildPayload = useCallback((): Partial<TalkXCampaign> => ({
    name, description: description || null, objective, message_template: messageTemplate,
    audience_source: audienceSource,
    // V24: as regras vão no MESMO JSON do motor de segmentos. `search` é o
    // único resto do snapshot antigo (busca livre não existe no catálogo).
    // X017: a seleção manual também é persistida — o servidor intersecta
    // regras × seleção ao gerar o snapshot (não há mais envio de ids no save).
    audience_filters: audienceSource === 'contacts'
      ? { ...completedRules(audienceRules), search: contactSearch, contact_ids: selectedContacts }
      : {},
    segment_ids: audienceSource === 'segment' ? segmentIds : null,
    // Compatibilidade com leitores antigos (coluna segment_id): espelha o
    // primeiro segmento; a lista completa continua em segment_ids.
    segment_id: audienceSource === 'segment' ? (segmentIds[0] ?? null) : null,
    template_id: templateId || null,
    // V26 — versão do template usada (auditoria do que a campanha enviou).
    template_version_id: templateVersionId || null,
    typing_delay_min: Math.round(typingDelay[0] * 1000), typing_delay_max: Math.round(typingDelay[1] * 1000),
    send_interval_min: Math.round(sendInterval[0] * 1000), send_interval_max: Math.round(sendInterval[1] * 1000),
    speed_profile: speedProfile,
    whatsapp_connection_id: connectionId || null,
    owner: owner || null,
    media_url: hasMedia ? mediaUrl || null : null,
    media_type: hasMedia ? mediaType || null : null,
    // X119: o rascunho guarda os botoes/enquete montados no passo 2.
    interactive,
    scheduled_at: isScheduled && scheduledAt ? localToUTCInTimezone(scheduledAt, scheduleTimezone) : null,
    schedule_timezone: scheduleTimezone,
    send_window_start: sendWindowEnabled ? `${sendWindowStart}:00` : null,
    send_window_end: sendWindowEnabled ? `${sendWindowEnd}:00` : null,
    business_hours_only: businessHoursOnly,
    respect_suppression: respectSuppression,
    confirm_consent: confirmConsent,
    // V23: o passo atual do wizard é persistido para reabrir o rascunho no mesmo passo.
    draft_step: step,
  }), [name, description, objective, messageTemplate, audienceSource, audienceRules, contactSearch, selectedContacts, segmentIds, templateId, templateVersionId, typingDelay, sendInterval, speedProfile, connectionId, owner, hasMedia, mediaUrl, mediaType, interactive, isScheduled, scheduledAt, scheduleTimezone, sendWindowEnabled, sendWindowStart, sendWindowEnd, businessHoursOnly, respectSuppression, confirmConsent, step]);

  // E68/E73: snapshot dos campos que o autosave acompanha. Fica declarado antes
  // de `persistSave` porque um save confirmado passa a ser o novo baseline.
  const autosaveFields = JSON.stringify({
    name, description, objective, messageTemplate, mediaUrl, hasMedia, mediaType,
    interactive, // X119: montar/alterar CTA conta como alteracao pendente.
    audienceSource, segmentIds, templateId, connectionId, owner, speedProfile,
    typingDelay, sendInterval, sendWindowEnabled, sendWindowStart, sendWindowEnd, businessHoursOnly,
    isScheduled, scheduledAt, scheduleTimezone, respectSuppression, selectedContacts,
    sendWeekdays, respectDnd, // X133: dias de envio e "não perturbe" contam como alteracao pendente.
    abEnabled, abMetric, abMinSample, // X065: ligar o A/B conta como alteracao pendente.
    audienceRules, contactSearch,
    templateVersionId, // V26: versão do template aplicado (current_version_id; pode ser nula).
    step, // V23: o passo do wizard entra no autosave — sair no passo 2 e reabrir volta ao passo 2.
  });
  const autosaveIsDirty = persistedAutosaveSnapshot !== null && persistedAutosaveSnapshot !== autosaveFields;

  // X121 — as 3 confirmacoes e o autor do lancamento precisam ficar GRAVADOS.
  // Hoje `confirm_content`/`confirm_suppression` vivem so no estado do React e o
  // rascunho salvo nem os conhece: se a aba fecha, a trilha de quem confirmou o
  // que se perde. A RPC `confirm_talkx_campaign_launch` grava as tres de uma vez
  // com o perfil de quem clicou; ela exige a revisao atual, entao uma campanha
  // que mudou entre o clique e a gravacao devolve 40001 em vez de registrar uma
  // confirmacao sobre outro conteudo.
  const confirmLaunch = useCallback(async (id: string): Promise<void> => {
    const { error } = await supabase.rpc('confirm_talkx_campaign_launch', {
      p_campaign_id: id,
      p_expected_revision: draftRevisionRef.current,
      p_confirmations: { consent: confirmConsent, content: confirmContent, suppression: confirmSuppression },
    });
    if (error) throw error;
  }, [confirmConsent, confirmContent, confirmSuppression]);

  /**
   * Salva (rascunho/agendada) e, se `launch`, dispara imediatamente. Devolve o id
   * da campanha. X123 separa o salvamento explícito do autosave: a marca de uso
   * do segmento pertence ao salvamento explícito — cada pausa de digitação não
   * pode reescrever `talkx_segments.last_used_at`.
   */
  const persistSave = useCallback(async (mode: 'draft' | 'schedule' | 'launch' = 'draft', source: 'manual' | 'autosave' = 'manual'): Promise<string | null> => {
    setSaving(true);
    try {
      if (!recipientSnapshotReady) {
        throw new Error('A audiência deste rascunho ainda está carregando. Aguarde antes de salvar.');
      }
      if (mode === 'launch' && (!canProceed[1] || !canProceed[2] || !canProceed[3] || !canProceed[4])) {
        throw new Error('Revise público, mensagem, agendamento e confirmações antes de lançar.');
      }
      if (mode === 'schedule' && (!canProceed[1] || !canProceed[2] || !canProceed[3])) {
        throw new Error('Revise público, mensagem e agendamento antes de salvar a programação.');
      }
      const payload = buildPayload();
      if (mode === 'draft' && campaign?.status === 'scheduled' && !payload.scheduled_at) payload.status = 'draft';

      const persistedCampaignId = campaign?.id || draftCampaignIdRef.current;
      const savedDraft = await saveDraftCampaign.mutateAsync({
        campaignId: persistedCampaignId,
        expectedRevision: persistedCampaignId ? draftRevisionRef.current : null,
        creationKey: persistedCampaignId ? null : draftCreationKey,
        payload,
      });
      const id = savedDraft.campaignId;
      draftRevisionRef.current = savedDraft.revision;
      setDraftRevision(savedDraft.revision);
      if (!persistedCampaignId) {
        // X025: os eventos 'created'/'updated' passaram a ser gravados pelo
        // trigger do servidor (X024). O cliente não escreve mais eventos de
        // ciclo de vida — só a trilha de operador (note/checklist).
        //
        // X065: registrar o id AQUI, e nao depois dos passos seguintes. A
        // campanha ja existe no servidor; se `set_talkx_campaign_ab` ou o
        // snapshot falharem antes disso, o editor ficava sem o id e a proxima
        // tentativa repetia o caminho de CRIACAO com a mesma chave. Como
        // `save_talkx_campaign_draft` compara 29 campos do payload no replay
        // (`draft_step` entre eles, que muda so de clicar "Continuar"), a
        // retentativa estourava `talkx_draft_creation_key_payload_conflict` e o
        // editor travava para sempre numa campanha que ja tinha sido criada.
        draftCampaignIdRef.current = id;
        setDraftCampaignId(id);
      }
      // X065: `save_talkx_campaign_draft` nao conhece as colunas `ab_*` (medido
      // no banco: a RPC extrai campo a campo e tem lista explicita). Mandar no
      // payload fazia os tres serem descartados em silencio. Caminho proprio,
      // ANTES do snapshot — e o snapshot que le `ab_enabled` para atribuir a
      // variante por destinatario.
      //
      // So chama quando algo mudou: a RPC incrementa `revision`, e fazer isso em
      // todo save quebraria a concorrencia otimista do snapshot e do autosave.
      const abDesejado = {
        enabled: abEnabled,
        metric: abMetric,
        minSample: Math.min(Math.max(Math.round(abMinSample) || 1, 1), 1000000),
      };
      const abMudou = abDesejado.enabled !== abPersistidoRef.current.enabled
        || abDesejado.metric !== abPersistidoRef.current.metric
        || abDesejado.minSample !== abPersistidoRef.current.minSample;
      if (abMudou) {
        const abSalvo = await gravarTalkXCampaignAb({
          campaignId: id,
          expectedRevision: draftRevisionRef.current,
          abEnabled: abDesejado.enabled,
          abMetric: abDesejado.metric,
          abMinSample: abDesejado.minSample,
        });
        abPersistidoRef.current = abDesejado;
        draftRevisionRef.current = abSalvo.revision;
        setDraftRevision(abSalvo.revision);
      }
      // X133: dias de envio e "não perturbe" pela RPC de limites, ANTES do
      // snapshot (que exige a revisao atual). Nenhum dia marcado nao e gravado:
      // iria como "todos os dias"; agendar/lancar ja fica bloqueado no passo 3.
      const diasDesejados = normalizeSendWeekdays(sendWeekdays);
      const regrasMudaram = sendWeekdays.length > 0 && (
        respectDnd !== regrasPersistidasRef.current.dnd
        || JSON.stringify(diasDesejados) !== JSON.stringify(regrasPersistidasRef.current.weekdays)
      );
      if (regrasMudaram) {
        const limitesSalvos = await updateCampaignLimits.mutateAsync({
          id,
          expectedRevision: draftRevisionRef.current,
          limits: {
            // `[]` = todos os dias (JSON null a RPC recusa com 22023).
            send_weekdays: diasDesejados ?? [],
            respect_dnd: respectDnd,
            // O ritmo vai junto, igual ao do rascunho: sem ele a RPC deriva os
            // intervalos da faixa do perfil e apagaria os sliders do operador.
            speed_profile: payload.speed_profile,
            send_interval_min: payload.send_interval_min,
            send_interval_max: payload.send_interval_max,
            typing_delay_min: payload.typing_delay_min,
            typing_delay_max: payload.typing_delay_max,
          },
        });
        const linha = (Array.isArray(limitesSalvos) ? limitesSalvos[0] : limitesSalvos) as { revision?: number } | null;
        const revisao = Number(linha?.revision ?? draftRevisionRef.current + 1);
        regrasPersistidasRef.current = { weekdays: diasDesejados, dnd: respectDnd };
        draftRevisionRef.current = revisao;
        setDraftRevision(revisao);
      }
      // E73: o rascunho deste snapshot já está no servidor — ele passa a ser o
      // baseline do autosave. Só continua pendente o que mudou durante o save.
      autosaveInitialRef.current = autosaveFields;
      setPersistedAutosaveSnapshot(autosaveFields);
      pendingChangesRef.current = autosaveFields !== autosaveFieldsRef.current;

      // X017: os destinatários são gerados NO SERVIDOR a partir do rascunho
      // recém-salvo (origem, segmento, audience_filters e seleção manual). Uma
      // única chamada transacional substitui a resolução de ids no navegador, o
      // filtro de blacklist e o replace separado.
      const snapshot = await snapshotDraftAudience.mutateAsync({
        campaignId: id,
        expectedRevision: draftRevisionRef.current,
      });
      setSnapshotSuppressedCount(snapshot?.suppressed ?? 0);
      // Agendar/lançar sem nenhum elegível gerava campanha que nunca envia:
      // o snapshot transacional é a última palavra sobre o público.
      if (mode !== 'draft' && (snapshot?.eligible ?? 0) <= 0) {
        throw new Error('A audiência não tem contatos elegíveis para agendamento ou envio. Revise os filtros e as seleções.');
      }
      if (source === 'manual' && audienceSource === 'segment' && selectedSegments.length > 0) {
        const ids = selectedSegments.map((s) => s.id);
        await fromTable('talkx_segments').update({ last_used_at: new Date().toISOString() }).in('id', ids);
      }

      if (mode === 'schedule' && payload.scheduled_at) {
        await updateCampaign.mutateAsync({ id, status: 'scheduled' });
      }
      // X121 — confirma ANTES de disparar: se a confirmacao falhar, a campanha
      // nao sai, em vez de sair sem trilha de quem autorizou.
      if (mode === 'schedule' || mode === 'launch') await confirmLaunch(id);
      if (mode === 'launch') {
        // V12: a trilha (started) é gravada pelo servidor na transição; o cliente
        // não insere o evento para não duplicar.
        const started = await startCampaign(id);
        if (!started) throw new Error('A campanha não foi iniciada. Verifique a conexão e tente novamente.');
      }
      return id;
    } finally {
      setSaving(false);
    }
  }, [abEnabled, abMetric, abMinSample, sendWeekdays, respectDnd, updateCampaignLimits, recipientSnapshotReady, canProceed, buildPayload, autosaveFields, campaign?.id, campaign?.status, draftCreationKey, saveDraftCampaign, updateCampaign, audienceSource, selectedSegments, snapshotDraftAudience, startCampaign, confirmLaunch]);

  // Serializa autosave, salvar manual e lançamento. Uma falha não bloqueia a
  // próxima operação, mas nenhuma mutação posterior começa antes do término da
  // anterior — eliminando create/create ou update fora de ordem.
  const handleSave = useCallback((mode: 'draft' | 'schedule' | 'launch' = 'draft', source: 'manual' | 'autosave' = 'manual'): Promise<string | null> => {
    const task = saveQueueRef.current.then(
      () => persistSave(mode, source),
      () => persistSave(mode, source),
    );
    saveQueueRef.current = task.then(() => undefined, () => undefined);
    return task;
  }, [persistSave]);

  // E68: sincronizar ref -- useEffect garante nao acessa ref durante render
  useEffect(() => { handleSaveRef.current = handleSave; }, [handleSave]);

  useEffect(() => {
    if (!draftCampaignId) return;
    try { window.sessionStorage.removeItem(DRAFT_CREATION_KEY_STORAGE); } catch { /* storage is optional */ }
  }, [draftCampaignId]);

  useEffect(() => {
    autosaveFieldsRef.current = autosaveFields;
    autosaveNameRef.current = name;
    // Registrar snapshot inicial (abertura da campanha) para nao salvar antes de mudancas.
    // #103: o baseline só é fixado quando a audiência do rascunho terminou de
    // hidratar (recipientSnapshotReady). Antes disso persistSave recusa a
    // gravação; fixar o baseline no estado parcial faria a própria hidratação
    // parecer edição do usuário e dispararia um autosave que regrava
    // contact_ids sem ninguém ter tocado no público.
    if (autosaveInitialRef.current === null) {
      if (!recipientSnapshotReady) { pendingChangesRef.current = false; return; }
      autosaveInitialRef.current = autosaveFields;
      pendingChangesRef.current = false;
      return;
    }
    if (autosaveFields === autosaveInitialRef.current) { pendingChangesRef.current = false; return; } // sem mudanca
    // E73: só existe saída a proteger enquanto a alteração não foi confirmada
    // pelo servidor (antes o aviso dependia de ter nome/contato, mesmo salvos).
    pendingChangesRef.current = true;
    if (!name.trim()) return;
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(async () => {
      // handleSaveRef.current e sempre o callback mais recente (nao sofre de closure stale)
      setAutosaveStatus('saving');
      setAutosaveError(null);
      try {
        const id = await handleSaveRef.current?.('draft', 'autosave');
        if (!id) return;
        // O baseline deve acompanhar o último snapshot confirmado. Caso o
        // usuário reverta um filtro ao valor de abertura, essa reversão também
        // precisa ser persistida — não pode ser tratada como "sem alteração".
        autosaveInitialRef.current = autosaveFields;
        setPersistedAutosaveSnapshot(autosaveFields);
        setLastAutosave(new Date());
        setAutosaveStatus('idle');
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Não foi possível salvar automaticamente.';
        setAutosaveError(message);
        setAutosaveStatus(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error');
      }
    }, 3000);
    return () => { if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autosaveFields, recipientSnapshotReady]); // name e intencional fora dos deps: snapshot inicial no useRef, nao re-trigger

  /**
   * E73: existe alteração digitada ainda não confirmada no servidor? Lido no
   * momento do evento (ref), nunca do closure de um render antigo.
   */
  const hasUnsavedChanges = useCallback(() => pendingChangesRef.current, []);

  /**
   * E73: a navegação interna (Voltar, histórico do navegador, troca de rota)
   * desmonta o wizard sem passar por `beforeunload`; o cleanup do autosave
   * apenas cancelava o timer e a edição pendente dos últimos 3 s se perdia.
   * Aqui a alteração pendente é gravada antes de o editor morrer. Falha de rede
   * não bloqueia a saída (o aviso de erro é do próprio autosave).
   */
  const flushPendingAutosave = useCallback(async (): Promise<void> => {
    if (autosaveTimerRef.current) { clearTimeout(autosaveTimerRef.current); autosaveTimerRef.current = null; }
    if (!pendingChangesRef.current || !autosaveFieldsRef.current || !autosaveNameRef.current.trim()) return;
    try {
      await handleSaveRef.current?.('draft', 'autosave');
    } catch { /* sair nunca pode ser bloqueado por uma falha de gravação */ }
  }, []);

  // E73: desmontar o wizard grava o que estava pendente (Voltar, botão do
  // navegador e troca de rota seguem o mesmo contrato).
  useEffect(() => () => { void flushPendingAutosave(); }, [flushPendingAutosave]);

  /**
   * TL-138: o operador escolheu "Descartar rascunho" no aviso de saída. Sem
   * limpar a pendência aqui, o próprio flush de desmontagem acima gravaria a
   * edição que ele acabou de mandar jogar fora — o botão mentiria.
   */
  const discardPendingChanges = useCallback(() => {
    if (autosaveTimerRef.current) { clearTimeout(autosaveTimerRef.current); autosaveTimerRef.current = null; }
    pendingChangesRef.current = false;
    autosaveInitialRef.current = autosaveFieldsRef.current;
  }, []);

  const retryAutosave = useCallback(async () => {
    setAutosaveStatus('saving');
    setAutosaveError(null);
    try {
      const id = await handleSave('draft', 'autosave');
      if (!id) return null;
      autosaveInitialRef.current = autosaveFields;
      setPersistedAutosaveSnapshot(autosaveFields);
      setLastAutosave(new Date());
      setAutosaveStatus('idle');
      return id;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Não foi possível salvar automaticamente.';
      setAutosaveError(message);
      setAutosaveStatus(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'error');
      return null;
    }
  }, [autosaveFields, handleSave]);

  const clearFilters = useCallback(() => { setAudienceRules(emptyRules()); setContactSearch(''); }, []);
  const toggleMedia = useCallback((v: boolean) => { setHasMedia(v); if (!v) { setMediaUrl(''); setMediaType(''); } }, []);
  const toggleSchedule = useCallback((v: boolean) => {
    setIsScheduled(v);
    setScheduleConfigError(null);
    if (!v) setScheduledAtState('');
  }, []);

  return {
    step, setStep, canProceed, draftCampaignId, draftRevision,
    name, setName, description, setDescription, objective, setObjective,
    audienceSource, setAudienceSource, crm360Connected: crm360CountQuery.data ?? 0, segmentIds, setSegmentIds, segmentSearch, setSegmentSearch, toggleSegmentId, segments, selectedSegments, segmentEstimates, segmentUnionTotal,
    templateId, applyTemplate, templates, selectedTemplate,
    // V26 — versão do template aplicada (talkx_template_versions.id do conteúdo
    // vivo, via current_version_id); nula quando o template não tem versão corrente.
    templateVersionId,
    messageTemplate, setMessageTemplate,
    typingDelay, setTypingDelay, sendInterval, setSendInterval, speedProfile, setSpeedProfile, messagesPerMinute,
    connectionId, setConnectionId, selectedContacts, showPreview, setShowPreview,
    // V25 — responsável (profiles.id) e perfis ativos para o seletor do passo 1.
    owner, setOwner, owners: ownerProfiles ?? [],
    contactSearch, setContactSearch, saving, companyFilter, setCompanyFilter,
    // V24 — regras de audiência (mesmo motor dos segmentos)
    audienceRules, setAudienceRules, addAudienceRule, updateAudienceRule, removeAudienceRule, setGroupMatch, audienceCount,
    audienceQueryError, audienceQueryLoading, refetchAudience,
    connectionQueryError, connectionQueryLoading, refetchConnections,
    lastAutosave, autosaveStatus, autosaveError, autosaveIsDirty, retryAutosave, // E68
    hasUnsavedChanges, flushPendingAutosave, // E73: proteção da saída sem beforeunload
    discardPendingChanges, // TL-138: saída com "Descartar rascunho" não pode ser desfeita pelo flush
    scheduleTimezone, setScheduleTimezone: changeScheduleTimezone, scheduleConfigError, minimumScheduledAt, // E69
    mediaUrl, setMediaUrl, mediaType, setMediaType,
    interactive, setInteractive,
    hasMedia, isScheduled, scheduledAt, setScheduledAt,
    sendWindowEnabled, setSendWindowEnabled, sendWindowStart, setSendWindowStart, sendWindowEnd, setSendWindowEnd,
    businessHoursOnly, setBusinessHoursOnly, respectSuppression, setRespectSuppression,
    sendWeekdays, setSendWeekdays, respectDnd, setRespectDnd, // X133
    abEnabled, setAbEnabled, abMetric, setAbMetric, abMinSample, setAbMinSample,
    confirmConsent, setConfirmConsent, confirmContent, setConfirmContent, confirmSuppression, setConfirmSuppression,
    connections, contacts, companies, filteredContacts,
    previewMessage, estimatedTime, estimatedSeconds, audienceTotal, suppressedCount, eligibleCount,
    toggleContact, selectAll, handleSave,
    // E47 — envio de teste da campanha (edge `talkx-send`, action `test`): o
    // mesmo `useTalkX` que já dá salvamento/lançamento à tela, sem instância nova.
    sendTest,
    clearFilters, toggleMedia, toggleSchedule, onClose,
  };
}
