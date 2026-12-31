import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { log } from '@/lib/logger';
import { Sparkles, Loader2, Check, MessageCircle, HelpCircle, X, AlertTriangle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { HOVER_REVEAL } from './hoverActions';
import { useToast } from '@/hooks/ui/use-toast';
import { useAiRequestGeneration } from '@/lib/aiRequest/context';
import { mascararParaIA } from '@/hooks/copilot/useDataMasking';
import { TransparencyLabel } from '@/components/copilot/TransparencyLabel';
import { registrarDesfechoDaSugestao } from '@/lib/aiSuggestionOutcome';

/**
 * SL-063 — chips de tom da sugestão. Cada clique RE-GERA a sugestão pedindo o
 * tom ao endpoint. O `ai-suggest-reply` não tem campo `tone` (o schema não o
 * conhece e descartaria o campo em silêncio), então o tom viaja pelo `context`,
 * que é o campo de texto livre que o handler injeta no prompt do modelo.
 */
const TONE_CHIPS = [
  { key: 'mais-formal', label: 'Mais formal', prompt: 'Use tom mais formal, profissional e corporativo.' },
  { key: 'mais-casual', label: 'Mais casual', prompt: 'Use tom mais casual, leve e informal.' },
  { key: 'mais-curta', label: 'Mais curta', prompt: 'Seja mais curto: direto ao ponto, com menos palavras.' },
  { key: 'mais-detalhada', label: 'Mais detalhada', prompt: 'Traga mais detalhes e contexto, de forma completa e explicativa.' },
] as const;

type ToneChipKey = typeof TONE_CHIPS[number]['key'];

/**
 * IA-074 — texto do aviso, por tipo de promessa. Espelha
 * `AI074_AVISO_NAO_CONFIRMADO` em `supabase/functions/_shared/ai-verificador-promessas.ts`
 * (a Edge não é importável pelo bundle); divergir aqui é aviso errado na tela.
 */
const AVISO_PROMESSA: Record<SuggestionPromise, string> = {
  estoque: 'Promete disponibilidade em estoque sem confirmação do sistema. Confira antes de enviar.',
  entrega: 'Promete prazo ou data de entrega sem confirmação do sistema. Confira antes de enviar.',
  desconto: 'Promete desconto ou condição comercial sem confirmação. Confira antes de enviar.',
};

interface Message {
  id: string;
  content: string;
  sender: 'user' | 'agent' | 'contact';
  timestamp: Date;
}

interface Suggestion {
  type: 'direct' | 'empathetic' | 'followup';
  text: string;
  emoji: string;
  source?: string | null;
}

/**
 * IA-074 — promessa que o servidor não conseguiu confirmar contra fonte. O
 * verificador marca a sugestão e a interface é OBRIGADA a avisar antes do envio:
 * sem o aviso, o atendente manda "tem em estoque" sem nada confirmar.
 */
type SuggestionPromise = 'estoque' | 'entrega' | 'desconto';

/** IA-074 — dado do Catálogo para o produto citado na conversa. */
interface CatalogFact {
  sku: string;
  name: string;
  stock: number | null;
  out_of_stock: boolean;
  lead_time_days: number | null;
  price: number | null;
}

/** Só o que interessa às promessas feitas: estoque, prazo de produção e preço de tabela. */
function descreverProduto(p: CatalogFact, promessas: SuggestionPromise[]): string {
  const partes: string[] = [];
  if (promessas.includes('estoque')) {
    if (p.out_of_stock || p.stock === 0) partes.push('sem estoque');
    else partes.push(p.stock === null ? 'estoque não informado' : `${p.stock.toLocaleString('pt-BR')} em estoque`);
  }
  if (promessas.includes('entrega')) {
    partes.push(p.lead_time_days === null ? 'prazo de produção não informado' : `produção em ${p.lead_time_days} ${p.lead_time_days === 1 ? 'dia' : 'dias'}, sem o frete`);
  }
  if (promessas.includes('desconto')) {
    partes.push(p.price === null ? 'preço não informado' : `preço de tabela ${p.price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}`);
  }
  return `${p.sku} ${p.name}: ${partes.join(' · ')}`;
}

interface AISuggestionsProps {
  messages: Message[];
  contactName: string;
  contactId?: string;
  onSelectSuggestion: (text: string) => void;
}

export function AISuggestions({ messages, contactName, contactId, onSelectSuggestion }: AISuggestionsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  // IA-074 — conferência de promessas vinda do servidor, na ordem das sugestões.
  const [promises, setPromises] = useState<Array<{ unverified: SuggestionPromise[] }>>([]);
  const [catalog, setCatalog] = useState<CatalogFact[]>([]);
  const [activeTone, setActiveTone] = useState<ToneChipKey | null>(null);
  const { toast } = useToast();

  // IA-048 — a sugestão pertence ao contato de origem. Sem reset por contato, a
  // sugestão do contato A sobrevive à troca e "Usar" insere o texto de A no
  // rascunho de B. A versão inclui só o contato (não há período aqui) e NUNCA
  // as mensagens vivas.
  const {
    begin: beginRequest,
    isCurrent: isRequestCurrent,
    invalidate: invalidateRequests,
  } = useAiRequestGeneration({ contactId: contactId ?? '', periodKey: 'current' });

  // IA-060 — a geração em tela guarda o que a RPC de utilidade precisa saber:
  // de qual requisição veio, quanto demorou e se a decisão já foi registrada.
  const geracaoRef = useRef<{ requestId: string; contactId: string | null; startedAt: number } | null>(null);
  const desfechoRegistradoRef = useRef(false);
  // Espelho de suggestions para as decisões registradas fora do ciclo de render.
  const sugestoesVisiveisRef = useRef<Suggestion[]>([]);

  /**
   * IA-060 — registra o desfecho e impede contagem dupla: o cleanup de desmontar
   * roda depois do clique que fecha o painel, e sem a trava um aceite viraria
   * também um descarte.
   */
  const registrarDesfecho = (
    event: 'accepted' | 'discarded',
    extra: { suggestionIndex?: number; suggestionType?: string; discardReason?: 'fechou' | 'regerou' | 'trocou_contato' | 'desmontou' },
  ) => {
    const geracao = geracaoRef.current;
    if (!geracao || desfechoRegistradoRef.current) return;
    desfechoRegistradoRef.current = true;
    geracaoRef.current = null;
    registrarDesfechoDaSugestao({
      requestId: geracao.requestId,
      event,
      contactId: geracao.contactId,
      ...extra,
      ...(event === 'accepted' ? { latencyMs: Math.max(0, Date.now() - geracao.startedAt) } : {}),
    });
  };

  useEffect(() => {
    // Troca de contato invalida a requisição em voo e zera as sugestões do
    // contato anterior — o painel pode continuar aberto, mas nunca mostra nem
    // deixa "Usar" aplicar um texto que pertence a outro contato.
    // IA-060: sugestão do contato anterior que some da tela conta como descarte.
    if (sugestoesVisiveisRef.current.length > 0) registrarDesfecho('discarded', { discardReason: 'trocou_contato' });
    invalidateRequests();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset de estado ancorado na identidade do contato; o hook de geração já vive fora do React.
    setSuggestions([]);
    sugestoesVisiveisRef.current = [];
    setIsLoading(false);
  }, [contactId, invalidateRequests]);

  useEffect(() => {
    // Desmontar (troca de aba) também descarta resposta que ainda não chegou.
    // IA-060: sugestão visível que desaparece com o desmonte conta como descarte.
    return () => {
      invalidateRequests();
      if (desfechoRegistradoRef.current || !geracaoRef.current) return;
      if (sugestoesVisiveisRef.current.length === 0) { geracaoRef.current = null; return; }
      const geracao = geracaoRef.current;
      desfechoRegistradoRef.current = true;
      geracaoRef.current = null;
      registrarDesfechoDaSugestao({
        requestId: geracao.requestId,
        event: 'discarded',
        contactId: geracao.contactId,
        discardReason: 'desmontou',
      });
    };
  }, [invalidateRequests]);

  const fetchSuggestions = async (tone: ToneChipKey | null) => {
    if (messages.length === 0) {
      toast({
        title: "Sem mensagens",
        description: "É necessário ter mensagens na conversa para gerar sugestões.",
        variant: "destructive"
      });
      return;
    }

    // IA-060 — sugestões na tela substituídas por outra geração = descarte "regerou".
    if (sugestoesVisiveisRef.current.length > 0) registrarDesfecho('discarded', { discardReason: 'regerou' });

    const request = beginRequest();
    const previousTone = activeTone;
    setActiveTone(tone);
    setIsLoading(true);
    setIsOpen(true);

    // SL-063 — o tom pedido pelo chip entra no `context` (único campo de texto
    // livre que o `ai-suggest-reply` injeta no prompt). Sem tom, a requisição
    // sai exatamente como antes.
    const toneChip = tone ? TONE_CHIPS.find((chip) => chip.key === tone) : undefined;

    try {
      const { data, error } = await supabase.functions.invoke('ai-suggest-reply', {
        body: {
          // CV-114 / LGPD em transito: documento e cartao NAO saem do sistema
          // para o provedor de IA. `mascararParaIA` mascara cpf, cnpj e cartao
          // e deixa telefone, e-mail e CEP intactos de proposito -- a IA usa
          // esses para contexto, e o telefone ja e o canal da conversa.
          messages: messages.slice(-10).map(m => ({
            content: mascararParaIA(m.content),
            sender: m.sender
          })),
          contactName,
          contactId,
          ...(toneChip ? { context: `Tom da sugestão — ${toneChip.label}: ${toneChip.prompt}` } : {}),
          // IA-051 — o id do clique (IA-048) viaja junto para o log de consumo
          // poder responder de qual requisição veio o gasto. É uuid opaco: nada
          // de conteúdo de conversa nem de contato.
          requestId: request.requestId,
        }
      });

      // IA-048 — checagem DEPOIS do await: resposta de contato antigo é descartada.
      if (!isRequestCurrent(request)) return;
      if (error) throw error;

      // IA-079 — resposta vazia ou fora do formato é erro, não painel vazio.
      // (O servidor já devolve 502 nesse caso; esta é a proteção do cliente.)
      if (!Array.isArray(data?.suggestions) || data.suggestions.length === 0) {
        throw new Error('A IA não devolveu sugestões. Tente novamente.');
      }
      // IA-060 — registra a geração do clique (id opaco + contagem), sem texto.
      desfechoRegistradoRef.current = false;
      geracaoRef.current = { requestId: request.requestId, contactId: contactId ?? null, startedAt: Date.now() };
      registrarDesfechoDaSugestao({
        requestId: request.requestId,
        event: 'generated',
        contactId,
        suggestionCount: data.suggestions.length,
      });

      setSuggestions(data.suggestions);
      sugestoesVisiveisRef.current = data.suggestions;
      // IA-074: resposta antiga do servidor (sem o campo) deixa a lista vazia —
      // a ausência de conferência não vira "confirmado".
      setPromises(
        Array.isArray(data?.promises) && data.promises.length === data.suggestions.length
          ? data.promises.map((p: { unverified?: SuggestionPromise[] }) => ({ unverified: p?.unverified ?? [] }))
          : data.suggestions.map(() => ({ unverified: [] as SuggestionPromise[] })),
      );
      setCatalog(Array.isArray(data?.catalog) ? data.catalog : []);
    } catch (err) {
      if (!isRequestCurrent(request)) return;
      const error = err instanceof Error ? err : new Error('Unknown error');
      log.error('Error fetching suggestions:', error);
      // Geração falhou: o chip não pode continuar marcado como se o tom tivesse
      // sido aplicado na tela.
      setActiveTone(previousTone);
      toast({
        title: "Erro ao gerar sugestões",
        description: error.message || "Tente novamente mais tarde.",
        variant: "destructive"
      });
      setIsOpen(false);
    } finally {
      if (isRequestCurrent(request)) setIsLoading(false);
    }
  };

  const handleSelect = (suggestion: Suggestion, index: number) => {
    // IA-060 — aceite antes de fechar: índice e tipo da opção escolhida, sem o texto.
    registrarDesfecho('accepted', { suggestionIndex: index, suggestionType: suggestion.type });
    onSelectSuggestion(suggestion.text);
    setIsOpen(false);
    setSuggestions([]);
    sugestoesVisiveisRef.current = [];
    setPromises([]);
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'direct': return <Check className="h-4 w-4" />;
      case 'empathetic': return <MessageCircle className="h-4 w-4" />;
      case 'followup': return <HelpCircle className="h-4 w-4" />;
      default: return <Sparkles className="h-4 w-4" />;
    }
  };

  const getLabel = (type: string) => {
    switch (type) {
      case 'direct': return 'Direta';
      case 'empathetic': return 'Empática';
      case 'followup': return 'Follow-up';
      default: return type;
    }
  };

  return (
    <div className="relative">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => fetchSuggestions(null)}
        disabled={isLoading}
        className="relative text-primary hover:text-primary/80 hover:bg-primary/10"
        title="Sugestões de IA"
      >
        {isLoading ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <Sparkles className="h-5 w-5" />
        )}
      </Button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className="absolute bottom-full right-0 mb-2 w-80 bg-card border border-border rounded-xl shadow-xl overflow-hidden z-50"
          >
             <div className="flex items-center justify-between p-3 border-b border-border bg-muted/50">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-primary" />
                <span className="font-medium text-sm">Copilot IA</span>
                <Badge variant="secondary" className="text-3xs">KB</Badge>
                {/* CV-118: o vendedor tem de ver que a sugestao e de IA e que
                    nada sai sozinho. O selo existia sem nenhum consumidor. */}
                <TransparencyLabel variant="badge" sourceLabel="IA" showNotAutoSent />
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Fechar sugestões"
                className="h-6 w-6 [@media(pointer:coarse)]:min-w-[44px] [@media(pointer:coarse)]:min-h-[44px]"
                onClick={() => {
                  // IA-060 — fechar com sugestão na tela é descarte explícito.
                  if (sugestoesVisiveisRef.current.length > 0) registrarDesfecho('discarded', { discardReason: 'fechou' });
                  setIsOpen(false);
                }}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="p-2 max-h-64 overflow-y-auto">
              {isLoading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="flex flex-col items-center gap-2">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                    <span className="text-sm text-muted-foreground">Gerando sugestões...</span>
                  </div>
                </div>
              ) : suggestions.length > 0 ? (
                <div className="space-y-2">
                  {suggestions.map((suggestion, index) => (
                    <motion.button
                      key={index}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.1 }}
                      onClick={() => handleSelect(suggestion, index)}
                      className="w-full text-left p-3 rounded-lg bg-background hover:bg-primary/10 border border-transparent hover:border-primary/30 transition-all group"
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-primary">{getIcon(suggestion.type)}</span>
                        <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                          {getLabel(suggestion.type)}
                        </span>
                        <span className={`ml-auto ${HOVER_REVEAL} transition-opacity text-xs text-primary`}>
                          Usar ↵
                        </span>
                      </div>
                      <p className="text-sm text-foreground line-clamp-3">
                        {suggestion.emoji} {suggestion.text}
                      </p>
                      {suggestion.source && (
                        <p className="text-3xs text-primary/70 mt-1 flex items-center gap-1">
                          📚 Fonte: {suggestion.source}
                        </p>
                      )}
                      {promises[index]?.unverified.length > 0 && (
                        <div
                          data-testid="ia074-aviso-promessa"
                          className="mt-2 flex items-start gap-1.5 rounded-md border border-warning/40 bg-warning/10 px-2 py-1.5"
                        >
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-warning" aria-hidden="true" />
                          <span className="text-3xs leading-relaxed text-foreground">
                            {promises[index].unverified.map((t) => AVISO_PROMESSA[t]).join(' ')}
                            {catalog.map((produto) => (
                              <span key={produto.sku} data-testid="ia074-dado-catalogo" className="mt-1 block font-medium">
                                No catálogo: {descreverProduto(produto, promises[index].unverified)}
                              </span>
                            ))}
                          </span>
                        </div>
                      )}
                    </motion.button>
                  ))}
                </div>
              ) : (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  Clique para gerar sugestões
                </div>
              )}
            </div>

            {suggestions.length > 0 && (
              // SL-063 — rodapé de tons: cada chip re-gera a sugestão pedindo o
              // tom ao endpoint (não é reescrita local). Sem sugestão na tela
              // não há o que regenerar, então o rodapé só aparece com resultado.
              <div
                role="group"
                aria-label="Tom da sugestão"
                className="flex flex-wrap items-center gap-1.5 p-2 border-t border-border bg-muted/20"
              >
                {TONE_CHIPS.map((chip) => {
                  const isActive = activeTone === chip.key;
                  return (
                    <button
                      key={chip.key}
                      type="button"
                      aria-pressed={isActive}
                      disabled={isLoading}
                      onClick={() => fetchSuggestions(isActive ? null : chip.key)}
                      className={`h-7 px-2.5 rounded-lg border text-xs transition-colors ${
                        isActive
                          ? 'border-primary bg-primary text-primary-foreground font-medium'
                          : 'border-border bg-muted/40 text-muted-foreground hover:text-foreground hover:bg-muted/60'
                      } disabled:opacity-40 disabled:cursor-not-allowed`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
