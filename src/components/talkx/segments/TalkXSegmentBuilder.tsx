import React from 'react';
import {
  ArrowLeft, BarChart3, Bookmark, Check, ChevronDown, ChevronUp, Copy, MoreVertical, Plus, RefreshCw, Redo2, Sparkles, Trash2, Undo2, Users, X,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';

import { PrimaryButton, GhostButton, InitialsAvatar } from '@/components/dashboard/overview/DashboardCard';
import { cn } from '@/lib/utils';
import {
  RULE_FIELDS, rulesJoin, splitRules, useAudienceEstimate, type RuleField, type SegmentRule,
} from '@/hooks/integrations/useTalkXSegments';
import { useSegmentAudience } from '@/hooks/integrations/useSegmentAudience';
import { IconTile, RailCard, fmtInt } from '../talkxShared';
import { toast } from 'sonner';
import { RuleRow } from './RuleRow';
import {
  builderContent, createBuilderState, isDirty, ruleFromField, segmentBuilderReducer,
  type SegmentBuilderContent,
} from './segmentBuilderReducer';
import { SEGMENT_DESCRIPTION_MAX, descriptionCounter, validateSegment } from './segmentValidation';
import { useTalkxAi } from '@/hooks/talkx/useTalkxAi';
import { pedidoDeSegmentoValido, sugestaoParaRegras } from '@/hooks/talkx/talkxAiSuggestions';

/**
 * X099 — o construtor de segmentos vira componente próprio (antes era a função
 * interna `SegmentBuilder` em `TalkXSegments.tsx`), com o estado no reducer de
 * `segmentBuilderReducer`: desfazer/refazer (50 passos), "Limpar tudo" que volta,
 * duplicar grupo e validação de nome/descrição.
 */
export interface TalkXSegmentBuilderProps {
  initial: SegmentBuilderContent;
  isNew: boolean;
  saving: boolean;
  /** Nomes já usados na biblioteca, sem o segmento em edição (para o nome repetido). */
  existingNames?: string[];
  onSave: (draft: SegmentBuilderContent) => void;
  /**
   * X101 — "Salvar rascunho": grava a regra como rascunho, sem publicar. O público
   * das campanhas continua o da última versão publicada até alguém publicar.
   */
  onSaveDraft?: (draft: SegmentBuilderContent) => void;
  onCancel: () => void;
  /** TL-134: lista lateral (coluna 1, só xl) e botão que abre a gaveta (<xl). */
  sideList?: React.ReactNode;
  sideListButton?: React.ReactNode;
  /**
   * TL-134: registra no pai a guarda de edição suja. O pai chama a guarda
   * antes de trocar de segmento/novo; a guarda abre o diálogo quando há
   * edição não salva, ou libera direto (`proceed`) quando está limpo.
   */
  onGuardChange?: (guard: (proceed: () => void) => void) => void;
  /**
   * X109: sub-abas "Prévia e Contatos"/"Sobreposição" abaixo do Resumo. Só o
   * proprietário monta (o pai decide); passa o segmento salvo e os demais.
   */
  audienceTabs?: React.ReactNode;
}

export function TalkXSegmentBuilder({
  initial, isNew, saving, existingNames = [], onSave, onSaveDraft, onCancel, sideList, sideListButton, onGuardChange, audienceTabs,
}: TalkXSegmentBuilderProps) {
  const [state, dispatch] = React.useReducer(segmentBuilderReducer, initial, createBuilderState);
  const { name, description, rules } = state;
  const { data: est, isFetching: estFetching } = useAudienceEstimate(rules, true);
  // Condições em branco ficam fora da estimativa; a tela precisa dizer quantas
  // antes de o usuário tentar publicar. O valor do hook cobre o mesmo cálculo,
  // a derivação local mostra o aviso imediatamente (antes do fetch resolver).
  const incompleteCount = est?.incompleteCount ?? splitRules(rules).incompleteCount;
  // Total da base e suprimidos vêm da MESMA RPC (modo sample) e não existiam na
  // tela: sem eles o operador não distinguia "público pequeno" de "público
  // grande com muita supressão".
  const audiencia = useSegmentAudience(rules as Parameters<typeof useSegmentAudience>[0], incompleteCount === 0);
  const [dragOverGroupId, setDragOverGroupId] = React.useState<string | null>(null);
  const [draggingField, setDraggingField] = React.useState<string | null>(null);
  // X107: busca no catálogo de filtros (sem acento, sem caixa), por rótulo ou chave.
  const [catalogQuery, setCatalogQuery] = React.useState('');
  const catalogFields = React.useMemo(() => {
    const norm = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const q = norm(catalogQuery);
    return q ? RULE_FIELDS.filter((f) => norm(f.label).includes(q) || norm(f.value).includes(q)) : RULE_FIELDS;
  }, [catalogQuery]);
  const [showErrors, setShowErrors] = React.useState(false);
  const [confirmExit, setConfirmExit] = React.useState(false);
  /**
   * X076/IA-161: "Sugerir com IA". A IA nao aplica nada sozinha - ela devolve
   * condicoes, o cliente valida contra o catalogo e so entao o usuario ve o
   * resultado no construtor (com desfazer). Pedido vazio e recusado no cliente
   * para nao gastar chamada paga.
   */
  const [iaAberta, setIaAberta] = React.useState(false);
  const [iaPedido, setIaPedido] = React.useState('');
  const [iaAviso, setIaAviso] = React.useState<{ tom: 'erro' | 'ok'; texto: string } | null>(null);
  const iaSugestao = useTalkxAi();
  // TL-134: ação pendente (troca de segmento/novo) aguardando o diálogo de saída.
  const [pendingProceed, setPendingProceed] = React.useState<(() => void) | null>(null);
  /**
   * TL-134 (X099): a lista lateral troca de segmento SEM remontar (o pai não
   * passa `key`). Quando o `initial` muda, o rascunho é reposto pela ação
   * `reset`: baseline nova e histórico zerado, como um carregamento limpo.
   */
  React.useEffect(() => {
    dispatch({ type: 'reset', content: initial });
  }, [initial]);

  const errors = React.useMemo(
    () => validateSegment({ name, description, rules, existingNames }),
    [name, description, rules, existingNames],
  );
  const dirty = isDirty(state);
  const canUndo = state.past.length > 0;
  const canRedo = state.future.length > 0;

  const sugerirComIa = () => {
    const invalido = pedidoDeSegmentoValido(iaPedido);
    if (invalido) { setIaAviso({ tom: 'erro', texto: invalido }); return; }
    setIaAviso(null);
    iaSugestao.mutate(
      { kind: 'segment_suggestion', input: { pedido: iaPedido.trim() } },
      {
        onSuccess: (resposta) => {
          const resultado = sugestaoParaRegras(resposta.output);
          if (!resultado.ok) { setIaAviso({ tom: 'erro', texto: resultado.motivo }); return; }
          dispatch({ type: 'suggestRules', rules: resultado.sugestao.rules });
          const descartadas = resultado.sugestao.descartadas.length;
          setIaAviso({
            tom: 'ok',
            texto: `${resultado.sugestao.condicoes} condição(ões) aplicada(s).`
              + (descartadas > 0 ? ` ${descartadas} sugestão(ões) recusada(s) por não existirem no produto: ${resultado.sugestao.descartadas.join('; ')}.` : '')
              + ' Use Desfazer para voltar ao que estava.',
          });
          setIaPedido('');
          setIaAberta(false);
        },
        // Recusa da edge (IA desligada, teto do mes, limite diario): o texto
        // vem do codigo que o servidor devolveu, sem inventar no cliente.
        onError: (erro) => setIaAviso({ tom: 'erro', texto: (erro as Error).message }),
      },
    );
  };

  // Atalhos do plano: Ctrl/⌘+Z desfaz, Ctrl/⌘+Shift+Z refaz. O construtor é a
  // fonte única da edição (o valor em tela vem do estado), então o atalho é
  // capturado mesmo com o foco em um campo — desfazer é sempre do construtor.
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return;
      // X107: na busca do catálogo, Ctrl+Z desfaz o texto digitado, não uma condição.
      if ((e.target as HTMLElement | null)?.closest?.('[data-catalog-search]')) return;
      e.preventDefault();
      dispatch({ type: e.shiftKey ? 'redo' : 'undo' });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const resolveGroupId = () => {
    if (state.activeGroupId && rules.groups.some((g) => g.id === state.activeGroupId)) return state.activeGroupId;
    return rules.groups[rules.groups.length - 1]?.id ?? null;
  };
  const addFieldToGroup = (field: RuleField) => {
    // "Em breve" não adiciona condição por nenhum caminho (clique ou arrasto):
    // a coluna não é calculada e o filtro seria morto.
    if (RULE_FIELDS.find((f) => f.value === field)?.comingSoon) return;
    const gid = resolveGroupId();
    if (!gid) return;
    dispatch({ type: 'addRule', groupId: gid, rule: ruleFromField(field) });
  };

  const validaParaGravar = () => {
    setShowErrors(true);
    if (errors.name) { toast.error(errors.name); return false; }
    if (errors.description) { toast.error(errors.description); return false; }
    // A condição em branco é barrada por quem publica (a tela de segmentos também
    // confere antes de gravar); aqui o aviso sai na hora do clique.
    if (errors.rules) { toast.error(errors.rules); return false; }
    return true;
  };

  const handleSave = () => {
    if (saving) return;
    if (!validaParaGravar()) return;
    onSave(builderContent(state));
  };

  const handleSaveDraft = () => {
    if (saving || !onSaveDraft) return;
    if (!validaParaGravar()) return;
    onSaveDraft(builderContent(state));
  };
  // TL-134: guarda chamada pelo pai antes de trocar de segmento/novo. Com edição
  // suja, guarda a ação pendente e abre o diálogo; limpo, libera direto.
  const requestProceed = (proceed: () => void) => {
    if (dirty) {
      setPendingProceed(() => proceed);
      setConfirmExit(true);
    } else {
      proceed();
    }
  };
  const requestExit = () => requestProceed(onCancel);
  // Registra a guarda a cada render para o pai sempre chamar o `dirty` atual
  // (só atribui um ref no pai: não dispara nova renderização).
  React.useEffect(() => {
    onGuardChange?.(requestProceed);
  });

  const iconButton = 'h-8 w-8 rounded-lg border border-border/70 bg-input/40 flex items-center justify-center text-foreground-secondary enabled:hover:bg-muted/50 disabled:opacity-40 disabled:cursor-not-allowed shrink-0';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[280px_minmax(0,1fr)_280px] gap-4 min-w-0">
      {/* TL-134 — coluna 1: "Meus segmentos". Abaixo de xl vira a gaveta
          aberta pelo botão "Meus segmentos" do cabeçalho do construtor. */}
      {sideList && <div className="hidden xl:block min-w-0">{sideList}</div>}
      <div className="min-w-0 space-y-4">
        {/* Header */}
        <div className="rounded-2xl bg-card border border-border/70 p-4 flex items-center gap-3">
          <button type="button" onClick={requestExit} aria-label="Voltar" className="h-9 w-9 rounded-lg border border-border/70 bg-input/40 flex items-center justify-center hover:bg-muted/50 shrink-0"><ArrowLeft className="w-4 h-4" /></button>
          {sideListButton}
          <IconTile icon={Bookmark} color="violet" size={48} />
          <div className="min-w-0 flex-1">
            <Input aria-label="Nome do segmento" value={name} onChange={(e) => dispatch({ type: 'name', value: e.target.value })} placeholder="Nome do segmento…" aria-invalid={showErrors && !!errors.name} className="text-lg font-bold border-0 bg-transparent p-0 h-auto focus-visible:ring-0 text-foreground placeholder:text-muted-foreground/50" />
            <Input aria-label="Adicione uma descrição para este segmento" value={description} onChange={(e) => dispatch({ type: 'description', value: e.target.value })} placeholder="Adicione uma descrição para este segmento…" aria-invalid={showErrors && !!errors.description} className="text-[13px] border-0 bg-transparent p-0 h-auto mt-0.5 focus-visible:ring-0 text-foreground-secondary placeholder:text-muted-foreground/40" />
            <div className="flex items-center justify-between gap-2">
              {showErrors && errors.name
                ? <p role="alert" className="text-2xs text-dash-red">{errors.name}</p>
                : <span />}
              <p className="text-2xs text-muted-foreground tabular-nums shrink-0">{descriptionCounter(description)}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <GhostButton onClick={requestExit}>Cancelar</GhostButton>
            {onSaveDraft && (
              <GhostButton onClick={handleSaveDraft} disabled={saving || !name.trim()} title="Grava a regra como rascunho; o público atual continua o da última versão publicada">
                Salvar rascunho
              </GhostButton>
            )}
            <PrimaryButton icon={saving ? RefreshCw : Check} onClick={handleSave} disabled={saving || !name.trim()}>{isNew ? 'Publicar segmento' : 'Salvar'}</PrimaryButton>
          </div>
        </div>

        {/* Construtor de regras */}
        <section className="rounded-2xl bg-card border border-border/70 p-4 md:p-5">
          <div className="flex items-center justify-between mb-4">
            <div><p className="text-[15px] font-bold text-foreground">Regras do segmento</p><p className="text-xs text-foreground-secondary">Defina os filtros e condições para o seu segmento</p></div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => { setIaAberta((v) => !v); setIaAviso(null); }}
                disabled={iaSugestao.isPending}
                aria-expanded={iaAberta}
                aria-controls="talkx-ia-segmento"
                className="h-8 px-3 rounded-lg border border-primary/40 bg-primary/10 text-xs font-medium text-primary hover:bg-primary/15 disabled:opacity-50 flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />Sugerir com IA
              </button>
              <button type="button" onClick={() => dispatch({ type: 'undo' })} disabled={!canUndo} aria-label="Desfazer" title="Desfazer (Ctrl+Z)" className={iconButton}><Undo2 className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => dispatch({ type: 'redo' })} disabled={!canRedo} aria-label="Refazer" title="Refazer (Ctrl+Shift+Z)" className={iconButton}><Redo2 className="w-3.5 h-3.5" /></button>
              <button type="button" onClick={() => dispatch({ type: 'clear' })} className="h-8 px-3 rounded-lg border border-border/70 bg-input/40 text-xs font-medium text-foreground-secondary hover:bg-muted/50 flex items-center gap-1.5"><RefreshCw className="w-3.5 h-3.5" />Limpar tudo</button>
            </div>
          </div>
          {iaAberta && (
            <div id="talkx-ia-segmento" className="mb-4 rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2">
              <label htmlFor="talkx-ia-pedido" className="block text-xs font-medium text-foreground-secondary">
                Descreva em palavras o público que você quer montar. A IA devolve condições e você confere antes de salvar.
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  id="talkx-ia-pedido"
                  value={iaPedido}
                  onChange={(e) => setIaPedido(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !iaSugestao.isPending) { e.preventDefault(); sugerirComIa(); } }}
                  placeholder="Ex.: clientes de São Paulo, com etiqueta vip, sem compra há 30 dias"
                  maxLength={2000}
                  disabled={iaSugestao.isPending}
                  className="flex-1"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <PrimaryButton icon={iaSugestao.isPending ? RefreshCw : Sparkles} onClick={sugerirComIa} disabled={iaSugestao.isPending}>
                    {iaSugestao.isPending ? 'Montando…' : 'Sugerir'}
                  </PrimaryButton>
                  <GhostButton onClick={() => { setIaAberta(false); setIaAviso(null); }}>Fechar</GhostButton>
                </div>
              </div>
              <p className="text-2xs text-muted-foreground">
                A sugestão substitui as condições atuais, mas entra no histórico: Desfazer (Ctrl+Z) volta ao que estava.
              </p>
            </div>
          )}
          {iaAviso && (
            <p role="status" className={cn('mb-4 text-xs', iaAviso.tom === 'erro' ? 'text-dash-red' : 'text-dash-green')}>
              {iaAviso.texto}
            </p>
          )}
          <div className="space-y-4">
            {rules.groups.map((g, gi) => (
              <React.Fragment key={g.id}>
                {/* X105 (TL-130): conector ÚNICO entre grupos — os grupos são combinados
                    por `rulesJoin` (hoje sempre OU; o motor ainda não lê `join` entre
                    grupos), nunca por posição ou pelo `match` de um grupo específico. */}
                {gi > 0 && (
                  <div
                    role="separator"
                    aria-label={`Conector entre grupos: ${rulesJoin(rules) === 'and' ? 'E' : 'OU'}`}
                    className="flex items-center gap-2 py-0.5"
                  >
                    <span aria-hidden className="h-px flex-1 bg-border/60" />
                    <span className="h-6 px-2.5 inline-flex items-center rounded-full border border-border/60 bg-muted/30 text-2xs font-bold text-foreground-secondary">
                      {rulesJoin(rules) === 'and' ? 'E' : 'OU'}
                    </span>
                    <span aria-hidden className="h-px flex-1 bg-border/60" />
                  </div>
                )}
                <div
                  className={cn('rounded-xl border overflow-hidden transition-colors', dragOverGroupId === g.id ? 'border-primary/60 bg-primary/10' : 'border-border/60 bg-input/20')}
                  onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setDragOverGroupId(g.id); }}
                  onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverGroupId(null); }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const dropped = RULE_FIELDS.find((x) => x.value === e.dataTransfer.getData('text/plain'));
                    if (dropped && !dropped.comingSoon) dispatch({ type: 'addRule', groupId: g.id, rule: ruleFromField(dropped.value) });
                    setDragOverGroupId(null); setDraggingField(null);
                  }}
                >
                  <div className="flex items-center gap-3 px-4 py-2.5 border-b border-border/50 bg-muted/20">
                    {/* Selo do grupo: o E/OU vem do `match` do grupo (azul = E, roxo = OU),
                        nunca da posição — antes `['E','O','G'][índice]` mostrava "O" para
                        um 2º grupo AND e "G" para o 3º grupo, qualquer que fosse o match. */}
                    <span
                      aria-label={`Grupo ${gi + 1}: ${g.match === 'and' ? 'E (AND)' : 'OU (OR)'}`}
                      className={cn('min-w-7 h-7 px-1.5 rounded-lg text-xs font-bold flex items-center justify-center shrink-0', g.match === 'and' ? 'bg-primary/20 text-[hsl(var(--primary-text))]' : 'bg-violeta/15 text-[hsl(var(--violeta-text))]')}
                    >{g.match === 'and' ? 'E' : 'OU'}</span>
                    <p className="text-[13px] font-semibold text-foreground flex-1">Grupo {gi + 1}  <span className="text-2xs font-normal text-foreground-secondary ml-1">— {g.match === 'and' ? 'Todas as condições devem ser atendidas (AND)' : 'Pelo menos uma condição deve ser atendida (OR)'}</span></p>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button type="button" aria-label={`Menu do grupo ${gi + 1}`} className="h-7 w-7 rounded-md border border-border/70 bg-input/40 flex items-center justify-center hover:bg-muted/50"><MoreVertical className="w-4 h-4" /></button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-52">
                        <DropdownMenuItem onClick={() => dispatch({ type: 'setMatch', id: g.id, match: g.match === 'and' ? 'or' : 'and' })}>{g.match === 'and' ? <ChevronDown className="w-4 h-4 mr-2" /> : <ChevronUp className="w-4 h-4 mr-2" />}Alternar para {g.match === 'and' ? 'OU' : 'E'}</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => dispatch({ type: 'duplicateGroup', id: g.id })}><Copy className="w-4 h-4 mr-2" />Duplicar grupo</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem disabled={gi === 0} onClick={() => dispatch({ type: 'moveGroup', id: g.id, delta: -1 })}><ChevronUp className="w-4 h-4 mr-2" />Mover para cima</DropdownMenuItem>
                        <DropdownMenuItem disabled={gi === rules.groups.length - 1} onClick={() => dispatch({ type: 'moveGroup', id: g.id, delta: 1 })}><ChevronDown className="w-4 h-4 mr-2" />Mover para baixo</DropdownMenuItem>
                        <DropdownMenuItem disabled={rules.groups.length === 1} className="text-dash-red" onClick={() => dispatch({ type: 'removeGroup', id: g.id })}><Trash2 className="w-4 h-4 mr-2" />Remover grupo</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <div className="p-4 space-y-2.5">
                    {/* Árvore: uma linha vertical com um nó por condição — as condições do
                        grupo leem como uma lista ligada, e não como linhas soltas. */}
                    <div className="relative space-y-2.5 pl-5">
                      {g.rules.length > 0 && <span aria-hidden data-talkx-line className="absolute left-[9px] top-3 bottom-3 w-px bg-border" />}
                      {g.rules.map((r) => (
                        <div key={r.id} className="relative">
                          <span aria-hidden data-talkx-node className="absolute -left-[15px] top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-border" />
                          <RuleRow
                            rule={r}
                            onChange={(patch: Partial<SegmentRule>) => dispatch({ type: 'updateRule', groupId: g.id, ruleId: r.id, patch })}
                            onRemove={() => dispatch({ type: 'removeRule', groupId: g.id, ruleId: r.id })}
                          />
                        </div>
                      ))}
                    </div>
                    {g.rules.length === 0 && <p className="text-xs text-muted-foreground italic py-2 text-center">Nenhuma condição adicionada. Clique em + Adicionar condição.</p>}
                    <button type="button" onClick={() => dispatch({ type: 'addRule', groupId: g.id })} className="h-8 px-3 rounded-lg border border-dashed border-primary/40 text-[hsl(var(--primary-text))] text-xs font-medium hover:bg-primary/10 flex items-center gap-1.5 w-full justify-center">+ Adicionar condição</button>
                  </div>
                </div>
              </React.Fragment>
            ))}
          </div>
          <div className="flex items-center gap-2 mt-4">
            <button type="button" onClick={() => dispatch({ type: 'addGroup', match: 'and' })} className="h-9 px-4 rounded-xl border border-primary/30 bg-primary/10 text-[hsl(var(--primary-text))] text-xs font-semibold hover:bg-primary/15 flex items-center gap-1.5">+ Adicionar grupo (AND)</button>
            <button type="button" onClick={() => dispatch({ type: 'addGroup', match: 'or' })} className="h-9 px-4 rounded-xl border border-border/70 bg-input/30 text-foreground-secondary text-xs font-medium hover:bg-muted/50 flex items-center gap-1.5">◎ Adicionar grupo (OR)</button>
          </div>
        </section>

        {/* Catálogo de filtros — abaixo dos grupos, como no mock. A coluna 1 do
            construtor passou a ser a lista "Meus segmentos" (TL-134). */}
        {/* X107: visível em qualquer largura (antes `hidden xl:block` sumia abaixo de xl). */}
        <aside className="block rounded-2xl bg-card border border-border/70 p-3.5 space-y-3 max-h-[600px] overflow-y-auto">
        <p className="text-[13px] font-bold text-foreground">Filtros</p>
        <p className="text-2xs text-foreground-secondary leading-snug">Clique para adicionar ao grupo ativo</p>
        <Input
          type="search"
          aria-label="Buscar filtro"
          placeholder="Buscar filtro…"
          value={catalogQuery}
          onChange={(e) => setCatalogQuery(e.target.value)}
          data-catalog-search
          className="h-8 text-xs"
        />
        {catalogFields.length === 0 && (
          <p role="status" className="text-2xs text-muted-foreground">Nenhum filtro encontrado</p>
        )}
        {(['basico', 'comportamento', 'comercial', 'lgpd'] as const).map((cat) => {
          const fields = catalogFields.filter((f) => f.category === cat);
          if (fields.length === 0) return null;
          return (
          <div key={cat}>
            <p className="text-3xs uppercase tracking-widest text-muted-foreground mb-1.5">{cat === 'basico' ? 'Básicos' : cat === 'comportamento' ? 'Comportamento' : cat === 'comercial' ? 'Comercial' : 'LGPD'}</p>
            <div className="flex flex-col gap-1">
              {fields.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  draggable={!f.comingSoon}
                  disabled={f.comingSoon}
                  title={f.comingSoon ? 'Em breve: este indicador ainda não é calculado' : undefined}
                  onDragStart={(e) => { setDraggingField(f.value); e.dataTransfer.setData('text/plain', f.value); e.dataTransfer.effectAllowed = 'copy'; }}
                  onDragEnd={() => { setDraggingField(null); setDragOverGroupId(null); }}
                  onClick={() => addFieldToGroup(f.value)}
                  className={cn('h-8 px-2.5 rounded-lg text-xs font-medium border bg-muted/30 flex items-start gap-1.5 w-full text-left transition-colors', draggingField === f.value ? 'border-primary/60 bg-primary/15 text-[hsl(var(--primary-text))] cursor-grabbing opacity-75' : 'border-border/60 text-foreground-secondary hover:border-primary/40 hover:bg-primary/10 hover:text-[hsl(var(--primary-text))] cursor-grab', f.comingSoon && 'opacity-50 cursor-not-allowed hover:border-border/60 hover:bg-muted/30 hover:text-foreground-secondary')}
                >
                  <Plus className="w-3 h-3 mt-0.5 shrink-0" />{f.label}{f.comingSoon ? <span aria-hidden="true"> (em breve)</span> : null}
                </button>
              ))}
            </div>
          </div>
          );
        })}
      </aside>
      </div>

      {/* Resumo do segmento */}
      <div className="space-y-4 min-w-0">
        <RailCard icon={BarChart3} title="Resumo do segmento" right={<span className="flex items-center gap-1 text-2xs font-medium">{estFetching ? <><RefreshCw className="w-3 h-3 motion-safe:animate-spin" /><span className="text-muted-foreground">Calculando…</span></> : <><span className="w-2 h-2 rounded-full bg-success motion-safe:animate-pulse" /><span className="text-success">Ao vivo</span></>}</span>}>
          <p className="text-2xs text-foreground-secondary">Audiência estimada</p>
          <p className={cn('text-4xl font-bold tabular-nums tracking-[-0.02em] transition-opacity', estFetching ? 'text-muted-foreground opacity-50' : 'text-foreground opacity-100')}>{est?.count != null ? fmtInt(est.count) : '—'}</p>
          <p className="text-xs text-foreground-secondary">contatos</p>
          {incompleteCount > 0 && (
            <p className="text-2xs text-dash-amber mt-2">{incompleteCount} condição(ões) incompleta(s) fora da estimativa</p>
          )}
          {audiencia.count > 0 && audiencia.totalBase > 0 && (
            <p className="text-2xs text-foreground-secondary mt-1" data-testid="talkx-audiencia-base">
              De {fmtInt(audiencia.totalBase)} contatos na base
              {audiencia.suppressed > 0 ? `, ${fmtInt(audiencia.suppressed)} suprimido${audiencia.suppressed === 1 ? '' : 's'}` : ''}
            </p>
          )}
          {est?.sample && est.sample.length > 0 && !audienceTabs && (
            <div className="mt-3">
              <p className="text-2xs text-foreground-secondary mb-1.5">Amostra de contatos (5)</p>
              {est.sample.map((c) => (
                <div key={c.id} className="flex items-center gap-2 py-1">
                  <InitialsAvatar name={c.name || '?'} size={28} />
                  <div className="min-w-0"><p className="text-xs font-medium text-foreground truncate">{c.name}</p><p className="text-2xs text-foreground-secondary truncate">{c.phone}</p></div>
                </div>
              ))}
            </div>
          )}
        </RailCard>

        {/* X109: a lista completa do público substitui a amostra de 5 quando o
            segmento já existe (a Prévia pagina pela RPC e a Sobreposição compara). */}
        {audienceTabs && <RailCard icon={Users} title="Público do segmento">{audienceTabs}</RailCard>}
      </div>

      <AlertDialog open={confirmExit} onOpenChange={(v) => { if (!v) { setConfirmExit(false); setPendingProceed(null); } }}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-lg">Alterações não salvas</AlertDialogTitle>
            <AlertDialogDescription className="text-[13px]">
              Este segmento tem alterações que ainda não foram salvas. Salve antes de sair ou descarte o que mudou.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel onClick={() => setPendingProceed(null)} className="h-9 text-[13px]">Continuar editando</AlertDialogCancel>
            <GhostButton onClick={() => { const p = pendingProceed; setPendingProceed(null); setConfirmExit(false); if (p) p(); else onCancel(); }} className="h-9 text-[13px]">Descartar</GhostButton>
            <PrimaryButton onClick={() => { setPendingProceed(null); setConfirmExit(false); handleSave(); }} className="h-9 text-[13px]">Salvar e sair</PrimaryButton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
