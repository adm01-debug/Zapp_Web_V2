import React, { useEffect, useState, useMemo, useCallback, useRef, useSyncExternalStore } from 'react';
import {
  X, Check, Copy, ChevronLeft, ChevronRight, FileText, BarChart3, Image, Video, Music, Send, History, RotateCcw,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { TalkXTemplateTestDialog } from './TalkXTemplateTestDialog';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { PrimaryButton, GhostButton, Pill } from '@/components/dashboard/overview/DashboardCard';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { useTalkXTemplates, type TalkXTemplate, type TemplateInput, type TemplateVariant, type TemplateVariantInput } from '@/hooks/integrations/useTalkXTemplates';
import { TalkXInteractiveEditor } from './TalkXInteractiveEditor';
import { hydrateTalkxInteractive, validateTalkxInteractive, type TalkxInteractive } from './talkxInteractive';
import { TalkXQueryBoundary } from './kit/states';
import {
  useTalkXTemplateLibraryStats,
  useTalkXTemplateStats,
  pointsDelta,
  TALKX_TEMPLATE_STATS_PERIODS,
  TALKX_STATS_MIN_BASE,
} from '@/hooks/integrations/useTalkXTemplateStats';
import { TalkXMessageEditor, type TalkXMessageEditorHandle } from './TalkXMessageEditor';
import { TalkXMessagePreview } from './TalkXMessagePreview';
// X095 — envio de arquivo no lugar do campo de URL. Mesmo componente e mesmo
// modulo de upload que o wizard (X129) ja usa em TalkXCampaignWizard.tsx:726.
import { TalkXMediaDropzone } from './TalkXMediaDropzone';
import { talkxMediaObjectPathFromUrl, type TalkxMediaValue } from './useTalkXMediaUpload';
import { useTalkX } from '@/hooks/integrations/useTalkX';
import { KpiCard } from './kit/kpi';
import { PRESETS_DO_PRODUTO } from './kit/dialogPresets';
import { useTalkXConfirm } from './kit/useTalkXConfirm';
import { TalkXTemplateApprovalControl } from './TalkXTemplateApprovalControl';
import {
  IconTile, RailCard, TalkXSkeletonRows, TEMPLATE_CATEGORIES, TEMPLATE_STATUS,
  VARIABLE_KEYS, personalizePreview, fmtInt,
} from './talkxShared';

/**
 * X193 — o corte de largura do painel do editor é o mesmo `xl` do Tailwind
 * (1280 px), lido pelo `matchMedia` (sem `setState` em efeito). Abaixo dele o
 * rail não cabe ao lado do editor e o painel vem pela gaveta.
 */
const CONSULTA_PAINEL_LARGO = '(min-width: 1280px)';

function assinarPainelLargo(aoMudar: () => void) {
  if (typeof window.matchMedia !== 'function') return () => {};
  const media = window.matchMedia(CONSULTA_PAINEL_LARGO);
  media.addEventListener('change', aoMudar);
  return () => media.removeEventListener('change', aoMudar);
}

function painelLargo() {
  return typeof window.matchMedia !== 'function' || window.matchMedia(CONSULTA_PAINEL_LARGO).matches;
}

function usePainelLargo() {
  return useSyncExternalStore(assinarPainelLargo, painelLargo, () => true);
}

interface Props {
  templates: TalkXTemplate[];
  isLoading: boolean;
  /**
   * X047 — estado da consulta de templates do PAI (a mesma que alimenta a biblioteca):
   * com ela quebrada a biblioteca lateral mostra o erro com "Tentar novamente", nunca o vazio.
   * O estado vem do pai de propósito: erro de uma chamada interna do hook não derruba uma
   * biblioteca já carregada.
   */
  isError?: boolean;
  error?: Error | null;
  onRetry?: () => void;
  editing: TalkXTemplate | null;
  /** X094 — sub-aba aberta pelo endereço: Conteúdo (padrão), Variações A/B ou Histórico. */
  initialTtab?: 'conteudo' | 'ab' | 'historico';
  /** X094 — avisa o pai quando a biblioteca lateral troca o template ativo (o endereço acompanha). */
  onActiveTemplateChange?: (templateId: string) => void;
  onClose: () => void;
  /** X091 — clique do widget "Em andamento" abre o monitor da campanha. */
  onOpenMonitor?: (campaignId: string) => void;
  /** X090 — troca de status pela RPC (aprovador guardado no banco). */
  onApprovalStatus?: (templateId: string, status: 'draft' | 'review' | 'approved', reason: string | null) => void;
}

export function TalkXTemplateEditor({
  templates, isLoading, isError = false, error = null, onRetry, editing, initialTtab = 'conteudo',
  onActiveTemplateChange, onClose, onOpenMonitor, onApprovalStatus,
}: Props) {
  const {
    createTemplate, updateTemplate, duplicateTemplate, fetchVersionHistory, fetchVariants,
    saveVariant, deleteVariant, saveVariantsBatch, countVariantRecipients,
  } = useTalkXTemplates();
  const messageEditorRef = useRef<TalkXMessageEditorHandle>(null);
  const { confirmar, dialogo } = useTalkXConfirm();

  // Inicializa campos do template sendo editado
  const [eName, setEName] = useState(editing?.name ?? '');
  const [eDesc, setEDesc] = useState(editing?.description ?? '');
  const [eCat, setECat] = useState(editing?.category ?? 'geral');
  const [eContent, setEContent] = useState(editing?.content ?? '');
  const [eMediaUrl, setEMediaUrl] = useState(editing?.media_url ?? '');
  const [eMediaType, setEMediaType] = useState(editing?.media_type ?? '');
  const [eHasMedia, setEHasMedia] = useState(!!editing?.media_url);
  // X095 — o dropzone e CONTROLADO pelos mesmos `eMediaUrl`/`eMediaType` que o
  // editor ja persistia. Os outros 4 campos de `TalkxMediaValue`
  // (`media_file_name`, `media_size_bytes`, `media_width`, `media_height`) ficam
  // nulos aqui porque a camada de persistencia do template nao os carrega: nem
  // `TemplateInput` nem a RPC de versao (`p_media_*`) tem esses parametros. As
  // colunas existem em `talkx_templates`, entao gravar tambem os 4 e uma melhoria
  // separada, que exige mudar a assinatura da RPC de snapshot (DDL).
  const mediaValue = useMemo<TalkxMediaValue | null>(() => {
    if (!eHasMedia || !eMediaUrl) return null;
    return {
      media_url: eMediaUrl,
      media_type: eMediaType ? (eMediaType as TalkxMediaValue['media_type']) : null,
      media_file_name: null,
      media_size_bytes: null,
      media_width: null,
      media_height: null,
    };
  }, [eHasMedia, eMediaUrl, eMediaType]);

  const handleMediaChange = useCallback((next: TalkxMediaValue | null) => {
    setEMediaUrl(next?.media_url ?? '');
    setEMediaType(next?.media_type ?? '');
  }, []);
  const [eStatus, setEStatus] = useState<'draft' | 'review' | 'approved'>(editing?.status ?? 'approved');
  const [eTags, setETags] = useState<string[]>(editing?.tags ?? []);
  const [eTagInput, setETagInput] = useState('');
  const [eCustomVars, setECustomVars] = useState<string[]>(editing?.custom_variables ?? []);
  const [eCustomVarInput, setECustomVarInput] = useState('');
  // X098 — nota da versão: o backend já a gravava (updateTemplate -> RPC de snapshot
  // com `p_note`) e o histórico já devolvia, mas nenhuma tela pedia nem mostrava.
  const [eVersionNote, setEVersionNote] = useState('');
  // E47: test sheet — a janela é a MESMA do cartão/lista (`TalkXTemplateTestDialog`),
  // que escolhe a conexão (o `talkx-send` exige `connectionId`).
  const [showTest, setShowTest] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(editing?.id ?? null);
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState<string | null>(editing?.updated_at ?? null);
  const [versions, setVersions] = useState<Array<{
    id: string; template_id: string; version_number: number; name: string; description: string | null; content: string;
    category: string; status: string; media_url: string|null; media_type: string|null;
    tags: string[]; custom_variables: string[]; created_at: string; note: string | null;
  }>>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  // Sub-aba que o ENDEREÇO pediu: ela segue aberta quando a biblioteca lateral troca de
  // template (o endereço preserva o `ttab`). Abrir/fechar à mão fora dela é transitório.
  const [ttabDoEndereco, setTtabDoEndereco] = useState(initialTtab);
  const [showVersions, setShowVersions] = useState(initialTtab === 'historico');
  const [variants, setVariants] = useState<TemplateVariant[]>([]);
  const [showVariants, setShowVariants] = useState(initialTtab === 'ab');
  const [savingVariant, setSavingVariant] = useState(false);
  // R2-MOD-024: respostas atrasadas não podem contaminar o template seguinte.
  // `activeTemplateIdRef` guarda o template REALMENTE ativo agora (independe do
  // render que criou o handler assíncrono); `versionsTemplateIdRef` diz de qual
  // template é o histórico exibido. Toda resposta ou mutação só vale se a origem
  // bater com o template ativo.
  const activeTemplateIdRef = useRef<string | null>(editing?.id ?? null);
  const versionsTemplateIdRef = useRef<string | null>(null);
  const [libSearch, setLibSearch] = useState('');
  const [libCat, setLibCat] = useState('all');
  // X193: abaixo de 1280 px (xl) o painel direito não cabe ao lado do editor e
  // passa a ser gaveta, aberta pelo botão do cabeçalho (mesmo corte do CSS).
  const larguraLarga = usePainelLargo();
  const [painelAberto, setPainelAberto] = useState(false);

  // Fonte única de troca: invalida callbacks antigos no mesmo tick, antes do render.
  const activateTemplate = (templateId: string) => {
    activeTemplateIdRef.current = templateId;
    setActiveTemplateId(templateId);
    onActiveTemplateChange?.(templateId);
  };

  // Template ativo derivado de activeTemplateId (pode diferir de editing apos carga da biblioteca)
  const activeTemplate = templates.find((t) => t.id === activeTemplateId) ?? editing;

  // X091 — KPIs das telas 04 e 05 nas RPCs de métricas (X086). A faixa do topo usa
  // os números da biblioteca; o card "Desempenho deste template" segue o template
  // ATIVO (não a prop `editing`) e o período escolhido (7/30/90 dias).
  const { stats: libStats } = useTalkXTemplateLibraryStats(30, 3);
  const [statsDias, setStatsDias] = useState(30);
  const { stats: templateStats } = useTalkXTemplateStats(activeTemplateId, statsDias);
  // X096: botoes/enquete do template (coluna `interactive` de talkx_templates).
  const [eInteractive, setEInteractive] = useState<TalkxInteractive | null>(() => hydrateTalkxInteractive(editing?.interactive));

  // X091 — widget "Em andamento" do cabeçalho: a campanha em envio MAIS RECENTE
  // (`status='sending'`, por `started_at`). Sem campanha em envio ele não aparece.
  const { campaigns } = useTalkX();
  const sendingCampaign = campaigns
    .filter((c) => c.status === 'sending')
    .sort((a, b) => new Date(b.started_at ?? b.created_at).getTime() - new Date(a.started_at ?? a.created_at).getTime())[0] ?? null;
  const horaInicio = sendingCampaign
    ? new Date(sendingCampaign.started_at ?? sendingCampaign.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : '';

  const fmtPct1 = (n: number | null | undefined) =>
    (n == null ? null : `${n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);
  const fmtDelta1 = (n: number) => Math.abs(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  /** Variação em pontos percentuais — nula abaixo da base mínima (A9) nos dois períodos. */
  const pp = (cur: number | null | undefined, prev: number | null | undefined, invertida = false) => {
    const delta = pointsDelta(cur, prev, templateStats?.sent, templateStats?.previous?.sent);
    if (delta == null) return null;
    const bom = invertida ? delta <= 0 : delta >= 0;
    return { text: `${delta >= 0 ? '↑' : '↓'} ${fmtDelta1(delta)} p.p.`, tone: bom ? 'text-success' : 'text-destructive' };
  };
  const enviosDelta = (() => {
    const cur = templateStats?.sent;
    const prev = templateStats?.previous?.sent;
    if (cur == null || prev == null || prev < TALKX_STATS_MIN_BASE || cur < TALKX_STATS_MIN_BASE) return null;
    const variacao = ((cur - prev) / prev) * 100;
    return { text: `${variacao >= 0 ? '↑' : '↓'} ${fmtDelta1(variacao)}%`, tone: variacao >= 0 ? 'text-success' : 'text-destructive' };
  })();
  const perfTiles = [
    { label: 'Envios', value: templateStats?.sent == null ? null : fmtInt(templateStats.sent), delta: enviosDelta, hint: 'Mensagens enviadas com o template no período' },
    { label: 'Taxa de resposta', value: fmtPct1(templateStats?.reply_rate_pct), delta: pp(templateStats?.reply_rate_pct, templateStats?.previous?.reply_rate_pct), hint: 'Destinatários que responderam ÷ enviados no período' },
    { label: 'Taxa de conversão', value: fmtPct1(templateStats?.conversion_rate_pct), delta: pp(templateStats?.conversion_rate_pct, templateStats?.previous?.conversion_rate_pct), hint: 'Conversões das campanhas do template ÷ enviados no período' },
    { label: 'Taxa de rejeição', value: fmtPct1(templateStats?.rejection_rate_pct), delta: pp(templateStats?.rejection_rate_pct, templateStats?.previous?.rejection_rate_pct, true), hint: 'Pedidos de saída (opt-out) de campanhas do template ÷ enviados. Falha de envio não é rejeição.' },
  ];

  // Dirty-check: qualquer campo alterado em relação ao original
  const isDirty = activeTemplate
    ? eName !== activeTemplate.name
      || eDesc !== (activeTemplate.description ?? '')
      || eCat !== activeTemplate.category
      || eContent !== activeTemplate.content
      || eStatus !== activeTemplate.status
      || JSON.stringify(eTags) !== JSON.stringify(activeTemplate.tags ?? [])
      || eHasMedia !== !!activeTemplate.media_url
      || eMediaUrl !== (activeTemplate.media_url ?? '')
      || eMediaType !== (activeTemplate.media_type ?? '')
      || JSON.stringify(eCustomVars) !== JSON.stringify(activeTemplate.custom_variables ?? [])
      || JSON.stringify(eInteractive) !== JSON.stringify(hydrateTalkxInteractive(activeTemplate.interactive))
    : eName.trim().length > 0 || eContent.trim().length > 0;

  // X098 — "proteção de alterações": o editor já confirmava a troca de template,
  // mas fechar/recarregar a aba perdia tudo em silêncio. O aviso nativo do
  // navegador só aparece com alteração pendente.
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const save = async () => {
    if (saving) return;
    if (!eName.trim() || !eContent.trim()) return;
    // X095: a midia pode vir de upload (referencia nua `talkx-media/<caminho>`,
    // que o envio assina em X062/process-recipient.ts:90-110) ou do caminho
    // secundario "Usar link" (`https://`). Antes so `https://` passava, o que
    // recusaria todo arquivo enviado pelo dropzone.
    if (eHasMedia && !/^https:\/\//i.test(eMediaUrl) && talkxMediaObjectPathFromUrl(eMediaUrl) === null) {
      toast.error('Envie um arquivo ou informe uma URL de mídia HTTPS válida.');
      return;
    }
    const interactiveValidation = validateTalkxInteractive(eInteractive);
    if (!interactiveValidation.ok) {
      toast.error(interactiveValidation.errors[0] ?? 'Revise os botoes/enquete do template.');
      return;
    }
    setSaving(true);
    const payload: TemplateInput = {
      name: eName, description: eDesc || null, category: eCat, content: eContent,
      media_url: eHasMedia ? eMediaUrl : null,
      media_type: eHasMedia && eMediaType ? eMediaType : null,
      tags: eTags, status: eStatus,
      custom_variables: eCustomVars,
      interactive: (eInteractive ?? null) as TemplateInput['interactive'],
    };
    try {
      if (activeTemplateId) {
        if (!expectedUpdatedAt) throw new Error('Versão do template indisponível; reabra o editor');
        await updateTemplate.mutateAsync({ id: activeTemplateId, expectedUpdatedAt, ...payload, note: eVersionNote.trim() || null });
      }
      else await createTemplate.mutateAsync(payload);
      onClose();
    } catch (e) {
      console.error('Falha ao salvar template', e);
    } finally { setSaving(false); }
  };

  const loadTemplate = async (t: TalkXTemplate) => {
    setVersions([]); setShowVersions(false);
    if (isDirty && !(await confirmar(PRESETS_DO_PRODUTO.descartarAlteracoes))) return;
    // A sub-aba pedida pelo endereço segue aberta na troca (o endereço mantém o `ttab`):
    // variantes/versões passam a ser as do novo template.
    const manterVariacoes = ttabDoEndereco === 'ab' && showVariants;
    const manterHistorico = ttabDoEndereco === 'historico' && showVersions;
    // A ref muda antes do estado para fechar a janela entre o clique e o efeito.
    activateTemplate(t.id);
    versionsTemplateIdRef.current = null;
    // R2-MOD-024: trocar de template zera o loading do historico. Sem isto, uma
    // resposta pendente de A descartada na troca para B prendia `loadingVersions`.
    setLoadingVersions(false);
    setSavingVariant(false);
    setVariants([]); setShowVariants(manterVariacoes);
    setExpectedUpdatedAt(t.updated_at);
    setVersions([]); setShowVersions(manterHistorico);
    setEName(t.name); setEDesc(t.description ?? ''); setECat(t.category);
    setEContent(t.content); setEMediaUrl(t.media_url ?? ''); setEMediaType(t.media_type ?? '');
    setEHasMedia(!!t.media_url); setEStatus(t.status); setETags(t.tags ?? []); setECustomVars(t.custom_variables ?? []);
    setEInteractive(hydrateTalkxInteractive(t.interactive));
    if (manterVariacoes) void loadVariants(t.id);
    if (manterHistorico) void fetchVersions(t.id);
  };

  // V26 — variáveis conhecidas do editor: as built-in + as personalizadas deste template.
  const knownTemplateVariables = useMemo(
    () => [...VARIABLE_KEYS, ...eCustomVars.map((variable) => `{{${variable}}}`)],
    [eCustomVars],
  );

  /** Insere markup na posicao do cursor (painéis de variaveis fora do editor). */
  const insertAtCursor = (text: string) => messageEditorRef.current?.insertAtCursor(text);


  // V26 — variáveis conhecidas do editor: as built-in + as personalizadas deste template.
  const isActiveOrigin = (templateId: string | null | undefined) =>
    !!templateId && templateId === activeTemplateIdRef.current;

  /** E46: usa hook para buscar historico de versoes; descarta resposta atrasada de outro template */
  const fetchVersions = async (templateId: string) => {
    setLoadingVersions(true);
    try {
      const data = await fetchVersionHistory(templateId);
      if (!isActiveOrigin(templateId)) return;
      versionsTemplateIdRef.current = templateId;
      setVersions(data);
    } finally {
      // R2-MOD-024: so o request do template ATIVO pode zerar o loading. A resposta
      // descartada de A (que chega depois da troca para B) nao pode alterar o painel
      // atual nem deixar `loadingVersions` preso; a propria troca ja zera o flag.
      if (isActiveOrigin(templateId)) setLoadingVersions(false);
    }
  };

  /** R2-MOD-024: carrega variantes do template dado, ignorando resposta que chegue depois da troca. */
  const loadVariants = async (templateId: string) => {
    const vs = await fetchVariants(templateId);
    if (!isActiveOrigin(templateId)) return;
    setVariants(vs);
  };

  // X094 — editor aberto pelo endereço em `ttab=ab|historico`: busca o que a sub-aba mostra, uma
  // única vez, para o template inicial. As funções de busca mudam de identidade a cada render;
  // a ref guarda a versão atual sem reabrir o efeito.
  const buscasRef = useRef({ variantes: loadVariants, versoes: fetchVersions });
  useEffect(() => { buscasRef.current = { variantes: loadVariants, versoes: fetchVersions }; });
  const ttabInicialRef = useRef<typeof initialTtab | null>(initialTtab);
  const editingId = editing?.id ?? null;
  useEffect(() => {
    const ttab = ttabInicialRef.current;
    ttabInicialRef.current = null;
    if (!ttab || !editingId) return;
    if (ttab === 'ab') void buscasRef.current.variantes(editingId);
    if (ttab === 'historico') void buscasRef.current.versoes(editingId);
  }, [editingId]);

  /** Distribui 100% entre as variantes, dando o resto da divisao as primeiras. */
  const rebalancearPesos = (lista: TemplateVariant[]): TemplateVariant[] => {
    const base = Math.floor(100 / Math.max(lista.length, 1));
    const resto = 100 - base * lista.length;
    return lista.map((variante, index) => ({ ...variante, weight: base + (index < resto ? 1 : 0) }));
  };

  /**
   * X085: grava o conjunto inteiro numa transacao. A soma dos pesos e a contagem de
   * variantes sao validadas aqui porque a RPC recusa conjunto que nao soma 100 — o
   * aviso aparece na hora em que o agente mexe no peso, nao num erro cru depois.
   */
  const salvarConjunto = async (
    templateId: string,
    proximas: TemplateVariant[],
    novo?: TemplateVariantInput,
  ): Promise<boolean> => {
    setSavingVariant(true);
    try {
      const payload: TemplateVariantInput[] = [
        ...proximas.map((variante) => ({
          id: variante.id,
          label: variante.label,
          content: variante.content,
          media_url: variante.media_url,
          media_type: variante.media_type,
          weight: variante.weight,
        })),
        ...(novo ? [novo] : []),
      ];
      if (payload.length <= 1 && variants.length <= 1) {
        // Primeiro passo do teste (criar ou editar a unica variante). Quando o conjunto
        // encolhe de 2 para 1, vai ao lote: apagar a outra e levar esta a 100% em
        // chamadas separadas quebra a soma dos pesos no meio.
        for (const item of payload) {
          await saveVariant(templateId, { template_id: templateId, ...item });
        }
      } else {
        await saveVariantsBatch(templateId, payload);
      }
      if (!isActiveOrigin(templateId)) return false;
      await loadVariants(templateId);
      return true;
    } catch (error) {
      if (isActiveOrigin(templateId)) {
        toast.error(error instanceof Error ? error.message : 'Nao foi possivel salvar as variantes.');
      }
      return false;
    } finally {
      if (isActiveOrigin(templateId)) setSavingVariant(false);
    }
  };

  const removeVariant = async (variant: TemplateVariant) => {
    const templateId = variant.template_id;
    if (!isActiveOrigin(templateId)) return;

    const recipientCount = await countVariantRecipients(variant.id);
    if (!isActiveOrigin(templateId)) return;
    if (recipientCount > 0) {
      const confirmado = await confirmar({
        ...PRESETS_DO_PRODUTO.excluirVariante,
        details: [{ label: 'Envios', value: fmtInt(recipientCount) }],
      });
      if (!confirmado) return;
      if (!isActiveOrigin(templateId)) return;
    }

    const restantes = rebalancearPesos(variants.filter((item) => item.id !== variant.id));
    const soRemoverEsta = restantes.length === 0 || restantes.some((item) => item.template_id !== templateId);
    if (soRemoverEsta) {
      await deleteVariant(variant.id);
      if (!isActiveOrigin(templateId)) return;
    } else if (!(await salvarConjunto(templateId, restantes))) {
      return;
    }
    if (!isActiveOrigin(templateId)) return;
    setVariants(restantes);
  };

  const saveActiveVariant = async (variant: TemplateVariant) => {
    const templateId = variant.template_id;
    if (!isActiveOrigin(templateId)) return;
    // O conjunto em tela ja carrega a alteracao; salvar so a variante mexida deixaria
    // os pesos somando != 100 no banco, que e o estado invalido que a RPC recusa.
    const conjunto = variants.some((item) => item.id === variant.id)
      ? variants.map((item) => (item.id === variant.id ? { ...item, ...variant } : item))
      : [variant];
    await salvarConjunto(templateId, conjunto);
  };

  const addVariant = async () => {
    const templateId = activeTemplateIdRef.current;
    if (!templateId || variants.some((variant) => variant.template_id !== templateId)) return;

    const nextLabel = (['A', 'B', 'C'] as const).find((label) => !variants.find((variant) => variant.label === label));
    if (!nextLabel) return;
    const count = variants.length + 1;
    const baseWeight = Math.floor(100 / count);
    const extraWeight = 100 - baseWeight * count;

    setSavingVariant(true);
    try {
      const rebalanceadas = variants.map((variante, index) => ({
        ...variante,
        weight: baseWeight + (index < extraWeight ? 1 : 0),
      }));
      // Uma chamada so: ou o conjunto novo (com as rotulas A/B/C e os pesos somando
      // 100) fica inteiro no banco, ou nada muda.
      const gravou = await salvarConjunto(templateId, rebalanceadas, {
        label: nextLabel,
        content: eContent,
        media_url: null,
        media_type: null,
        weight: baseWeight + (variants.length < extraWeight ? 1 : 0),
      });
      if (!gravou || !isActiveOrigin(templateId)) return;
    } catch {
      if (!isActiveOrigin(templateId)) return;
      try {
        await loadVariants(templateId);
      } catch {
        // Mantém a lista local quando nem a recuperação da origem ativa responde.
      }
      if (!isActiveOrigin(templateId)) return;
    } finally {
      if (isActiveOrigin(templateId)) setSavingVariant(false);
    }
  };

  /** E46: restaura campos de uma versao anterior */
  const restoreVersion = async (v: typeof versions[0]) => {
    // R2-MOD-024: recusa restaurar histórico que não pertence ao template ativo.
    if (!isActiveOrigin(v.template_id)) return;
    if (!(await confirmar(PRESETS_DO_PRODUTO.restaurarVersao))) return;
    setEName(v.name); setEDesc(v.description ?? ''); setECat(v.category); setEContent(v.content);
    setEStatus(v.status as 'draft'|'review'|'approved');
    setEMediaUrl(v.media_url ?? ''); setEMediaType(v.media_type ?? ''); setEHasMedia(!!v.media_url);
    setETags(v.tags ?? []); setECustomVars(v.custom_variables ?? []);
    setEInteractive(hydrateTalkxInteractive(activeTemplate?.interactive));
    setShowVersions(false);
  };

  const libFiltered = templates.filter((t) => {
    const q = libSearch.toLowerCase();
    const matchCat = libCat === 'all' || t.category === libCat;
    const matchQ = !q || t.name.toLowerCase().includes(q) || t.category.includes(q);
    return matchCat && matchQ;
  });

  // X193 — o painel direito é o MESMO conteúdo nos dois caminhos: rail a partir
  // de xl (1280) e conteúdo da gaveta abaixo dele. Uma fonte só, sem duplicar.
  const painelLateral = (
    <>
      <RailCard icon={FileText} color="green" title="Pré-visualização" subtitle="Como aparece no WhatsApp">
        {/* X088: a moldura do editor é o uso "frame" do MESMO renderizador do
            cartão (`TalkXMessagePreview`) — formatação, mídia e tela cheia
            iguais nos dois lugares. */}
        <TalkXMessagePreview
          variant="frame"
          text={personalizePreview(eContent)}
          mediaUrl={eHasMedia ? eMediaUrl : null}
          mediaType={eHasMedia ? eMediaType : null}
        />
      </RailCard>
      <div className="rounded-2xl bg-card border border-border/70 p-3">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <History className="w-3.5 h-3.5 text-foreground-secondary" />
            <p className="text-xs font-semibold text-foreground">Variações A/B</p>
          </div>
          <button type="button" onClick={async () => { if (showVariants && ttabDoEndereco === 'ab') setTtabDoEndereco('conteudo'); setShowVariants(!showVariants); if (!showVariants && activeTemplateId) { await loadVariants(activeTemplateId); } }} className="h-7 px-2 rounded-md text-2xs font-medium border border-border/60 bg-input/40 hover:bg-muted/50">{showVariants ? 'Ocultar' : (variants.length > 0 ? `${variants.length} variante(s)` : 'Adicionar variante')}</button>
        </div>
        {showVariants && (
          <div className="space-y-2 mt-1 mb-3">
            {variants.map((v) => (
              <div key={v.id} className="rounded-xl border border-border/60 bg-input/20 p-2 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-2xs font-bold text-primary flex items-center gap-1">Variante {v.label} · <input type="number" min={1} max={100} value={v.weight} onChange={(e) => setVariants(vs => vs.map(x => x.id === v.id ? {...x, weight: Math.max(1, Math.min(100, Number.parseInt(e.target.value)||1))} : x))} onBlur={(e) => void saveActiveVariant({ ...v, weight: Math.max(1, Math.min(100, Number.parseInt(e.target.value) || 1)) })} className="w-9 text-center bg-transparent border-b border-primary/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary/50 rounded-sm text-2xs font-bold text-primary" />%</span>
                  <button type="button" onClick={() => void removeVariant(v)} className="h-5 w-5 rounded flex items-center justify-center hover:bg-destructive/20 text-muted-foreground hover:text-destructive text-3xs">×</button>
                </div>
                <textarea value={v.content} onChange={(e) => setVariants(vs => vs.map(x => x.id === v.id ? {...x, content: e.target.value.slice(0, 1024)} : x))} onBlur={() => { if (v.content.trim()) void saveActiveVariant(v); }} className="w-full h-16 text-2xs bg-transparent border-0 resize-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary/40 rounded-md text-foreground" placeholder="Conteúdo da variante..." />
              </div>
            ))}
            {variants.length < 3 && (
              <button type="button" disabled={savingVariant || !activeTemplateId} onClick={() => void addVariant()} className="w-full h-7 rounded-lg border border-dashed border-primary/40 text-2xs text-primary hover:bg-primary/5 disabled:opacity-50">+ Adicionar variante {(['A','B','C']).find(l => !variants.find(v => v.label === l))}</button>
            )}
            {variants.length > 0 && (
              <p className={`text-3xs ${variants.reduce((s,v) => s + v.weight, 0) !== 100 ? 'text-dash-red' : 'text-muted-foreground'}`}>Peso total: {variants.reduce((s,v) => s + v.weight, 0)}% {variants.reduce((s,v) => s + v.weight, 0) !== 100 ? '⚠ deve ser 100%' : '✓'}</p>
            )}
          </div>
        )}
        <div className="flex items-center justify-between mb-2 pt-3 border-t border-border/50">
          <p className="text-xs font-semibold text-foreground">Histórico</p>
          <button type="button" onClick={() => { if (showVersions && ttabDoEndereco === 'historico') setTtabDoEndereco('conteudo'); setShowVersions(!showVersions); if (!showVersions && activeTemplateId) void fetchVersions(activeTemplateId); }} className="h-7 px-2 rounded-md text-2xs font-medium border border-border/60 bg-input/40 hover:bg-muted/50">{showVersions ? 'Ocultar' : 'Ver versões'}</button>
        </div>
        {showVersions && (
          <div className="space-y-1">
            {loadingVersions ? <p className="text-2xs text-muted-foreground">Carregando...</p> : versions.length === 0 ? <p className="text-2xs text-muted-foreground">Nenhuma versão salva.</p> : versions.map((v) => (
              <div key={v.id} className="flex items-start justify-between gap-1.5 py-1.5 border-b border-border/40 last:border-0">
                <div className="min-w-0">
                  <p className="text-2xs font-semibold text-foreground">v{v.version_number} · {v.name.slice(0, 20)}</p>
                  <p className="text-3xs text-muted-foreground">{new Date(v.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</p>
                  {v.note && <p className="text-3xs text-foreground-secondary line-clamp-2">{v.note}</p>}
                </div>
                <button type="button" onClick={() => { void restoreVersion(v); }} className="h-6 w-6 rounded flex items-center justify-center hover:bg-primary/10 text-muted-foreground hover:text-primary flex-shrink-0"><RotateCcw className="w-3 h-3" /></button>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );

  return (
    <div className="flex gap-4 min-w-0" style={{ minHeight: 'calc(100vh - 160px)' }}>
      {/* === COLUNA ESQUERDA: biblioteca === */}
      <aside className="hidden lg:flex flex-col w-[220px] xl:w-[240px] flex-shrink-0 gap-3">
        <div className="rounded-2xl bg-card border border-border/70 p-3 flex flex-col gap-2 flex-1">
          <p className="text-xs font-semibold text-foreground">Biblioteca</p>
          <Input
            value={libSearch}
            onChange={(e) => setLibSearch(e.target.value)}
            placeholder="Buscar…"
            className="h-8 text-xs bg-input/40 border-border/70"
          />
          {/* Chips de categoria */}
          <div className="flex flex-wrap gap-1">
            {(['all', ...TEMPLATE_CATEGORIES]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setLibCat(c)}
                className={cn(
                  'h-6 px-2 rounded-md text-3xs font-medium border transition-colors',
                  libCat === c
                    ? 'border-primary bg-primary/10 text-foreground'
                    : 'border-border/60 text-muted-foreground hover:border-primary/40',
                )}
              >
                {c === 'all' ? 'Todos' : c}
              </button>
            ))}
          </div>
          {/* Lista compacta — X047: carregando -> erro -> vazio -> conteúdo */}
          <div className="flex-1 overflow-y-auto space-y-1">
            <TalkXQueryBoundary
              query={{ isLoading, isError, error }}
              entity="os templates"
              onRetry={onRetry}
              skeleton={<TalkXSkeletonRows rows={5} />}
              isEmpty={libFiltered.length === 0}
              empty={<p className="text-2xs text-muted-foreground text-center pt-4">Nenhum template</p>}
            >
              {libFiltered.map((t) => {
                const sm = TEMPLATE_STATUS[t.status] ?? TEMPLATE_STATUS.draft;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => { void loadTemplate(t); }}
                    className={cn(
                      'w-full text-left rounded-xl px-2 py-1.5 border transition-colors',
                      activeTemplateId === t.id
                        ? 'border-primary bg-primary/10'
                        : 'border-border/50 hover:border-primary/30 hover:bg-muted/20',
                    )}
                  >
                    <div className="flex items-center gap-1 mb-0.5">
                      <span className={cn('w-1.5 h-1.5 rounded-full flex-shrink-0', sm.tone === 'success' ? 'bg-dash-green' : sm.tone === 'muted' ? 'bg-muted-foreground' : 'bg-dash-amber')} />
                      <p className="text-2xs font-semibold text-foreground truncate flex-1">{t.name}</p>
                    </div>
                    <p className="text-3xs text-muted-foreground truncate">{t.category} · {fmtInt(t.use_count)} usos</p>
                  </button>
                );
              })}
            </TalkXQueryBoundary>
          </div>
        </div>
      </aside>

      {/* === COLUNA CENTRO: editor === */}
      <div className="flex-1 min-w-0 space-y-3">
        {/* X094 — trilha da tela 05, no mesmo desenho do wizard: o editor é uma tela interna do módulo. */}
        <nav aria-label="Trilha de navegação" className="flex items-center gap-1.5 text-2xs text-muted-foreground px-0.5">
          <span>Talk X</span>
          <span className="text-border">›</span>
          <span>Campanhas</span>
          <span className="text-border">›</span>
          <span className="text-foreground font-medium">Templates</span>
        </nav>
        {/* X091 — faixa de KPIs da tela 05 (números da biblioteca, RPC X086) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <KpiCard icon={FileText} color="blue" index={0} label="Total de Templates" value={libStats?.total ?? null} bars={libStats?.created_series ?? null} comparison={{ current: libStats?.created_current_month ?? null, previous: libStats?.created_previous_month ?? null, kind: 'relative' }} hint="vs. mês anterior (templates criados)" />
          <KpiCard icon={Check} color="green" index={1} label="Templates aprovados" value={libStats?.approved ?? null} bars={libStats?.approved_series ?? null} hint={libStats?.approved != null && libStats.total ? `${Math.round((libStats.approved / libStats.total) * 100)}% do total` : 'Aprovados entre os templates'} />
          <KpiCard icon={BarChart3} color="violet" index={2} label="Melhor taxa de resposta" value={libStats?.best_reply?.reply_rate_pct ?? null} suffix="%" hint={libStats?.best_reply?.name ? `Template: ${libStats.best_reply.name}${libStats.best_reply.version ? ` v${libStats.best_reply.version}` : ''}` : 'Ranking só com base mínima de enviados'} />
          <KpiCard icon={Image} color="amber" index={3} label="Templates com mídia" value={libStats?.with_media ?? null} bars={libStats?.with_media_series ?? null} hint={libStats?.with_media != null && libStats.total ? `${Math.round((libStats.with_media / libStats.total) * 100)}% do total` : 'Templates com mídia'} />
        </div>
        {/* Header */}
        <div className="rounded-2xl bg-card border border-border/70 p-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              void (async () => {
                if (isDirty && !(await confirmar(PRESETS_DO_PRODUTO.descartarAlteracoes))) return;
                onClose();
              })();
            }}
            aria-label="Voltar"
            className="h-9 w-9 rounded-lg border border-border/70 bg-input/40 flex items-center justify-center hover:bg-muted/50 shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <IconTile icon={FileText} size={40} />
          <div className="min-w-0 flex-1">
            <p className="text-xl font-bold font-display text-foreground">{editing ? 'Editar template' : 'Novo template'}</p>
            <p className="text-xs text-foreground-secondary">Personalize a mensagem e adicione variáveis</p>
          </div>
          {sendingCampaign && (
            <button
              type="button"
              onClick={() => onOpenMonitor?.(sendingCampaign.id)}
              title={`Abrir o monitor de "${sendingCampaign.name}"`}
              className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-border/60 bg-input/40 text-2xs font-medium text-foreground-secondary hover:text-foreground hover:border-primary/40 shrink-0"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-success motion-safe:animate-pulse" aria-hidden="true" />
              Em andamento · Talk X · Iniciada às {horaInicio}
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <div className="flex items-center gap-2 shrink-0">
            {/* X193: abaixo de 1280 px (xl) o painel direito não cabe ao lado do
                editor e vem por aqui; a partir de xl o rail segue valendo. */}
            {!larguraLarga && (
              <GhostButton
                icon={History}
                onClick={() => setPainelAberto(true)}
                title="Abrir a pré-visualização, as variações e o histórico do template"
              >
                Prévia e histórico
              </GhostButton>
            )}
            {editing && (
              <GhostButton icon={Copy} onClick={() => { duplicateTemplate.mutate(activeTemplate ?? editing); onClose(); }}>Duplicar</GhostButton>
            )}
            <GhostButton icon={Send} onClick={() => setShowTest(true)}>Testar</GhostButton>
            {activeTemplateId && (
              <Input
                value={eVersionNote}
                onChange={(e) => setEVersionNote(e.target.value)}
                placeholder="Nota desta versão (opcional)"
                aria-label="Nota desta versão"
                maxLength={200}
                className="h-8 w-[220px] bg-input/40 border-border/70 text-2xs"
              />
            )}
            <PrimaryButton
              icon={saving ? undefined : Check}
              onClick={save}
              disabled={!eName.trim() || !eContent.trim() || saving}
            >
              {saving ? 'Salvando…' : 'Salvar template'}
            </PrimaryButton>
          </div>
        </div>

        {/* Campos */}
        <section className="rounded-2xl bg-card border border-border/70 p-4 md:p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-[2fr_1fr_1fr] gap-3">
            <div><Label className="text-xs text-foreground-secondary">Nome do Template</Label><Input value={eName} onChange={(e) => setEName(e.target.value)} placeholder="Boas-vindas" className="mt-1.5 h-10 bg-input/40 border-border/70" /></div>
            <div>
              <Label htmlFor="talkx-template-categoria" className="text-xs text-foreground-secondary">Categoria</Label>
              <Select value={eCat} onValueChange={setECat}>
                <SelectTrigger id="talkx-template-categoria" className="mt-1.5 h-10 bg-input/40 border-border/70"><SelectValue /></SelectTrigger>
                <SelectContent>{TEMPLATE_CATEGORIES.map((c) => <SelectItem key={c} value={c} className="capitalize">{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <span className="text-xs text-foreground-secondary">Status</span>
              {/* X090 — o select livre saiu: aprovar exige papel e rastro. */}
              {activeTemplate ? (
                <TalkXTemplateApprovalControl
                  template={activeTemplate}
                  onStatus={({ id, status, reason }) => onApprovalStatus?.(id, status, reason ?? null)}
                />
              ) : (
                <p className="text-xs text-muted-foreground">Salve o template primeiro para enviar para revisão.</p>
              )}
            </div>
          </div>

          <div>
            <Label htmlFor="talkx-template-descricao" className="text-xs text-foreground-secondary">Descrição</Label>
            <Input
              id="talkx-template-descricao" value={eDesc} onChange={(e) => setEDesc(e.target.value)}
              placeholder="Breve descrição do template (opcional)" className="mt-1.5 h-10 bg-input/40 border-border/70"
            />
          </div>

          {/* Mensagem (V26: mesmo editor do passo 2 do wizard) */}
          <div>
            <Label className="text-xs text-foreground-secondary">Mensagem</Label>
            <TalkXMessageEditor
              ref={messageEditorRef}
              className="mt-1.5"
              value={eContent}
              // Preserva o corte em 1024 do editor original.
              onChange={(next) => setEContent(next.slice(0, 1024))}
              rows={7}
              limit={1024}
              knownVariables={knownTemplateVariables}
              placeholder="{{saudacao}}, {{nome}}! Temos uma novidade especial…"
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); void save(); }
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); void save(); }
              }}
            />
          </div>

          {/* Todas as variáveis disponíveis */}
          <div>
            <p className="text-2xs text-foreground-secondary mb-1.5">Variáveis disponíveis</p>
            <div className="flex flex-wrap gap-1.5">
              {VARIABLE_KEYS.map((v) => (
                <button key={v} type="button" onClick={() => insertAtCursor(v)} className="h-7 px-2 rounded-md text-2xs font-mono font-medium border border-primary/30 bg-primary/10 text-[hsl(var(--primary-text))] hover:bg-primary/20">{v}</button>
              ))}
            </div>
          </div>

          {/* Mídia */}
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <Label className="text-xs text-foreground-secondary">Mídia (opcional)</Label>
              <div className="flex gap-1.5">
                {[{ v: '', l: 'Sem mídia', icon: X }, { v: 'image', l: 'Imagem', icon: Image }, { v: 'video', l: 'Vídeo', icon: Video }, { v: 'document', l: 'Doc', icon: FileText }, { v: 'audio', l: 'Áudio', icon: Music }].map(({ v, l, icon: Icon }) => {
                  const active = v === '' ? !eHasMedia : eHasMedia && eMediaType === v;
                  return (
                    <button key={l} type="button" onClick={() => {
                      if (v === '') { setEHasMedia(false); setEMediaType(''); }
                      else { setEHasMedia(true); setEMediaType(v); }
                    }} className={cn('h-7 px-2 rounded-md text-2xs font-medium border flex items-center gap-1', active ? 'border-primary bg-primary/10 text-foreground' : 'border-border/70 text-muted-foreground hover:border-primary/40')}>
                      <Icon className="w-3 h-3" />{l}
                    </button>
                  );
                })}
              </div>
            </div>
            {eHasMedia && <TalkXMediaDropzone value={mediaValue} onChange={handleMediaChange} disabled={saving} />}
          </div>


          {/* X096: botões/enquete do template — gravados na coluna `interactive`
              e levados automaticamente para a campanha ao usar o template. */}
          <div>
            <p className="text-xs text-foreground-secondary mb-1.5">Botões e enquete</p>
            <p className="text-2xs text-muted-foreground mb-2">Anexe até 3 botões ou uma enquete a esta mensagem. Ao escolher o template na campanha, eles vêm junto.</p>
            <TalkXInteractiveEditor value={eInteractive} onChange={setEInteractive} messageBody={eContent} disabled={saving} />
          </div>

          {/* E45: Variaveis customizadas */}
          <div>
            <p className="text-xs text-foreground-secondary mb-1.5">Variáveis personalizadas</p>
            <p className="text-2xs text-muted-foreground mb-2">Defina variáveis próprias para este template. Serão inseridas como <span className="font-mono text-[hsl(var(--primary-text))]">{'{{'}var{'}}'}</span> na mensagem.</p>
            <div className="flex items-center gap-2 flex-wrap mb-2">
              {eCustomVars.map((v) => (
                <span key={v} className="flex items-center gap-1 h-7 px-2 rounded-lg bg-violeta/10 border border-violeta/20 text-xs font-mono text-[hsl(var(--violeta-text))]">
                  {'{{'}{v}{'}}'}
                  <button type="button" onClick={() => setECustomVars((p) => p.filter((x) => x !== v))} aria-label={`Remover variável ${v}`} className="hover:text-dash-red"><X className="w-3 h-3" /></button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <Input
                value={eCustomVarInput}
                onChange={(e) => setECustomVarInput(e.target.value.replace(/[^a-z0-9_]/gi, '').toLowerCase().replace(/^[0-9]+/, ''))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && eCustomVarInput.trim()) {
                    const v = eCustomVarInput.trim();
                    setECustomVars((p) => [...new Set([...p, v])]);
                    setECustomVarInput('');
                    e.preventDefault();
                  }
                }}
                placeholder="nome_variavel (Enter)"
                className="h-7 w-44 bg-input/40 border-border/70 text-xs font-mono"
              />
              <button
                type="button"
                disabled={!eCustomVarInput.trim()}
                onClick={() => {
                  if (eCustomVarInput.trim()) {
                    insertAtCursor('{{' + eCustomVarInput.trim() + '}}');
                    setECustomVars((p) => [...new Set([...p, eCustomVarInput.trim()])]);
                    setECustomVarInput('');
                  }
                }}
                className="h-7 px-2 rounded-md text-2xs font-medium border border-primary/30 bg-primary/10 text-[hsl(var(--primary-text))] hover:bg-primary/20 disabled:opacity-40"
              >
                + Inserir
              </button>
            </div>
          </div>

          {/* Tags */}
          <div>
            <Label className="text-xs text-foreground-secondary">Tags</Label>
            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
              {eTags.map((t) => (
                <span key={t} className="flex items-center gap-1 h-7 px-2 rounded-lg bg-primary/10 border border-primary/20 text-xs font-medium text-[hsl(var(--primary-text))]">
                  #{t}
                  <button type="button" onClick={() => setETags((p) => p.filter((x) => x !== t))} aria-label={`Remover tag ${t}`} className="hover:text-dash-red"><X className="w-3 h-3" /></button>
                </span>
              ))}
              <Input
                value={eTagInput}
                onChange={(e) => setETagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && eTagInput.trim()) {
                    setETags((p) => [...new Set([...p, eTagInput.trim().toLowerCase()])]);
                    setETagInput('');
                    e.preventDefault();
                  }
                }}
                placeholder="+ tag (Enter)"
                className="h-7 w-32 bg-input/40 border-border/70 text-xs"
              />
            </div>
          </div>
        </section>

        {/* X091 — "Desempenho deste template". Fica fora do rail para aparecer em
            qualquer largura, segue o template ATIVO e o período do seletor. */}
        <section className="rounded-2xl bg-card border border-border/70 p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[15px] font-bold text-foreground">Desempenho deste template</p>
              <p className="text-xs text-foreground-secondary mt-0.5">
                {activeTemplate ? `Envios, resposta, conversão e rejeição de "${activeTemplate.name}"` : 'Salve o template para acompanhar o desempenho'}
              </p>
            </div>
            <Select value={String(statsDias)} onValueChange={(v) => setStatsDias(Number(v))}>
              <SelectTrigger aria-label="Período do desempenho" className="h-8 w-[140px] bg-input/40 border-border/70 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {TALKX_TEMPLATE_STATS_PERIODS.map((d) => <SelectItem key={d} value={String(d)}>Últimos {d} dias</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {!activeTemplateId ? (
            <p className="text-xs text-foreground-secondary">Salve o template para acompanhar o desempenho.</p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-center">
              {perfTiles.map((t) => (
                <div key={t.label} className="rounded-xl bg-muted/30 border border-border/50 py-2 px-1" title={t.hint}>
                  <p className="text-sm font-bold text-foreground tabular-nums">{t.value ?? 'Sem dados ainda'}</p>
                  <p className="text-3xs text-foreground-secondary">{t.label}</p>
                  {t.delta && <p className={cn('text-3xs font-semibold', t.delta.tone)}>{t.delta.text}</p>}
                </div>
              ))}
            </div>
          )}
          {(activeTemplate?.tags ?? []).length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {(activeTemplate?.tags ?? []).map((t) => <Badge key={t} variant="outline" className="text-3xs">#{t}</Badge>)}
            </div>
          )}
        </section>
      </div>

      {/* X193 — abaixo de 1280 px (xl) o painel direito não cabe ao lado do editor:
          vira gaveta aberta pelo botão do cabeçalho. A partir de xl vale o rail
          (o `hidden xl:flex` abaixo), com largura menor em 1280 e cheia no 2xl. */}
      {!larguraLarga && (
        <Sheet open={painelAberto} onOpenChange={setPainelAberto}>
          <SheetContent side="right" aria-describedby={undefined} className="w-[min(360px,92vw)] overflow-y-auto p-4">
            <SheetTitle className="sr-only">Pré-visualização e histórico do template</SheetTitle>
            <div className="mt-4 flex flex-col gap-3">{painelLateral}</div>
          </SheetContent>
        </Sheet>
      )}

      {/* === COLUNA DIREITA: preview === */}
      <aside className="hidden xl:flex flex-col w-[260px] 2xl:w-[300px] flex-shrink-0 gap-3">
        {painelLateral}
      </aside>

      {/* E47: Test Dialog — a mesma janela do cartão/lista (escolhe a conexão) */}
      {dialogo}
      {showTest && (
        <TalkXTemplateTestDialog
          template={editing ?? {
            id: activeTemplateId ?? '', name: eName || 'Novo template', description: null,
            category: eCat, content: eContent, media_url: eMediaUrl || null, media_type: eMediaType || null,
            tags: eTags, status: eStatus, use_count: 0, custom_variables: eCustomVars,
            created_by: null, created_at: '', updated_at: expectedUpdatedAt ?? '',
          }}
          open
          onClose={() => setShowTest(false)}
          contentOverride={eContent}
          mediaUrlOverride={eHasMedia ? eMediaUrl : null}
          mediaTypeOverride={eHasMedia ? eMediaType : null}
          customVariables={eCustomVars}
        />
      )}
    </div>
  );
}
