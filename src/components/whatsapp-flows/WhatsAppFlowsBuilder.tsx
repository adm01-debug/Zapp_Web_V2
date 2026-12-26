import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { toast } from '@/hooks/ui/use-toast';
import { motion, useReducedMotion } from 'framer-motion';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Plus, Workflow, Trash2, Edit, Eye, 
  Type, ListChecks, CalendarDays, ToggleLeft,
  ChevronDown, Send
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { FlowComponentPreview } from './FlowComponentPreview';
import type { FlowComponent } from './FlowComponentPreview';

interface FlowScreen {
  id: string;
  title: string;
  layout: FlowComponent[];
}

interface WhatsAppFlow {
  id: string;
  name: string;
  description: string | null;
  flow_json: Json;
  screens: FlowScreen[];
  status: string;
  whatsapp_flow_id: string | null;
  // `published_at` só é preenchido quando o flow foi publicado de verdade no
  // WhatsApp. É o sinal real de publicação (o `status` sozinho nunca é alterado,
  // porque não há ação de publicar nem Edge Function).
  published_at: string | null;
  created_at: string;
}

const COMPONENT_TYPES = [
  { type: 'TextHeading', label: 'Título', icon: Type },
  { type: 'TextBody', label: 'Texto', icon: Type },
  { type: 'TextInput', label: 'Campo de Texto', icon: Type },
  { type: 'TextArea', label: 'Área de Texto', icon: Type },
  { type: 'DatePicker', label: 'Data', icon: CalendarDays },
  { type: 'RadioButtonsGroup', label: 'Escolha Única', icon: ToggleLeft },
  { type: 'CheckboxGroup', label: 'Múltipla Escolha', icon: ListChecks },
  { type: 'Dropdown', label: 'Dropdown', icon: ChevronDown },
  { type: 'Footer', label: 'Botão de Ação', icon: Send },
] as const;

export function WhatsAppFlowsBuilder() {
  // CT-70 — com "reduzir movimento" ligado, os cards entram já no estado final.
  const prefersReducedMotion = useReducedMotion();
  const [flows, setFlows] = useState<WhatsAppFlow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selectedFlow, setSelectedFlow] = useState<WhatsAppFlow | null>(null);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [editingScreen, setEditingScreen] = useState<number>(0);
  const [previewMode, setPreviewMode] = useState(false);
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  // Exclusão de flow é irreversível: o clique na lixeira abre a confirmação e
  // só o "Excluir" do diálogo chama `deleteFlow` (cancelar não apaga nada).
  const [pendingDelete, setPendingDelete] = useState<WhatsAppFlow | null>(null);

  const fetchFlows = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from('whatsapp_flows').select('*').order('created_at', { ascending: false });
    // Erro de leitura não pode virar "lista vazia": mostra o erro e sinaliza o
    // estado para a tela não anunciar "Nenhum WhatsApp Flow" por engano.
    if (error) {
      setLoadError(true);
      toast({ title: 'Erro ao carregar os flows', description: error.message, variant: 'destructive' });
      setLoading(false);
      return;
    }
    setLoadError(false);
    if (data) {
      setFlows(data.map((f) => ({
        ...f,
        screens: (Array.isArray(f.screens) ? f.screens : []) as unknown as FlowScreen[],
      })) as WhatsAppFlow[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => { fetchFlows(); }, [fetchFlows]);

  const createFlow = async () => {
    if (!formName.trim()) return;
    const defaultScreens: FlowScreen[] = [{
      id: crypto.randomUUID(), title: 'Tela 1',
      layout: [
        { id: crypto.randomUUID(), type: 'TextHeading', text: 'Bem-vindo' },
        { id: crypto.randomUUID(), type: 'TextBody', text: 'Preencha o formulário abaixo.' },
        { id: crypto.randomUUID(), type: 'Footer', label: 'Continuar' },
      ],
    }];
    const { error } = await supabase.from('whatsapp_flows').insert({
      name: formName, description: formDescription || null,
      screens: defaultScreens as unknown as Json,
    });
    if (error) { toast({ title: 'Erro', description: error.message, variant: 'destructive' }); return; }
    toast({ title: 'Flow criado!' });
    setShowCreateDialog(false); setFormName(''); setFormDescription('');
    fetchFlows();
  };

  const deleteFlow = async (id: string) => {
    // R2-API-053: o DELETE era descartado e a remoção era anunciada mesmo com error.
    const { error } = await supabase.from('whatsapp_flows').delete().eq('id', id);
    if (error) {
      toast({ title: 'Erro ao remover flow', description: error.message, variant: 'destructive' });
      return;
    }
    if (selectedFlow?.id === id) setSelectedFlow(null);
    toast({ title: 'Flow removido' }); fetchFlows();
  };

  const updateFlowScreens = async (screens: FlowScreen[]) => {
    if (!selectedFlow) return;
    const flowId = selectedFlow.id;
    // Salvar só confirma depois de gravar: escreve PRIMEIRO e só aplica o estado
    // (selectedFlow + lista) quando o banco aceitou. Antes a UI atualizava
    // otimisticamente e o erro era descartado, então uma falha parecia sucesso.
    const { error } = await supabase
      .from('whatsapp_flows')
      .update({ screens: screens as unknown as Json })
      .eq('id', flowId);
    if (error) {
      toast({ title: 'Erro ao salvar o flow', description: error.message, variant: 'destructive' });
      return;
    }
    setSelectedFlow((prev) => (prev && prev.id === flowId ? { ...prev, screens } : prev));
    // R2-API-050: mantém a lista em sincronia. Sem isto, reabrir o flow pelo card
    // usava a cópia VELHA de `flows` e a edição seguinte gravava por cima do banco,
    // apagando as telas salvas desde a primeira edição.
    setFlows((prev) => prev.map((f) => (f.id === flowId ? { ...f, screens } : f)));
  };

  const addScreen = () => {
    if (!selectedFlow) return;
    void updateFlowScreens([...selectedFlow.screens, {
      id: crypto.randomUUID(), title: `Tela ${selectedFlow.screens.length + 1}`,
      layout: [
        { id: crypto.randomUUID(), type: 'TextHeading' as const, text: 'Nova Tela' },
        { id: crypto.randomUUID(), type: 'Footer' as const, label: 'Continuar' },
      ],
    }]);
  };

  const addComponent = (type: string) => {
    if (!selectedFlow) return;
    // Cópia imutável da tela editada: sem isto o splice/push mutava o array de
    // `layout` compartilhado com o estado anterior (e com a lista `flows`).
    const screens = selectedFlow.screens.map((s, i) =>
      i === editingScreen ? { ...s, layout: [...s.layout] } : s,
    );
    const newComp: FlowComponent = {
      id: crypto.randomUUID(), type: type as FlowComponent['type'],
      label: type === 'Footer' ? 'Enviar' : undefined,
      name: ['TextInput', 'TextArea', 'DatePicker', 'RadioButtonsGroup', 'CheckboxGroup', 'Dropdown'].includes(type) ? `field_${Date.now()}` : undefined,
      text: ['TextHeading', 'TextSubheading', 'TextBody'].includes(type) ? 'Texto aqui' : undefined,
      options: ['RadioButtonsGroup', 'CheckboxGroup', 'Dropdown'].includes(type) ? [{ id: '1', title: 'Opção 1' }, { id: '2', title: 'Opção 2' }] : undefined,
    };
    const footerIdx = screens[editingScreen].layout.findIndex(c => c.type === 'Footer');
    if (footerIdx >= 0) screens[editingScreen].layout.splice(footerIdx, 0, newComp);
    else screens[editingScreen].layout.push(newComp);
    void updateFlowScreens(screens);
  };

  const removeComponent = (compIdx: number) => {
    if (!selectedFlow) return;
    const screens = selectedFlow.screens.map((s, i) =>
      i === editingScreen ? { ...s, layout: s.layout.filter((_, j) => j !== compIdx) } : s,
    );
    void updateFlowScreens(screens);
  };

  if (!selectedFlow) {
    return (
      <div className="flex flex-col h-full w-full min-w-0">
        <PageHeader title="WhatsApp Flows" subtitle="Crie formulários e fluxos interativos nativos do WhatsApp"
          actions={<Button onClick={() => setShowCreateDialog(true)} className="gap-2"><Plus className="w-4 h-4" /> Novo Flow</Button>} />
        <div className="flex-1 overflow-y-auto px-6 pb-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {flows.map((flow) => (
              <motion.div key={flow.id} initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }} animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}>
                <Card className="bg-card/50 border-border/30 hover:border-secondary/30 transition-all cursor-pointer group"
                  onClick={() => { setSelectedFlow(flow); setEditingScreen(0); }}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div className="w-10 h-10 rounded-lg bg-primary/20 flex items-center justify-center"><Workflow className="w-5 h-5 text-primary" /></div>
                      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" onClick={(e) => { e.stopPropagation(); setPendingDelete(flow); }} aria-label="Excluir flow"><Trash2 className="w-3 h-3" /></Button>
                      </div>
                    </div>
                    <h3 className="font-semibold text-sm mb-1">{flow.name}</h3>
                    <p className="text-xs text-muted-foreground line-clamp-2">{flow.description || 'Sem descrição'}</p>
                    <div className="flex items-center gap-2 mt-3">
                      <Badge variant="outline" className="text-3xs">{flow.screens.length} telas</Badge>
                      <Badge variant={flow.status === 'published' && flow.published_at ? 'default' : 'secondary'} className="text-3xs">{flow.status === 'published' && flow.published_at ? 'Publicado' : 'Rascunho'}</Badge>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
          {loadError && !loading && (
            <div role="alert" className="text-center py-16 text-muted-foreground">
              <Workflow className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p className="font-medium">Não foi possível carregar os WhatsApp Flows</p>
              <p className="text-sm">Tente novamente em instantes.</p>
            </div>
          )}
          {flows.length === 0 && !loading && !loadError && (
            <div className="text-center py-16 text-muted-foreground">
              <Workflow className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p className="font-medium">Nenhum WhatsApp Flow</p>
              <p className="text-sm">Crie formulários nativos para coletar dados no WhatsApp</p>
            </div>
          )}
        </div>
        <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
          <DialogContent aria-describedby={undefined}>
            <DialogHeader><DialogTitle>Novo WhatsApp Flow</DialogTitle></DialogHeader>
            <div className="space-y-4">
              <div><Label>Nome *</Label><Input aria-label="Nome" value={formName} onChange={(e) => setFormName(e.target.value)} placeholder="Ex: Cadastro de Lead" /></div>
              <div><Label>Descrição</Label><Textarea aria-label="Descrição" value={formDescription} onChange={(e) => setFormDescription(e.target.value)} rows={2} /></div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowCreateDialog(false)}>Cancelar</Button>
              <Button onClick={createFlow}>Criar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog open={pendingDelete !== null} onOpenChange={(open) => { if (!open) setPendingDelete(null); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Excluir flow?</AlertDialogTitle>
              <AlertDialogDescription>
                {pendingDelete ? <>O flow <span className="font-semibold text-foreground">&quot;{pendingDelete.name}&quot;</span> será removido. </> : null}
                Esta ação não pode ser desfeita.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => { if (pendingDelete) void deleteFlow(pendingDelete.id); setPendingDelete(null); }}
              >Excluir</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    );
  }

  const currentScreen = selectedFlow.screens[editingScreen];

  return (
    <div className="flex flex-col h-full w-full min-w-0">
      <PageHeader title={selectedFlow.name} subtitle="Editor de WhatsApp Flow"
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setSelectedFlow(null)}>← Voltar</Button>
            <Button variant="outline" onClick={() => setPreviewMode(!previewMode)} className="gap-2">
              {previewMode ? <Edit className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              {previewMode ? 'Editar' : 'Preview'}
            </Button>
            <Button onClick={addScreen} variant="outline" className="gap-2"><Plus className="w-4 h-4" /> Tela</Button>
          </div>
        } />
      <div className="flex-1 flex overflow-hidden px-6 pb-6 gap-4">
        <div className="w-48 flex-shrink-0 space-y-2 overflow-y-auto">
          {selectedFlow.screens.map((screen, idx) => (
            <button key={screen.id} onClick={() => setEditingScreen(idx)}
              className={cn("w-full text-left p-3 rounded-lg border transition-all text-sm",
                idx === editingScreen ? "border-secondary bg-secondary/10 text-secondary" : "border-border/30 bg-card/30 text-muted-foreground hover:border-border")}>
              <div className="font-medium">{screen.title}</div>
              <div className="text-3xs mt-0.5">{screen.layout.length} componentes</div>
            </button>
          ))}
        </div>
        <div className="flex-1 flex gap-4">
          {!previewMode && (
            <div className="w-52 flex-shrink-0 space-y-1 overflow-y-auto">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-2">Componentes</p>
              {COMPONENT_TYPES.map(({ type, label, icon: Icon }) => (
                <button key={type} onClick={() => addComponent(type)}
                  className="w-full flex items-center gap-2 p-2 rounded-lg text-left text-sm hover:bg-muted/50 transition-colors text-foreground">
                  <Icon className="w-4 h-4 text-muted-foreground" />{label}
                </button>
              ))}
            </div>
          )}
          <div className="flex-1 flex items-start justify-center">
            <div className="w-[320px] bg-card border border-border/30 rounded-token-2xl p-2 shadow-xl">
              <div className="bg-background rounded-token-2xl overflow-hidden">
                <div className="h-8 bg-primary/10 flex items-center justify-center">
                  <span className="text-3xs text-muted-foreground font-medium">{currentScreen?.title}</span>
                </div>
                <div className="p-4 space-y-3 min-h-[400px]">
                  {currentScreen?.layout.map((comp, idx) => (
                    <FlowComponentPreview key={comp.id} comp={comp} preview={previewMode} onRemove={() => removeComponent(idx)} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
