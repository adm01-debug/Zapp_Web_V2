import { Filter } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  RULE_FIELDS, RULE_OPS, emptyRules,
  type RuleField, type RuleOp, type SegmentRule, type SegmentRules,
} from '@/hooks/integrations/useTalkXSegments';

/**
 * X126 — trilha "Filtros de audiência" do passo 1 (mock 08).
 *
 * Os 7 controles na ordem do mock — Tags (múltipla), Status do contato, Empresa,
 * Estágio no funil, Vendedor, RFM, Localização (UF e cidade) — e TODOS leem
 * opções e operadores do catálogo de filtros da trilha de segmentos
 * (`RULE_FIELDS`/`RULE_OPS`), o mesmo que o construtor de segmentos usa. Cada
 * escolha vira uma regra no MESMO JSON de `audience_filters`, então a regra
 * montada aqui é a que o motor (`talkx_resolve_audience`) compila.
 *
 * Campo cuja coluna da projeção ainda não entra no motor continua na ordem do
 * mock, DESABILITADO com "sem dados ainda" (A9) — em vez de sumir como faziam
 * os selects de Empresa/Tag antigos. A lista de campos aceitos pelo motor é a
 * whitelist da migration `20261002391230_talkx_audience_rpc.sql` (linhas
 * 140-163): mandar um campo fora dela derruba a consulta com
 * `invalid_talkx_audience_field`, então um controle sem coluna nunca emite
 * regra.
 */

/** Rótulo único do estado "a coluna ainda não tem dado" (A9). */
const NO_DATA_LABEL = 'sem dados ainda';

/** Valor do item "todos" nos selects (o Radix não aceita item de valor vazio). */
const ANY_VALUE = 'all';

export type AudienceFilterKey =
  | 'tags' | 'contact_status' | 'company' | 'funnel_stage' | 'seller' | 'rfm' | 'location';

export interface AudienceFilterSpec {
  key: AudienceFilterKey;
  label: string;
  /** Campo do catálogo dos segmentos; `null` = a coluna ainda não existe no motor. */
  field: RuleField | null;
  /** Seleção múltipla: uma regra por valor escolhido (Tags). */
  multi?: boolean;
}

/** Os 7 controles, na ordem do mock 08. */
const AUDIENCE_FILTERS: AudienceFilterSpec[] = [
  { key: 'tags', label: 'Tags', field: 'tags', multi: true },
  { key: 'contact_status', label: 'Status do contato', field: 'conversation_status' },
  { key: 'company', label: 'Empresa', field: 'company' },
  // `dados:estagio_funil` e `dados:segmento_rfm` são colunas da projeção que o
  // motor de audiência ainda não aceita (nem existem no catálogo dos segmentos).
  { key: 'funnel_stage', label: 'Estágio no funil', field: null },
  { key: 'seller', label: 'Vendedor', field: 'assigned_to' },
  { key: 'rfm', label: 'RFM', field: null },
  { key: 'location', label: 'Localização', field: 'state' },
];

export interface AudienceFilterOptions {
  /** Tags que existem na base carregada (opções do controle "Tags"). */
  tags: string[];
  /** Empresas que existem na base carregada (opções do controle "Empresa"). */
  companies: string[];
  /** Perfis ativos que podem ser responsáveis (opções do controle "Vendedor"). */
  sellers: { id: string; name: string }[];
}

/* ------------------------------------------------------------------ */
/* Regras: leitura e escrita (mesmo formato do motor dos segmentos)    */
/* ------------------------------------------------------------------ */

const freshId = () => globalThis.crypto.randomUUID();

function firstGroup(rules: SegmentRules) {
  return rules.groups.length > 0
    ? rules.groups
    : [{ id: freshId(), match: 'and' as const, rules: [] as SegmentRule[] }];
}

function mapFirstGroup(rules: SegmentRules, mutate: (rules: SegmentRule[]) => SegmentRule[]): SegmentRules {
  const [first, ...rest] = firstGroup(rules);
  return { groups: [{ ...first, rules: mutate(first.rules) }, ...rest] };
}

/** Entrada do catálogo dos segmentos para o campo. */
function catalogField(field: RuleField) {
  return RULE_FIELDS.find((definition) => definition.value === field) ?? null;
}

/** Operador que o catálogo oferece para o campo (o mesmo do editor de segmentos). */
function catalogOp(field: RuleField): RuleOp {
  const ops = RULE_OPS[catalogField(field)?.kind ?? 'text'] ?? RULE_OPS.text;
  return (ops.find((op) => op.value === 'eq') ?? ops[0]).value;
}

/** Valores já escolhidos para um campo (multi = mais de uma regra do mesmo campo). */
function filterValues(rules: SegmentRules, field: RuleField): string[] {
  return rules.groups.flatMap((group) =>
    group.rules.filter((rule) => rule.field === field && rule.value.trim()).map((rule) => rule.value));
}

/** Substitui o valor do campo (vazio = remove a regra). */
function setFilterValue(rules: SegmentRules, field: RuleField, value: string): SegmentRules {
  return mapFirstGroup(rules, (kept) => {
    const withoutField = kept.filter((rule) => rule.field !== field);
    return value.trim()
      ? [...withoutField, { id: freshId(), field, op: catalogOp(field), value }]
      : withoutField;
  });
}

/** Liga/desliga um valor de campo múltiplo — uma regra por valor. */
function toggleFilterValue(rules: SegmentRules, field: RuleField, value: string): SegmentRules {
  return mapFirstGroup(rules, (kept) => {
    const withoutValue = kept.filter((rule) => !(rule.field === field && rule.value === value));
    return withoutValue.length === kept.length
      ? [...kept, { id: freshId(), field, op: catalogOp(field), value }]
      : withoutValue;
  });
}

function hasAudienceRules(rules: SegmentRules): boolean {
  return rules.groups.some((group) => group.rules.length > 0);
}

/* ------------------------------------------------------------------ */
/* UI                                                                  */
/* ------------------------------------------------------------------ */

interface Props {
  rules: SegmentRules;
  onChange: (rules: SegmentRules) => void;
  options: AudienceFilterOptions;
  /** Limpezas adicionais do consumidor ao "Limpar filtros" (ex.: busca textual). */
  onClear?: () => void;
}

/** A9 — controle desabilitado, mas presente e dito em voz alta. */
function NoDataFilter() {
  return (
    <button
      type="button"
      disabled
      className="h-9 w-full rounded-lg border border-dashed border-border/70 bg-input/20 px-2.5 text-left text-2xs text-muted-foreground cursor-not-allowed"
    >
      {NO_DATA_LABEL}
    </button>
  );
}

function TextFilter({ field, label, placeholder, maxLength, upper, rules, onChange }: {
  field: RuleField; label: string; placeholder: string; maxLength?: number; upper?: boolean;
  rules: SegmentRules; onChange: (rules: SegmentRules) => void;
}) {
  return (
    <Input
      value={filterValues(rules, field)[0] ?? ''}
      onChange={(event) => onChange(setFilterValue(rules, field, event.target.value))}
      aria-label={label}
      placeholder={placeholder}
      maxLength={maxLength}
      className={upper ? 'h-9 text-xs bg-input/40 border-border/70 uppercase' : 'h-9 text-xs bg-input/40 border-border/70'}
    />
  );
}

function SelectFilter({ label, value, optionList, rules, field, onChange }: {
  label: string;
  value: string;
  optionList: { value: string; label: string }[];
  rules: SegmentRules;
  field: RuleField;
  onChange: (rules: SegmentRules) => void;
}) {
  return (
    <Select
      value={value || ANY_VALUE}
      onValueChange={(next) => onChange(setFilterValue(rules, field, next === ANY_VALUE ? '' : next))}
    >
      <SelectTrigger aria-label={label} className="h-9 text-xs bg-input/40 border-border/70">
        <SelectValue placeholder="Todos" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ANY_VALUE}>Todos</SelectItem>
        {optionList.map((option) => (
          <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function FilterControl({ spec, rules, onChange, options }: {
  spec: AudienceFilterSpec; rules: SegmentRules; onChange: (rules: SegmentRules) => void; options: AudienceFilterOptions;
}) {
  // A9 — a coluna não existe no motor ainda: continua na ordem do mock, desabilitado.
  if (!spec.field) return <NoDataFilter />;
  const field = spec.field;

  if (spec.key === 'tags') {
    if (options.tags.length === 0) return <NoDataFilter />;
    const selected = filterValues(rules, field);
    return (
      <div className="flex flex-wrap gap-x-3 gap-y-1.5">
        {options.tags.map((tag) => (
          <label key={tag} className="flex items-center gap-1.5 text-xs text-foreground cursor-pointer">
            <Checkbox
              checked={selected.includes(tag)}
              onCheckedChange={() => onChange(toggleFilterValue(rules, field, tag))}
              aria-label={tag}
            />
            <span className="truncate max-w-[140px]">{tag}</span>
          </label>
        ))}
      </div>
    );
  }

  if (spec.key === 'location') {
    return (
      <div className="space-y-2">
        <TextFilter field="state" label="UF" placeholder="UF" maxLength={2} upper rules={rules} onChange={onChange} />
        <TextFilter field="city" label="Cidade" placeholder="Cidade" rules={rules} onChange={onChange} />
      </div>
    );
  }

  if (spec.key === 'company') {
    if (options.companies.length === 0) return <NoDataFilter />;
    return (
      <SelectFilter
        label="Empresa"
        field={field}
        value={filterValues(rules, field)[0] ?? ''}
        optionList={options.companies.map((company) => ({ value: company, label: company }))}
        rules={rules}
        onChange={onChange}
      />
    );
  }

  if (spec.key === 'seller') {
    if (options.sellers.length === 0) return <NoDataFilter />;
    return (
      <SelectFilter
        label="Vendedor"
        field={field}
        value={filterValues(rules, field)[0] ?? ''}
        optionList={options.sellers.map((seller) => ({ value: seller.id, label: seller.name }))}
        rules={rules}
        onChange={onChange}
      />
    );
  }

  // Status do contato: opções e operador vêm do catálogo dos segmentos.
  const catalogEntry = catalogField(field);
  const catalogOptions = catalogEntry?.options ?? [];
  if (catalogOptions.length === 0) return <NoDataFilter />;
  return (
    <SelectFilter
      label="Status do contato"
      field={field}
      value={filterValues(rules, field)[0] ?? ''}
      optionList={catalogOptions.map((option) => ({ value: option, label: option }))}
      rules={rules}
      onChange={onChange}
    />
  );
}

export function TalkXAudienceFilters({ rules, onChange, options, onClear }: Props) {
  const active = hasAudienceRules(rules);
  return (
    <div className="space-y-3" data-talkx-audience-filters>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
          <Filter className="w-3.5 h-3.5" /> Filtros de audiência
        </p>
        <button
          type="button"
          onClick={() => { onChange(emptyRules()); onClear?.(); }}
          disabled={!active}
          className="text-xs font-medium text-primary-glow hover:underline disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Limpar filtros
        </button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {AUDIENCE_FILTERS.map((spec) => (
          <div
            key={spec.key}
            role="group"
            aria-label={spec.label}
            data-talkx-filter={spec.key}
            className="space-y-2 rounded-xl border border-border/70 bg-input/30 p-3"
          >
            <p className="text-2xs font-medium uppercase tracking-wide text-muted-foreground">{spec.label}</p>
            <FilterControl spec={spec} rules={rules} onChange={onChange} options={options} />
          </div>
        ))}
      </div>
    </div>
  );
}
