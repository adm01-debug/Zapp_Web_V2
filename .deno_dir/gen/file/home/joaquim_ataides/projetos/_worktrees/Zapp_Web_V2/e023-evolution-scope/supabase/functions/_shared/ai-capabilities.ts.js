/**
 * Capacidades declaradas de provedores de IA (módulo puro — IA-036/IA-039).
 *
 * Por que este módulo existe (aceite "sem prometer capacidades inexistentes"):
 *  - o `provider_type` garante só um NÚCLEO mínimo; tudo o mais precisa ser
 *    DECLARADO explicitamente no config do provedor;
 *  - nenhum caminho pode ANUNCIAR o que ninguém garantiu: o config só
 *    ESTREITA features de tipo e só ADICIONA modalidades não-texto;
 *  - ausência de limite declarado NÃO é permissão: um pedido que exige limite
 *    falha com UNDECLARED_LIMIT em vez de seguir no escuro e estourar depois.
 *
 * Restrições de projeto: SEM Deno.env, SEM fetch, SEM I/O — é importado por
 * testes vitest. Determinístico e nunca muta as entradas nem a base.
 *
 * Leitura defensiva: das entradas só são lidas chaves PRÓPRIAS (config,
 * capabilities, modalities, features, limits) — herança de protótipo e
 * `__proto__` não influenciam o resultado.
 */ /**
 * Erro de capacidade com código próprio. Separado de AiRoutingError para que
 * "configuração quebrada" (roteamento) e "pedido não coberto" (capacidade)
 * virem respostas distintas em vez de caírem no fallback e mascarem a falha.
 */ export class AiCapabilityError extends Error {
  code;
  constructor(code, message){
    super(message);
    this.name = 'AiCapabilityError';
    this.code = code;
  }
}
/** Lista canônica de modalidades — usada para validar o que o config declara. */ export const MODALITIES = [
  'text',
  'vision',
  'audio_stt',
  'audio_tts',
  'audio_sts'
];
/** Lista canônica de features — usada para validar o que o config declara. */ const FEATURES = [
  'tools',
  'json',
  'streaming'
];
/** Objeto simples (sem array/null) — base dos filtros de config. */ function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
/**
 * Lê uma chave PRÓPRIA de `obj`, ignorando qualquer coisa herdada do protótipo.
 *
 * Existe porque `obj[key]` sozinho enxerga a cadeia de protótipos: um config
 * literal com `__proto__: { capabilities: { modalities: ['vision'] } }`
 * injetaria modalidade nunca declarada. Sem chave própria → `undefined`.
 *
 * Não blinda contra GETTER: se a própria chave for um acessor que lança, o
 * acesso lança — por desenho (o caso suportado é valor vindo de JSON, ver
 * contrato de `declaredCapabilities`). Engolir a exceção aqui esconderia bug.
 */ function readOwn(obj, key) {
  if (obj === null || !Object.prototype.hasOwnProperty.call(obj, key)) return undefined;
  return obj[key];
}
/** Converte para array SEM herdar `any` (Array.isArray nu abriria `any[]`). */ function asUnknownArray(value) {
  return Array.isArray(value) ? value : [];
}
function isModality(value) {
  return typeof value === 'string' && MODALITIES.includes(value);
}
function isFeature(value) {
  return typeof value === 'string' && FEATURES.includes(value);
}
/** Rótulo para mensagens de erro (nunca lança com linha ausente/incompleta). */ function providerLabel(provider) {
  const id = typeof provider?.id === 'string' && provider.id !== '' ? provider.id : '?';
  const name = typeof provider?.name === 'string' && provider.name !== '' ? provider.name : '?';
  return `${name} (${id})`;
}
/**
 * Núcleo que cada `provider_type` garante POR CONSTRUÇÃO (item 1 da semântica).
 *
 * - provedores nativos/compatíveis falam texto + tools/json/streaming;
 * - `custom_webhook`/`custom_agent` têm contrato definido por quem configura,
 *   então nada além de texto é prometido aqui;
 * - tipo desconhecido cai no mesmo mínimo conservador (nunca inventar recurso).
 *
 * Congelado de propósito: ninguém pode ampliar a garantia mutando a tabela em
 * tempo de execução e contornar a regra "o config não amplia o tipo".
 */ export const BASE_CAPABILITIES = {
  lovable_ai: {
    modalities: [
      'text'
    ],
    features: [
      'tools',
      'json',
      'streaming'
    ]
  },
  openai_compatible: {
    modalities: [
      'text'
    ],
    features: [
      'tools',
      'json',
      'streaming'
    ]
  },
  google_gemini: {
    modalities: [
      'text'
    ],
    features: [
      'tools',
      'json',
      'streaming'
    ]
  },
  custom_webhook: {
    modalities: [
      'text'
    ],
    features: []
  },
  custom_agent: {
    modalities: [
      'text'
    ],
    features: []
  }
};
for (const entry of Object.values(BASE_CAPABILITIES)){
  Object.freeze(entry.modalities);
  Object.freeze(entry.features);
  Object.freeze(entry);
}
Object.freeze(BASE_CAPABILITIES);
/**
 * Base usada quando o `provider_type` não está na tabela (mínimo conservador).
 * Não é exportada e `declaredCapabilities` sempre copia os arrays, então não há
 * caminho para mutá-la a partir de fora.
 */ const UNKNOWN_TYPE_BASE = {
  modalities: [
    'text'
  ],
  features: []
};
/**
 * Capacidades declaradas de um provedor (item 2 da semântica).
 *
 * Regras (o "não prometer o que não existe" mora aqui):
 *  (a) o resultado é sempre subconjunto de `base ∪ declaração do config`;
 *  (b) `config.capabilities.modalities` ADICIONA modalidades não-texto
 *      (vision/áudio) — é o ÚNICO caminho para anunciá-las, porque a base não
 *      as promete. 'text' já é garantido e não é reescrito pelo config;
 *  (c) `config.capabilities.features` apenas FILTRA a base — nunca acrescenta
 *      tools/json/streaming a um tipo que não os garante;
 *  (d) entrada inválida (config null/array/string, tipos errados) → só a base;
 *  (e) não lança para valores vindos de JSON — o caso real, porque o provedor
 *      chega de jsonb (JSON.parse, sem getters). NÃO é blindagem universal:
 *      se `provider` ou `config` tiverem uma propriedade com getter que lança,
 *      o acesso lança (sem try/catch de propósito — engolir esconderia bug de
 *      quem montou o objeto à mão).
 */ export function declaredCapabilities(provider) {
  const providerType = typeof provider?.provider_type === 'string' ? provider.provider_type : '';
  const base = BASE_CAPABILITIES[providerType] ?? UNKNOWN_TYPE_BASE;
  // Cópias: nunca vazar a referência congelada da base nem mutar a entrada.
  const modalities = [
    ...base.modalities
  ];
  const features = [
    ...base.features
  ];
  let fromConfig = false;
  const config = isPlainObject(provider?.config) ? provider.config : null;
  const rawCaps = config !== null ? readOwn(config, 'capabilities') : undefined;
  const caps = isPlainObject(rawCaps) ? rawCaps : null;
  // (b) modalidades do config: só ADICIONAM não-texto (dedup).
  if (caps !== null) {
    for (const item of asUnknownArray(readOwn(caps, 'modalities'))){
      if (isModality(item) && item !== 'text' && !modalities.includes(item)) {
        modalities.push(item);
        fromConfig = true;
      }
    }
  }
  // (c) features do config: interseção com a base (config não cria garantia).
  const rawFeatures = caps !== null ? readOwn(caps, 'features') : undefined;
  if (Array.isArray(rawFeatures)) {
    const declared = asUnknownArray(rawFeatures).filter(isFeature);
    const narrowed = features.filter((feature)=>declared.includes(feature));
    if (narrowed.length !== features.length) fromConfig = true;
    features.length = 0;
    features.push(...narrowed);
  }
  // (3) limites: SOMENTE de config.limits, positivos e finitos. Nada inventado.
  const limits = {};
  const rawLimitsValue = config !== null ? readOwn(config, 'limits') : undefined;
  const rawLimits = isPlainObject(rawLimitsValue) ? rawLimitsValue : null;
  if (rawLimits !== null) {
    const limitKeys = [
      'max_input_tokens',
      'max_output_tokens',
      'max_audio_seconds'
    ];
    for (const key of limitKeys){
      const value = readOwn(rawLimits, key);
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
        limits[key] = value;
        fromConfig = true;
      }
    }
  }
  // `source` só é 'type' quando TODA a garantia (modalidades, features e
  // limites) vem do tipo; qualquer coisa declarada pelo config marca 'config'.
  return {
    modalities,
    features,
    limits,
    source: fromConfig ? 'config' : 'type'
  };
}
/**
 * Garante que o pedido é coberto pelas capacidades declaradas (item 4) e
 * devolve as capacidades quando passa.
 *
 * Diferente de `declaredCapabilities`, aqui LANÇAR é o objetivo: um pedido que
 * o provedor não cobre precisa falhar ANTES do dispatch (400), em vez de virar
 * resposta vazia ou — pior — troca silenciosa de fornecedor.
 */ export function assertCapabilities(provider, need) {
  const caps = declaredCapabilities(provider);
  const label = providerLabel(provider);
  if (need?.modality !== undefined && !caps.modalities.includes(need.modality)) {
    throw new AiCapabilityError('UNSUPPORTED_MODALITY', `Provedor ${label} não declara a modalidade "${need.modality}".`);
  }
  for (const feature of asUnknownArray(need?.features)){
    if (!isFeature(feature) || !caps.features.includes(feature)) {
      throw new AiCapabilityError('UNSUPPORTED_FEATURE', `Provedor ${label} não declara o recurso "${String(feature)}".`);
    }
  }
  const limitChecks = [
    {
      key: 'max_input_tokens',
      requested: need?.inputTokens
    },
    {
      key: 'max_output_tokens',
      requested: need?.outputTokens
    },
    {
      key: 'max_audio_seconds',
      requested: need?.audioSeconds
    }
  ];
  for (const check of limitChecks){
    const requested = check.requested;
    // Só número finito e positivo é "exigência"; entrada inválida não vira pedido.
    if (typeof requested !== 'number' || !Number.isFinite(requested) || requested <= 0) continue;
    const declared = caps.limits[check.key];
    // Ausência de declaração NÃO é permissão: exigir limite sem declaração falha.
    if (declared === undefined) {
      throw new AiCapabilityError('UNDECLARED_LIMIT', `Provedor ${label} não declara ${check.key}, exigido pelo pedido.`);
    }
    if (requested > declared) {
      throw new AiCapabilityError('LIMIT_EXCEEDED', `Provedor ${label}: pedido de ${check.key}=${requested} acima do limite declarado ${declared}.`);
    }
  }
  return caps;
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbImZpbGU6Ly8vaG9tZS9qb2FxdWltX2F0YWlkZXMvcHJvamV0b3MvX3dvcmt0cmVlcy9aYXBwX1dlYl9WMi9lMDIzLWV2b2x1dGlvbi1zY29wZS9zdXBhYmFzZS9mdW5jdGlvbnMvX3NoYXJlZC9haS1jYXBhYmlsaXRpZXMudHMiXSwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBDYXBhY2lkYWRlcyBkZWNsYXJhZGFzIGRlIHByb3ZlZG9yZXMgZGUgSUEgKG3Ds2R1bG8gcHVybyDigJQgSUEtMDM2L0lBLTAzOSkuXG4gKlxuICogUG9yIHF1ZSBlc3RlIG3Ds2R1bG8gZXhpc3RlIChhY2VpdGUgXCJzZW0gcHJvbWV0ZXIgY2FwYWNpZGFkZXMgaW5leGlzdGVudGVzXCIpOlxuICogIC0gbyBgcHJvdmlkZXJfdHlwZWAgZ2FyYW50ZSBzw7MgdW0gTsOaQ0xFTyBtw61uaW1vOyB0dWRvIG8gbWFpcyBwcmVjaXNhIHNlclxuICogICAgREVDTEFSQURPIGV4cGxpY2l0YW1lbnRlIG5vIGNvbmZpZyBkbyBwcm92ZWRvcjtcbiAqICAtIG5lbmh1bSBjYW1pbmhvIHBvZGUgQU5VTkNJQVIgbyBxdWUgbmluZ3XDqW0gZ2FyYW50aXU6IG8gY29uZmlnIHPDs1xuICogICAgRVNUUkVJVEEgZmVhdHVyZXMgZGUgdGlwbyBlIHPDsyBBRElDSU9OQSBtb2RhbGlkYWRlcyBuw6NvLXRleHRvO1xuICogIC0gYXVzw6puY2lhIGRlIGxpbWl0ZSBkZWNsYXJhZG8gTsODTyDDqSBwZXJtaXNzw6NvOiB1bSBwZWRpZG8gcXVlIGV4aWdlIGxpbWl0ZVxuICogICAgZmFsaGEgY29tIFVOREVDTEFSRURfTElNSVQgZW0gdmV6IGRlIHNlZ3VpciBubyBlc2N1cm8gZSBlc3RvdXJhciBkZXBvaXMuXG4gKlxuICogUmVzdHJpw6fDtWVzIGRlIHByb2pldG86IFNFTSBEZW5vLmVudiwgU0VNIGZldGNoLCBTRU0gSS9PIOKAlCDDqSBpbXBvcnRhZG8gcG9yXG4gKiB0ZXN0ZXMgdml0ZXN0LiBEZXRlcm1pbsOtc3RpY28gZSBudW5jYSBtdXRhIGFzIGVudHJhZGFzIG5lbSBhIGJhc2UuXG4gKlxuICogTGVpdHVyYSBkZWZlbnNpdmE6IGRhcyBlbnRyYWRhcyBzw7Mgc8OjbyBsaWRhcyBjaGF2ZXMgUFLDk1BSSUFTIChjb25maWcsXG4gKiBjYXBhYmlsaXRpZXMsIG1vZGFsaXRpZXMsIGZlYXR1cmVzLCBsaW1pdHMpIOKAlCBoZXJhbsOnYSBkZSBwcm90w7N0aXBvIGVcbiAqIGBfX3Byb3RvX19gIG7Do28gaW5mbHVlbmNpYW0gbyByZXN1bHRhZG8uXG4gKi9cblxuaW1wb3J0IHR5cGUgeyBBaVByb3ZpZGVyUm93IH0gZnJvbSAnLi9haS1yb3V0aW5nLnRzJztcblxuLyoqIE1vZGFsaWRhZGVzIGRlIGVudHJhZGEvc2HDrWRhIHF1ZSB1bSBwcm92ZWRvciBwb2RlIGRlY2xhcmFyLiAqL1xuZXhwb3J0IHR5cGUgQWlNb2RhbGl0eSA9ICd0ZXh0JyB8ICd2aXNpb24nIHwgJ2F1ZGlvX3N0dCcgfCAnYXVkaW9fdHRzJyB8ICdhdWRpb19zdHMnO1xuXG4vKiogUmVjdXJzb3Mgb3BjaW9uYWlzIGRlIHJlcXVpc2nDp8OjbyAobsOjbyBjb25mdW5kaXIgY29tIG1vZGFsaWRhZGUpLiAqL1xuZXhwb3J0IHR5cGUgQWlGZWF0dXJlID0gJ3Rvb2xzJyB8ICdqc29uJyB8ICdzdHJlYW1pbmcnO1xuXG4vKiogQ8OzZGlnb3MgZXN0w6F2ZWlzOiBvIGFpLXByb3h5IGNvbnZlcnRlIGBjb2RlYCBlbSBIVFRQIDQwMCwgc2VtIGRpc3BhdGNoLiAqL1xuZXhwb3J0IHR5cGUgQWlDYXBhYmlsaXR5RXJyb3JDb2RlID1cbiAgfCAnVU5TVVBQT1JURURfTU9EQUxJVFknXG4gIHwgJ1VOU1VQUE9SVEVEX0ZFQVRVUkUnXG4gIHwgJ0xJTUlUX0VYQ0VFREVEJ1xuICB8ICdVTkRFQ0xBUkVEX0xJTUlUJztcblxuLyoqXG4gKiBFcnJvIGRlIGNhcGFjaWRhZGUgY29tIGPDs2RpZ28gcHLDs3ByaW8uIFNlcGFyYWRvIGRlIEFpUm91dGluZ0Vycm9yIHBhcmEgcXVlXG4gKiBcImNvbmZpZ3VyYcOnw6NvIHF1ZWJyYWRhXCIgKHJvdGVhbWVudG8pIGUgXCJwZWRpZG8gbsOjbyBjb2JlcnRvXCIgKGNhcGFjaWRhZGUpXG4gKiB2aXJlbSByZXNwb3N0YXMgZGlzdGludGFzIGVtIHZleiBkZSBjYcOtcmVtIG5vIGZhbGxiYWNrIGUgbWFzY2FyZW0gYSBmYWxoYS5cbiAqL1xuZXhwb3J0IGNsYXNzIEFpQ2FwYWJpbGl0eUVycm9yIGV4dGVuZHMgRXJyb3Ige1xuICByZWFkb25seSBjb2RlOiBBaUNhcGFiaWxpdHlFcnJvckNvZGU7XG5cbiAgY29uc3RydWN0b3IoY29kZTogQWlDYXBhYmlsaXR5RXJyb3JDb2RlLCBtZXNzYWdlOiBzdHJpbmcpIHtcbiAgICBzdXBlcihtZXNzYWdlKTtcbiAgICB0aGlzLm5hbWUgPSAnQWlDYXBhYmlsaXR5RXJyb3InO1xuICAgIHRoaXMuY29kZSA9IGNvZGU7XG4gIH1cbn1cblxuLyoqIFJldHJhdG8gZG8gcXVlIG8gcHJvdmVkb3IgYW51bmNpYSwgZSBhIG9yaWdlbSBkZXNzYSBnYXJhbnRpYS4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgQWlDYXBhYmlsaXRpZXMge1xuICBtb2RhbGl0aWVzOiBBaU1vZGFsaXR5W107XG4gIGZlYXR1cmVzOiBBaUZlYXR1cmVbXTtcbiAgbGltaXRzOiB7IG1heF9pbnB1dF90b2tlbnM/OiBudW1iZXI7IG1heF9vdXRwdXRfdG9rZW5zPzogbnVtYmVyOyBtYXhfYXVkaW9fc2Vjb25kcz86IG51bWJlciB9O1xuICAvKiogJ3R5cGUnID0gc8OzIG8gcXVlIG8gdGlwbyBnYXJhbnRlOyAnY29uZmlnJyA9IG8gY29uZmlnIGVzdHJlaXRvdS9hZGljaW9ub3UgYWxnbyAqL1xuICBzb3VyY2U6ICd0eXBlJyB8ICdjb25maWcnO1xufVxuXG4vKiogTGlzdGEgY2Fuw7RuaWNhIGRlIG1vZGFsaWRhZGVzIOKAlCB1c2FkYSBwYXJhIHZhbGlkYXIgbyBxdWUgbyBjb25maWcgZGVjbGFyYS4gKi9cbmV4cG9ydCBjb25zdCBNT0RBTElUSUVTOiByZWFkb25seSBBaU1vZGFsaXR5W10gPSBbJ3RleHQnLCAndmlzaW9uJywgJ2F1ZGlvX3N0dCcsICdhdWRpb190dHMnLCAnYXVkaW9fc3RzJ107XG5cbi8qKiBMaXN0YSBjYW7DtG5pY2EgZGUgZmVhdHVyZXMg4oCUIHVzYWRhIHBhcmEgdmFsaWRhciBvIHF1ZSBvIGNvbmZpZyBkZWNsYXJhLiAqL1xuY29uc3QgRkVBVFVSRVM6IHJlYWRvbmx5IEFpRmVhdHVyZVtdID0gWyd0b29scycsICdqc29uJywgJ3N0cmVhbWluZyddO1xuXG4vKiogT2JqZXRvIHNpbXBsZXMgKHNlbSBhcnJheS9udWxsKSDigJQgYmFzZSBkb3MgZmlsdHJvcyBkZSBjb25maWcuICovXG5mdW5jdGlvbiBpc1BsYWluT2JqZWN0KHZhbHVlOiB1bmtub3duKTogdmFsdWUgaXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj4ge1xuICByZXR1cm4gdHlwZW9mIHZhbHVlID09PSAnb2JqZWN0JyAmJiB2YWx1ZSAhPT0gbnVsbCAmJiAhQXJyYXkuaXNBcnJheSh2YWx1ZSk7XG59XG5cbi8qKlxuICogTMOqIHVtYSBjaGF2ZSBQUsOTUFJJQSBkZSBgb2JqYCwgaWdub3JhbmRvIHF1YWxxdWVyIGNvaXNhIGhlcmRhZGEgZG8gcHJvdMOzdGlwby5cbiAqXG4gKiBFeGlzdGUgcG9ycXVlIGBvYmpba2V5XWAgc296aW5obyBlbnhlcmdhIGEgY2FkZWlhIGRlIHByb3TDs3RpcG9zOiB1bSBjb25maWdcbiAqIGxpdGVyYWwgY29tIGBfX3Byb3RvX186IHsgY2FwYWJpbGl0aWVzOiB7IG1vZGFsaXRpZXM6IFsndmlzaW9uJ10gfSB9YFxuICogaW5qZXRhcmlhIG1vZGFsaWRhZGUgbnVuY2EgZGVjbGFyYWRhLiBTZW0gY2hhdmUgcHLDs3ByaWEg4oaSIGB1bmRlZmluZWRgLlxuICpcbiAqIE7Do28gYmxpbmRhIGNvbnRyYSBHRVRURVI6IHNlIGEgcHLDs3ByaWEgY2hhdmUgZm9yIHVtIGFjZXNzb3IgcXVlIGxhbsOnYSwgb1xuICogYWNlc3NvIGxhbsOnYSDigJQgcG9yIGRlc2VuaG8gKG8gY2FzbyBzdXBvcnRhZG8gw6kgdmFsb3IgdmluZG8gZGUgSlNPTiwgdmVyXG4gKiBjb250cmF0byBkZSBgZGVjbGFyZWRDYXBhYmlsaXRpZXNgKS4gRW5nb2xpciBhIGV4Y2XDp8OjbyBhcXVpIGVzY29uZGVyaWEgYnVnLlxuICovXG5mdW5jdGlvbiByZWFkT3duKG9iajogUmVjb3JkPHN0cmluZywgdW5rbm93bj4gfCBudWxsLCBrZXk6IHN0cmluZyk6IHVua25vd24ge1xuICBpZiAob2JqID09PSBudWxsIHx8ICFPYmplY3QucHJvdG90eXBlLmhhc093blByb3BlcnR5LmNhbGwob2JqLCBrZXkpKSByZXR1cm4gdW5kZWZpbmVkO1xuICByZXR1cm4gb2JqW2tleV07XG59XG5cbi8qKiBDb252ZXJ0ZSBwYXJhIGFycmF5IFNFTSBoZXJkYXIgYGFueWAgKEFycmF5LmlzQXJyYXkgbnUgYWJyaXJpYSBgYW55W11gKS4gKi9cbmZ1bmN0aW9uIGFzVW5rbm93bkFycmF5KHZhbHVlOiB1bmtub3duKTogdW5rbm93bltdIHtcbiAgcmV0dXJuIEFycmF5LmlzQXJyYXkodmFsdWUpID8gKHZhbHVlIGFzIHVua25vd25bXSkgOiBbXTtcbn1cblxuZnVuY3Rpb24gaXNNb2RhbGl0eSh2YWx1ZTogdW5rbm93bik6IHZhbHVlIGlzIEFpTW9kYWxpdHkge1xuICByZXR1cm4gdHlwZW9mIHZhbHVlID09PSAnc3RyaW5nJyAmJiAoTU9EQUxJVElFUyBhcyByZWFkb25seSBzdHJpbmdbXSkuaW5jbHVkZXModmFsdWUpO1xufVxuXG5mdW5jdGlvbiBpc0ZlYXR1cmUodmFsdWU6IHVua25vd24pOiB2YWx1ZSBpcyBBaUZlYXR1cmUge1xuICByZXR1cm4gdHlwZW9mIHZhbHVlID09PSAnc3RyaW5nJyAmJiAoRkVBVFVSRVMgYXMgcmVhZG9ubHkgc3RyaW5nW10pLmluY2x1ZGVzKHZhbHVlKTtcbn1cblxuLyoqIFLDs3R1bG8gcGFyYSBtZW5zYWdlbnMgZGUgZXJybyAobnVuY2EgbGFuw6dhIGNvbSBsaW5oYSBhdXNlbnRlL2luY29tcGxldGEpLiAqL1xuZnVuY3Rpb24gcHJvdmlkZXJMYWJlbChwcm92aWRlcjogQWlQcm92aWRlclJvdyk6IHN0cmluZyB7XG4gIGNvbnN0IGlkID0gdHlwZW9mIHByb3ZpZGVyPy5pZCA9PT0gJ3N0cmluZycgJiYgcHJvdmlkZXIuaWQgIT09ICcnID8gcHJvdmlkZXIuaWQgOiAnPyc7XG4gIGNvbnN0IG5hbWUgPSB0eXBlb2YgcHJvdmlkZXI/Lm5hbWUgPT09ICdzdHJpbmcnICYmIHByb3ZpZGVyLm5hbWUgIT09ICcnID8gcHJvdmlkZXIubmFtZSA6ICc/JztcbiAgcmV0dXJuIGAke25hbWV9ICgke2lkfSlgO1xufVxuXG4vKipcbiAqIE7DumNsZW8gcXVlIGNhZGEgYHByb3ZpZGVyX3R5cGVgIGdhcmFudGUgUE9SIENPTlNUUlXDh8ODTyAoaXRlbSAxIGRhIHNlbcOibnRpY2EpLlxuICpcbiAqIC0gcHJvdmVkb3JlcyBuYXRpdm9zL2NvbXBhdMOtdmVpcyBmYWxhbSB0ZXh0byArIHRvb2xzL2pzb24vc3RyZWFtaW5nO1xuICogLSBgY3VzdG9tX3dlYmhvb2tgL2BjdXN0b21fYWdlbnRgIHTDqm0gY29udHJhdG8gZGVmaW5pZG8gcG9yIHF1ZW0gY29uZmlndXJhLFxuICogICBlbnTDo28gbmFkYSBhbMOpbSBkZSB0ZXh0byDDqSBwcm9tZXRpZG8gYXF1aTtcbiAqIC0gdGlwbyBkZXNjb25oZWNpZG8gY2FpIG5vIG1lc21vIG3DrW5pbW8gY29uc2VydmFkb3IgKG51bmNhIGludmVudGFyIHJlY3Vyc28pLlxuICpcbiAqIENvbmdlbGFkbyBkZSBwcm9ww7NzaXRvOiBuaW5ndcOpbSBwb2RlIGFtcGxpYXIgYSBnYXJhbnRpYSBtdXRhbmRvIGEgdGFiZWxhIGVtXG4gKiB0ZW1wbyBkZSBleGVjdcOnw6NvIGUgY29udG9ybmFyIGEgcmVncmEgXCJvIGNvbmZpZyBuw6NvIGFtcGxpYSBvIHRpcG9cIi5cbiAqL1xuZXhwb3J0IGNvbnN0IEJBU0VfQ0FQQUJJTElUSUVTOiBSZWNvcmQ8c3RyaW5nLCB7IG1vZGFsaXRpZXM6IEFpTW9kYWxpdHlbXTsgZmVhdHVyZXM6IEFpRmVhdHVyZVtdIH0+ID0ge1xuICBsb3ZhYmxlX2FpOiB7IG1vZGFsaXRpZXM6IFsndGV4dCddLCBmZWF0dXJlczogWyd0b29scycsICdqc29uJywgJ3N0cmVhbWluZyddIH0sXG4gIG9wZW5haV9jb21wYXRpYmxlOiB7IG1vZGFsaXRpZXM6IFsndGV4dCddLCBmZWF0dXJlczogWyd0b29scycsICdqc29uJywgJ3N0cmVhbWluZyddIH0sXG4gIGdvb2dsZV9nZW1pbmk6IHsgbW9kYWxpdGllczogWyd0ZXh0J10sIGZlYXR1cmVzOiBbJ3Rvb2xzJywgJ2pzb24nLCAnc3RyZWFtaW5nJ10gfSxcbiAgY3VzdG9tX3dlYmhvb2s6IHsgbW9kYWxpdGllczogWyd0ZXh0J10sIGZlYXR1cmVzOiBbXSB9LFxuICBjdXN0b21fYWdlbnQ6IHsgbW9kYWxpdGllczogWyd0ZXh0J10sIGZlYXR1cmVzOiBbXSB9LFxufTtcblxuZm9yIChjb25zdCBlbnRyeSBvZiBPYmplY3QudmFsdWVzKEJBU0VfQ0FQQUJJTElUSUVTKSkge1xuICBPYmplY3QuZnJlZXplKGVudHJ5Lm1vZGFsaXRpZXMpO1xuICBPYmplY3QuZnJlZXplKGVudHJ5LmZlYXR1cmVzKTtcbiAgT2JqZWN0LmZyZWV6ZShlbnRyeSk7XG59XG5PYmplY3QuZnJlZXplKEJBU0VfQ0FQQUJJTElUSUVTKTtcblxuLyoqXG4gKiBCYXNlIHVzYWRhIHF1YW5kbyBvIGBwcm92aWRlcl90eXBlYCBuw6NvIGVzdMOhIG5hIHRhYmVsYSAobcOtbmltbyBjb25zZXJ2YWRvcikuXG4gKiBOw6NvIMOpIGV4cG9ydGFkYSBlIGBkZWNsYXJlZENhcGFiaWxpdGllc2Agc2VtcHJlIGNvcGlhIG9zIGFycmF5cywgZW50w6NvIG7Do28gaMOhXG4gKiBjYW1pbmhvIHBhcmEgbXV0w6EtbGEgYSBwYXJ0aXIgZGUgZm9yYS5cbiAqL1xuY29uc3QgVU5LTk9XTl9UWVBFX0JBU0U6IHsgbW9kYWxpdGllczogQWlNb2RhbGl0eVtdOyBmZWF0dXJlczogQWlGZWF0dXJlW10gfSA9IHtcbiAgbW9kYWxpdGllczogWyd0ZXh0J10sXG4gIGZlYXR1cmVzOiBbXSxcbn07XG5cbi8qKlxuICogQ2FwYWNpZGFkZXMgZGVjbGFyYWRhcyBkZSB1bSBwcm92ZWRvciAoaXRlbSAyIGRhIHNlbcOibnRpY2EpLlxuICpcbiAqIFJlZ3JhcyAobyBcIm7Do28gcHJvbWV0ZXIgbyBxdWUgbsOjbyBleGlzdGVcIiBtb3JhIGFxdWkpOlxuICogIChhKSBvIHJlc3VsdGFkbyDDqSBzZW1wcmUgc3ViY29uanVudG8gZGUgYGJhc2Ug4oiqIGRlY2xhcmHDp8OjbyBkbyBjb25maWdgO1xuICogIChiKSBgY29uZmlnLmNhcGFiaWxpdGllcy5tb2RhbGl0aWVzYCBBRElDSU9OQSBtb2RhbGlkYWRlcyBuw6NvLXRleHRvXG4gKiAgICAgICh2aXNpb24vw6F1ZGlvKSDigJQgw6kgbyDDmk5JQ08gY2FtaW5obyBwYXJhIGFudW5jacOhLWxhcywgcG9ycXVlIGEgYmFzZSBuw6NvXG4gKiAgICAgIGFzIHByb21ldGUuICd0ZXh0JyBqw6Egw6kgZ2FyYW50aWRvIGUgbsOjbyDDqSByZWVzY3JpdG8gcGVsbyBjb25maWc7XG4gKiAgKGMpIGBjb25maWcuY2FwYWJpbGl0aWVzLmZlYXR1cmVzYCBhcGVuYXMgRklMVFJBIGEgYmFzZSDigJQgbnVuY2EgYWNyZXNjZW50YVxuICogICAgICB0b29scy9qc29uL3N0cmVhbWluZyBhIHVtIHRpcG8gcXVlIG7Do28gb3MgZ2FyYW50ZTtcbiAqICAoZCkgZW50cmFkYSBpbnbDoWxpZGEgKGNvbmZpZyBudWxsL2FycmF5L3N0cmluZywgdGlwb3MgZXJyYWRvcykg4oaSIHPDsyBhIGJhc2U7XG4gKiAgKGUpIG7Do28gbGFuw6dhIHBhcmEgdmFsb3JlcyB2aW5kb3MgZGUgSlNPTiDigJQgbyBjYXNvIHJlYWwsIHBvcnF1ZSBvIHByb3ZlZG9yXG4gKiAgICAgIGNoZWdhIGRlIGpzb25iIChKU09OLnBhcnNlLCBzZW0gZ2V0dGVycykuIE7Dg08gw6kgYmxpbmRhZ2VtIHVuaXZlcnNhbDpcbiAqICAgICAgc2UgYHByb3ZpZGVyYCBvdSBgY29uZmlnYCB0aXZlcmVtIHVtYSBwcm9wcmllZGFkZSBjb20gZ2V0dGVyIHF1ZSBsYW7Dp2EsXG4gKiAgICAgIG8gYWNlc3NvIGxhbsOnYSAoc2VtIHRyeS9jYXRjaCBkZSBwcm9ww7NzaXRvIOKAlCBlbmdvbGlyIGVzY29uZGVyaWEgYnVnIGRlXG4gKiAgICAgIHF1ZW0gbW9udG91IG8gb2JqZXRvIMOgIG3Do28pLlxuICovXG5leHBvcnQgZnVuY3Rpb24gZGVjbGFyZWRDYXBhYmlsaXRpZXMocHJvdmlkZXI6IEFpUHJvdmlkZXJSb3cpOiBBaUNhcGFiaWxpdGllcyB7XG4gIGNvbnN0IHByb3ZpZGVyVHlwZSA9IHR5cGVvZiBwcm92aWRlcj8ucHJvdmlkZXJfdHlwZSA9PT0gJ3N0cmluZycgPyBwcm92aWRlci5wcm92aWRlcl90eXBlIDogJyc7XG4gIGNvbnN0IGJhc2UgPSBCQVNFX0NBUEFCSUxJVElFU1twcm92aWRlclR5cGVdID8/IFVOS05PV05fVFlQRV9CQVNFO1xuXG4gIC8vIEPDs3BpYXM6IG51bmNhIHZhemFyIGEgcmVmZXLDqm5jaWEgY29uZ2VsYWRhIGRhIGJhc2UgbmVtIG11dGFyIGEgZW50cmFkYS5cbiAgY29uc3QgbW9kYWxpdGllcyA9IFsuLi5iYXNlLm1vZGFsaXRpZXNdO1xuICBjb25zdCBmZWF0dXJlcyA9IFsuLi5iYXNlLmZlYXR1cmVzXTtcbiAgbGV0IGZyb21Db25maWcgPSBmYWxzZTtcblxuICBjb25zdCBjb25maWcgPSBpc1BsYWluT2JqZWN0KHByb3ZpZGVyPy5jb25maWcpID8gcHJvdmlkZXIuY29uZmlnIDogbnVsbDtcbiAgY29uc3QgcmF3Q2FwcyA9IGNvbmZpZyAhPT0gbnVsbCA/IHJlYWRPd24oY29uZmlnLCAnY2FwYWJpbGl0aWVzJykgOiB1bmRlZmluZWQ7XG4gIGNvbnN0IGNhcHMgPSBpc1BsYWluT2JqZWN0KHJhd0NhcHMpID8gcmF3Q2FwcyA6IG51bGw7XG5cbiAgLy8gKGIpIG1vZGFsaWRhZGVzIGRvIGNvbmZpZzogc8OzIEFESUNJT05BTSBuw6NvLXRleHRvIChkZWR1cCkuXG4gIGlmIChjYXBzICE9PSBudWxsKSB7XG4gICAgZm9yIChjb25zdCBpdGVtIG9mIGFzVW5rbm93bkFycmF5KHJlYWRPd24oY2FwcywgJ21vZGFsaXRpZXMnKSkpIHtcbiAgICAgIGlmIChpc01vZGFsaXR5KGl0ZW0pICYmIGl0ZW0gIT09ICd0ZXh0JyAmJiAhbW9kYWxpdGllcy5pbmNsdWRlcyhpdGVtKSkge1xuICAgICAgICBtb2RhbGl0aWVzLnB1c2goaXRlbSk7XG4gICAgICAgIGZyb21Db25maWcgPSB0cnVlO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8vIChjKSBmZWF0dXJlcyBkbyBjb25maWc6IGludGVyc2XDp8OjbyBjb20gYSBiYXNlIChjb25maWcgbsOjbyBjcmlhIGdhcmFudGlhKS5cbiAgY29uc3QgcmF3RmVhdHVyZXMgPSBjYXBzICE9PSBudWxsID8gcmVhZE93bihjYXBzLCAnZmVhdHVyZXMnKSA6IHVuZGVmaW5lZDtcbiAgaWYgKEFycmF5LmlzQXJyYXkocmF3RmVhdHVyZXMpKSB7XG4gICAgY29uc3QgZGVjbGFyZWQgPSBhc1Vua25vd25BcnJheShyYXdGZWF0dXJlcykuZmlsdGVyKGlzRmVhdHVyZSk7XG4gICAgY29uc3QgbmFycm93ZWQgPSBmZWF0dXJlcy5maWx0ZXIoKGZlYXR1cmUpID0+IGRlY2xhcmVkLmluY2x1ZGVzKGZlYXR1cmUpKTtcbiAgICBpZiAobmFycm93ZWQubGVuZ3RoICE9PSBmZWF0dXJlcy5sZW5ndGgpIGZyb21Db25maWcgPSB0cnVlO1xuICAgIGZlYXR1cmVzLmxlbmd0aCA9IDA7XG4gICAgZmVhdHVyZXMucHVzaCguLi5uYXJyb3dlZCk7XG4gIH1cblxuICAvLyAoMykgbGltaXRlczogU09NRU5URSBkZSBjb25maWcubGltaXRzLCBwb3NpdGl2b3MgZSBmaW5pdG9zLiBOYWRhIGludmVudGFkby5cbiAgY29uc3QgbGltaXRzOiBBaUNhcGFiaWxpdGllc1snbGltaXRzJ10gPSB7fTtcbiAgY29uc3QgcmF3TGltaXRzVmFsdWUgPSBjb25maWcgIT09IG51bGwgPyByZWFkT3duKGNvbmZpZywgJ2xpbWl0cycpIDogdW5kZWZpbmVkO1xuICBjb25zdCByYXdMaW1pdHMgPSBpc1BsYWluT2JqZWN0KHJhd0xpbWl0c1ZhbHVlKSA/IHJhd0xpbWl0c1ZhbHVlIDogbnVsbDtcbiAgaWYgKHJhd0xpbWl0cyAhPT0gbnVsbCkge1xuICAgIGNvbnN0IGxpbWl0S2V5cyA9IFsnbWF4X2lucHV0X3Rva2VucycsICdtYXhfb3V0cHV0X3Rva2VucycsICdtYXhfYXVkaW9fc2Vjb25kcyddIGFzIGNvbnN0O1xuICAgIGZvciAoY29uc3Qga2V5IG9mIGxpbWl0S2V5cykge1xuICAgICAgY29uc3QgdmFsdWUgPSByZWFkT3duKHJhd0xpbWl0cywga2V5KTtcbiAgICAgIGlmICh0eXBlb2YgdmFsdWUgPT09ICdudW1iZXInICYmIE51bWJlci5pc0Zpbml0ZSh2YWx1ZSkgJiYgdmFsdWUgPiAwKSB7XG4gICAgICAgIGxpbWl0c1trZXldID0gdmFsdWU7XG4gICAgICAgIGZyb21Db25maWcgPSB0cnVlO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8vIGBzb3VyY2VgIHPDsyDDqSAndHlwZScgcXVhbmRvIFRPREEgYSBnYXJhbnRpYSAobW9kYWxpZGFkZXMsIGZlYXR1cmVzIGVcbiAgLy8gbGltaXRlcykgdmVtIGRvIHRpcG87IHF1YWxxdWVyIGNvaXNhIGRlY2xhcmFkYSBwZWxvIGNvbmZpZyBtYXJjYSAnY29uZmlnJy5cbiAgcmV0dXJuIHsgbW9kYWxpdGllcywgZmVhdHVyZXMsIGxpbWl0cywgc291cmNlOiBmcm9tQ29uZmlnID8gJ2NvbmZpZycgOiAndHlwZScgfTtcbn1cblxuLyoqIE8gcXVlIG8gcGVkaWRvIGV4aWdlIGRvIHByb3ZlZG9yICh0b2RvcyBvcyBjYW1wb3Mgb3BjaW9uYWlzKS4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgQWlDYXBhYmlsaXR5TmVlZCB7XG4gIG1vZGFsaXR5PzogQWlNb2RhbGl0eTtcbiAgZmVhdHVyZXM/OiBBaUZlYXR1cmVbXTtcbiAgaW5wdXRUb2tlbnM/OiBudW1iZXI7XG4gIG91dHB1dFRva2Vucz86IG51bWJlcjtcbiAgYXVkaW9TZWNvbmRzPzogbnVtYmVyO1xufVxuXG4vKipcbiAqIEdhcmFudGUgcXVlIG8gcGVkaWRvIMOpIGNvYmVydG8gcGVsYXMgY2FwYWNpZGFkZXMgZGVjbGFyYWRhcyAoaXRlbSA0KSBlXG4gKiBkZXZvbHZlIGFzIGNhcGFjaWRhZGVzIHF1YW5kbyBwYXNzYS5cbiAqXG4gKiBEaWZlcmVudGUgZGUgYGRlY2xhcmVkQ2FwYWJpbGl0aWVzYCwgYXF1aSBMQU7Dh0FSIMOpIG8gb2JqZXRpdm86IHVtIHBlZGlkbyBxdWVcbiAqIG8gcHJvdmVkb3IgbsOjbyBjb2JyZSBwcmVjaXNhIGZhbGhhciBBTlRFUyBkbyBkaXNwYXRjaCAoNDAwKSwgZW0gdmV6IGRlIHZpcmFyXG4gKiByZXNwb3N0YSB2YXppYSBvdSDigJQgcGlvciDigJQgdHJvY2Egc2lsZW5jaW9zYSBkZSBmb3JuZWNlZG9yLlxuICovXG5leHBvcnQgZnVuY3Rpb24gYXNzZXJ0Q2FwYWJpbGl0aWVzKHByb3ZpZGVyOiBBaVByb3ZpZGVyUm93LCBuZWVkOiBBaUNhcGFiaWxpdHlOZWVkKTogQWlDYXBhYmlsaXRpZXMge1xuICBjb25zdCBjYXBzID0gZGVjbGFyZWRDYXBhYmlsaXRpZXMocHJvdmlkZXIpO1xuICBjb25zdCBsYWJlbCA9IHByb3ZpZGVyTGFiZWwocHJvdmlkZXIpO1xuXG4gIGlmIChuZWVkPy5tb2RhbGl0eSAhPT0gdW5kZWZpbmVkICYmICFjYXBzLm1vZGFsaXRpZXMuaW5jbHVkZXMobmVlZC5tb2RhbGl0eSkpIHtcbiAgICB0aHJvdyBuZXcgQWlDYXBhYmlsaXR5RXJyb3IoXG4gICAgICAnVU5TVVBQT1JURURfTU9EQUxJVFknLFxuICAgICAgYFByb3ZlZG9yICR7bGFiZWx9IG7Do28gZGVjbGFyYSBhIG1vZGFsaWRhZGUgXCIke25lZWQubW9kYWxpdHl9XCIuYCxcbiAgICApO1xuICB9XG5cbiAgZm9yIChjb25zdCBmZWF0dXJlIG9mIGFzVW5rbm93bkFycmF5KG5lZWQ/LmZlYXR1cmVzKSkge1xuICAgIGlmICghaXNGZWF0dXJlKGZlYXR1cmUpIHx8ICFjYXBzLmZlYXR1cmVzLmluY2x1ZGVzKGZlYXR1cmUpKSB7XG4gICAgICB0aHJvdyBuZXcgQWlDYXBhYmlsaXR5RXJyb3IoXG4gICAgICAgICdVTlNVUFBPUlRFRF9GRUFUVVJFJyxcbiAgICAgICAgYFByb3ZlZG9yICR7bGFiZWx9IG7Do28gZGVjbGFyYSBvIHJlY3Vyc28gXCIke1N0cmluZyhmZWF0dXJlKX1cIi5gLFxuICAgICAgKTtcbiAgICB9XG4gIH1cblxuICBjb25zdCBsaW1pdENoZWNrczogQXJyYXk8e1xuICAgIGtleTogJ21heF9pbnB1dF90b2tlbnMnIHwgJ21heF9vdXRwdXRfdG9rZW5zJyB8ICdtYXhfYXVkaW9fc2Vjb25kcyc7XG4gICAgcmVxdWVzdGVkOiBudW1iZXIgfCB1bmRlZmluZWQ7XG4gIH0+ID0gW1xuICAgIHsga2V5OiAnbWF4X2lucHV0X3Rva2VucycsIHJlcXVlc3RlZDogbmVlZD8uaW5wdXRUb2tlbnMgfSxcbiAgICB7IGtleTogJ21heF9vdXRwdXRfdG9rZW5zJywgcmVxdWVzdGVkOiBuZWVkPy5vdXRwdXRUb2tlbnMgfSxcbiAgICB7IGtleTogJ21heF9hdWRpb19zZWNvbmRzJywgcmVxdWVzdGVkOiBuZWVkPy5hdWRpb1NlY29uZHMgfSxcbiAgXTtcblxuICBmb3IgKGNvbnN0IGNoZWNrIG9mIGxpbWl0Q2hlY2tzKSB7XG4gICAgY29uc3QgcmVxdWVzdGVkID0gY2hlY2sucmVxdWVzdGVkO1xuICAgIC8vIFPDsyBuw7ptZXJvIGZpbml0byBlIHBvc2l0aXZvIMOpIFwiZXhpZ8OqbmNpYVwiOyBlbnRyYWRhIGludsOhbGlkYSBuw6NvIHZpcmEgcGVkaWRvLlxuICAgIGlmICh0eXBlb2YgcmVxdWVzdGVkICE9PSAnbnVtYmVyJyB8fCAhTnVtYmVyLmlzRmluaXRlKHJlcXVlc3RlZCkgfHwgcmVxdWVzdGVkIDw9IDApIGNvbnRpbnVlO1xuXG4gICAgY29uc3QgZGVjbGFyZWQgPSBjYXBzLmxpbWl0c1tjaGVjay5rZXldO1xuICAgIC8vIEF1c8OqbmNpYSBkZSBkZWNsYXJhw6fDo28gTsODTyDDqSBwZXJtaXNzw6NvOiBleGlnaXIgbGltaXRlIHNlbSBkZWNsYXJhw6fDo28gZmFsaGEuXG4gICAgaWYgKGRlY2xhcmVkID09PSB1bmRlZmluZWQpIHtcbiAgICAgIHRocm93IG5ldyBBaUNhcGFiaWxpdHlFcnJvcihcbiAgICAgICAgJ1VOREVDTEFSRURfTElNSVQnLFxuICAgICAgICBgUHJvdmVkb3IgJHtsYWJlbH0gbsOjbyBkZWNsYXJhICR7Y2hlY2sua2V5fSwgZXhpZ2lkbyBwZWxvIHBlZGlkby5gLFxuICAgICAgKTtcbiAgICB9XG4gICAgaWYgKHJlcXVlc3RlZCA+IGRlY2xhcmVkKSB7XG4gICAgICB0aHJvdyBuZXcgQWlDYXBhYmlsaXR5RXJyb3IoXG4gICAgICAgICdMSU1JVF9FWENFRURFRCcsXG4gICAgICAgIGBQcm92ZWRvciAke2xhYmVsfTogcGVkaWRvIGRlICR7Y2hlY2sua2V5fT0ke3JlcXVlc3RlZH0gYWNpbWEgZG8gbGltaXRlIGRlY2xhcmFkbyAke2RlY2xhcmVkfS5gLFxuICAgICAgKTtcbiAgICB9XG4gIH1cblxuICByZXR1cm4gY2Fwcztcbn1cbiJdLCJuYW1lcyI6W10sIm1hcHBpbmdzIjoiQUFBQTs7Ozs7Ozs7Ozs7Ozs7Ozs7Q0FpQkMsR0FpQkQ7Ozs7Q0FJQyxHQUNELE9BQU8sTUFBTSwwQkFBMEI7RUFDNUIsS0FBNEI7RUFFckMsWUFBWSxJQUEyQixFQUFFLE9BQWUsQ0FBRTtJQUN4RCxLQUFLLENBQUM7SUFDTixJQUFJLENBQUMsSUFBSSxHQUFHO0lBQ1osSUFBSSxDQUFDLElBQUksR0FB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
// denoCacheMetadata=6858488309411580502,17805617087158484353