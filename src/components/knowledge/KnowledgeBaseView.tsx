import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { PageHeader } from '@/components/layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Plus, BookOpen, FileText, Search, Upload, Trash2, Edit, Brain, CheckCircle, AlertCircle, Clock, File, RefreshCw } from 'lucide-react';
import { useKnowledgeBase, CATEGORIES, CATEGORY_LABELS } from '@/hooks/integrations/useKnowledgeBase';
import type { KBFile } from '@/hooks/integrations/useKnowledgeBase';

const statusIcon = (status: string) => {
  if (status === 'completed') return <CheckCircle className="w-3.5 h-3.5 text-success" />;
  if (status === 'processing') return <Clock className="w-3.5 h-3.5 text-warning animate-spin" />;
  return <AlertCircle className="w-3.5 h-3.5 text-muted-foreground" />;
};

/** Motivo legível da falha de processamento — texto fixo, sem expor o conteúdo do arquivo. */
const MOTIVO_FALHA = 'Falha no processamento: não foi possível extrair o texto deste arquivo. Reprocesse ou exclua o arquivo.';

export function KnowledgeBaseView() {
  // CT-70 — com "reduzir movimento" ligado, os cards entram já no estado final.
  const prefersReducedMotion = useReducedMotion();
  const { articles, files, loading, error, fetchData, saveArticle, deleteArticle, uploadFile, deleteFile, reprocessFile } = useKnowledgeBase();
  // Trava por arquivo: o `ref` barra o segundo clique no MESMO botão antes do
  // re-render (dois cliques no mesmo tick); o estado só pinta o `aria-busy`.
  // Linhas diferentes seguem livres — a ação é por arquivo.
  const deletingRef = useRef<Set<string>>(new Set());
  const reprocessingRef = useRef<Set<string>>(new Set());
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());
  const [reprocessingIds, setReprocessingIds] = useState<Set<string>>(new Set());
  // Excluir é destrutivo e sem volta: o clique na linha só abre o diálogo; a
  // exclusão só sai na confirmação. Guardamos o botão de origem para devolver o foco.
  const [fileToDelete, setFileToDelete] = useState<{ id: string; name: string } | null>(null);
  // Excluir artigo também é destrutivo: mesmo desenho do arquivo, diálogo próprio.
  const [articleToDelete, setArticleToDelete] = useState<{ id: string; title: string } | null>(null);
  const deleteOriginRef = useRef<HTMLButtonElement | null>(null);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('articles');
  const [formTitle, setFormTitle] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formCategory, setFormCategory] = useState('general');
  const [formTags, setFormTags] = useState('');
  const [formPublished, setFormPublished] = useState(true);

  useEffect(() => { fetchData(); }, [fetchData]);

  const openNew = () => { setEditingId(null); setFormTitle(''); setFormContent(''); setFormCategory('general'); setFormTags(''); setFormPublished(true); setShowEditor(true); };
  const openEdit = (a: typeof articles[0]) => { setEditingId(a.id); setFormTitle(a.title); setFormContent(a.content); setFormCategory(a.category); setFormTags(a.tags.join(', ')); setFormPublished(a.is_published); setShowEditor(true); };

  const save = async () => {
    if (!formTitle.trim() || !formContent.trim()) return;
    const ok = await saveArticle({ title: formTitle, content: formContent, category: formCategory, tags: formTags.split(',').map(t => t.trim()).filter(Boolean), is_published: formPublished }, editingId || undefined);
    if (ok) setShowEditor(false);
  };

  const openDeleteDialog = (file: KBFile, origin: HTMLButtonElement | null) => {
    if (deletingRef.current.has(file.id)) return;
    deleteOriginRef.current = origin;
    setFileToDelete({ id: file.id, name: file.file_name });
  };

  const handleDeleteFile = async (id: string) => {
    if (deletingRef.current.has(id)) return;
    deletingRef.current.add(id);
    setDeletingIds(prev => new Set(prev).add(id));
    try {
      await deleteFile(id);
    } finally {
      deletingRef.current.delete(id);
      setDeletingIds(prev => { const next = new Set(prev); next.delete(id); return next; });
    }
  };

  const handleReprocessFile = async (id: string, status: string) => {
    if (reprocessingRef.current.has(id) || status === 'processing') return;
    reprocessingRef.current.add(id);
    setReprocessingIds(prev => new Set(prev).add(id));
    try {
      await reprocessFile(id);
    } finally {
      reprocessingRef.current.delete(id);
      setReprocessingIds(prev => { const next = new Set(prev); next.delete(id); return next; });
    }
  };

  const confirmDeleteFile = () => {
    if (fileToDelete) void handleDeleteFile(fileToDelete.id);
  };

  const confirmDeleteArticle = () => {
    if (articleToDelete) {
      void deleteArticle(articleToDelete.id);
      setArticleToDelete(null);
    }
  };

  const filteredArticles = articles.filter(a => {
    const matchesSearch = !search || a.title.toLowerCase().includes(search.toLowerCase()) || a.content.toLowerCase().includes(search.toLowerCase());
    return matchesSearch && (selectedCategory === 'all' || a.category === selectedCategory);
  });

  // Falha de leitura nao e "base vazia": sem este bloco os contadores iam a zero e a
  // aba de arquivos anunciava "Nenhum arquivo enviado" com a leitura quebrada.
  const kbErrorBlock = (
    <div
      role="alert"
      data-testid="kb-error"
      className="mb-4 rounded-xl border border-destructive/30 bg-destructive/10 p-4 flex flex-col items-start gap-2"
    >
      <div className="flex items-center gap-2 text-destructive">
        <AlertCircle className="w-4 h-4" />
        <p className="text-sm font-semibold">Não foi possível carregar a base de conhecimento</p>
      </div>
      <p className="text-xs text-muted-foreground">
        A leitura dos artigos e dos arquivos falhou, então nenhuma contagem é exibida — zero aqui seria dado inventado.
      </p>
      <Button variant="outline" size="sm" onClick={() => fetchData()}>Tentar novamente</Button>
    </div>
  );

  return (
    <div className="flex flex-col h-full w-full min-w-0">
      <PageHeader title="Base de Conhecimento" subtitle="Treine a IA com documentos e artigos da sua empresa"
        actions={<div className="flex gap-2">
          <label><Button variant="outline" className="gap-2" asChild><span><Upload className="w-4 h-4" /> Upload</span></Button>
            <input type="file" className="hidden" accept=".pdf,.txt,.md,.doc,.docx" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadFile(f); }} /></label>
          <Button onClick={openNew} className="gap-2"><Plus className="w-4 h-4" /> Novo Artigo</Button>
        </div>} />

      {error ? (
        <div className="px-6 pb-6">{kbErrorBlock}</div>
      ) : (<>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 px-6 pb-4">
        {[
          { icon: BookOpen, color: 'bg-primary/20', textColor: 'text-primary', label: 'Artigos', value: articles.length },
          { icon: File, color: 'bg-secondary/20', textColor: 'text-secondary', label: 'Arquivos', value: files.length },
          { icon: CheckCircle, color: 'bg-success/20', textColor: 'text-success', label: 'Publicados', value: articles.filter(a => a.is_published).length },
          { icon: Brain, color: 'bg-primary/20', textColor: 'text-primary', label: 'Indexados', value: articles.filter(a => a.embedding_status === 'completed').length },
        ].map(({ icon: Icon, color, textColor, label, value }) => (
          <Card key={label} className="bg-card/50 border-border/30"><CardContent className="p-4 flex items-center gap-3">
            <div className={`w-10 h-10 rounded-lg ${color} flex items-center justify-center`}><Icon className={`w-5 h-5 ${textColor}`} /></div>
            <div><p className="text-xs text-muted-foreground">{label}</p><p className="text-lg font-bold">{value}</p></div>
          </CardContent></Card>
        ))}
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 px-6">
        <TabsList><TabsTrigger value="articles">Artigos</TabsTrigger><TabsTrigger value="files">Arquivos</TabsTrigger></TabsList>
        <TabsContent value="articles" className="flex-1 mt-4">
          <div className="flex gap-3 mb-4">
            <div className="relative flex-1 max-w-sm"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" /><Input aria-label="Buscar artigos" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar artigos..." className="pl-9" /></div>
            <Select value={selectedCategory} onValueChange={setSelectedCategory}><SelectTrigger className="w-40" aria-label="Filtrar por categoria"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todas</SelectItem>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{CATEGORY_LABELS[c]}</SelectItem>)}</SelectContent></Select>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pb-6 overflow-y-auto">
            <AnimatePresence>{filteredArticles.map((article) => (
              <motion.div key={article.id} layout initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }} animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }} exit={prefersReducedMotion ? undefined : { opacity: 0 }}>
                <Card className="bg-card/50 border-border/30 hover:border-secondary/30 transition-all group h-full"><CardContent className="p-4">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center gap-2">{statusIcon(article.embedding_status)}<Badge variant="outline" className="text-3xs">{CATEGORY_LABELS[article.category] || article.category}</Badge></div>
                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <Button variant="ghost" size="icon" className="h-6 w-6" aria-label={`Editar artigo: ${article.title}`} onClick={() => openEdit(article)}><Edit className="w-3 h-3" /></Button>
                      <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" aria-label={`Excluir artigo: ${article.title}`} onClick={(e) => { deleteOriginRef.current = e.currentTarget; setArticleToDelete({ id: article.id, title: article.title }); }}><Trash2 className="w-3 h-3" /></Button>
                    </div>
                  </div>
                  <h2 className="font-semibold text-sm text-foreground mb-1">{article.title}</h2>
                  <p className="text-xs text-muted-foreground line-clamp-3 mb-3">{article.content}</p>
                  <div className="flex items-center gap-1 flex-wrap">
                    {article.tags.slice(0, 3).map(tag => <Badge key={tag} variant="secondary" className="text-3xs h-4">{tag}</Badge>)}
                    {!article.is_published && <Badge variant="outline" className="text-3xs h-4 text-warning border-warning/30">Rascunho</Badge>}
                  </div>
                </CardContent></Card>
              </motion.div>
            ))}</AnimatePresence>
          </div>
        </TabsContent>
        <TabsContent value="files" className="mt-4">
          <div className="space-y-2 pb-6">
            {files.map(file => (
              <Card key={file.id} className="bg-card/50 border-border/30"><CardContent className="p-3 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-muted/50 flex items-center justify-center"><FileText className="w-5 h-5 text-muted-foreground" /></div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{file.file_name}</p>
                  <p className="text-xs text-muted-foreground">{file.file_size ? `${(file.file_size / 1024).toFixed(1)} KB` : 'N/A'} • {new Date(file.created_at).toLocaleDateString('pt-BR')}</p>
                  {file.processing_status === 'failed' && (
                    <p role="status" className="text-xs text-destructive mt-0.5">{MOTIVO_FALHA}</p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {statusIcon(file.processing_status)}
                  <Badge variant="outline" className="text-3xs">{file.processing_status}</Badge>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1 text-secondary"
                    aria-label={`Reprocessar arquivo: ${file.file_name}`}
                    aria-busy={reprocessingIds.has(file.id) ? 'true' : undefined}
                    disabled={file.processing_status === 'processing' || reprocessingIds.has(file.id)}
                    onClick={() => handleReprocessFile(file.id, file.processing_status)}
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Reprocessar
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-destructive"
                    aria-label={`Excluir arquivo: ${file.file_name}`}
                    aria-busy={deletingIds.has(file.id) ? 'true' : undefined}
                    disabled={deletingIds.has(file.id)}
                    onClick={(e) => openDeleteDialog(file, e.currentTarget)}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </CardContent></Card>
            ))}
            {files.length === 0 && <div className="text-center py-12 text-muted-foreground"><Upload className="w-10 h-10 mx-auto mb-3 opacity-30" /><p className="text-sm">Nenhum arquivo enviado</p></div>}
          </div>
        </TabsContent>
      </Tabs>
      </>)}

      <Dialog open={showEditor} onOpenChange={setShowEditor}>
        <DialogContent aria-describedby={undefined} size="xl">
          <DialogHeader><DialogTitle>{editingId ? 'Editar Artigo' : 'Novo Artigo'}</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div><Label>Título *</Label><Input aria-label="Título" value={formTitle} onChange={(e) => setFormTitle(e.target.value)} placeholder="Título do artigo" /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Categoria</Label><Select value={formCategory} onValueChange={setFormCategory}><SelectTrigger aria-label="Categoria"><SelectValue /></SelectTrigger><SelectContent>{CATEGORIES.map(c => <SelectItem key={c} value={c}>{CATEGORY_LABELS[c]}</SelectItem>)}</SelectContent></Select></div>
              <div><Label>Tags (separadas por vírgula)</Label><Input aria-label="Tags (separadas por vírgula)" value={formTags} onChange={(e) => setFormTags(e.target.value)} placeholder="tag1, tag2" /></div>
            </div>
            <div><Label>Conteúdo *</Label><Textarea aria-label="Conteúdo" value={formContent} onChange={(e) => setFormContent(e.target.value)} rows={12} placeholder="Escreva o conteúdo do artigo..." className="font-mono text-sm" /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setShowEditor(false)}>Cancelar</Button><Button onClick={save}>{editingId ? 'Salvar' : 'Criar'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Excluir arquivo é destrutivo: o clique na linha só abre este diálogo. */}
      <AlertDialog open={fileToDelete !== null} onOpenChange={(next) => { if (!next) setFileToDelete(null); }}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            // Devolve o foco ao botão de origem (Radix desmonta o conteúdo e, sem
            // isso, o foco cairia no `body`).
            event.preventDefault();
            const origem = deleteOriginRef.current;
            if (origem && origem.isConnected) origem.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir arquivo da base?</AlertDialogTitle>
            <AlertDialogDescription>
              O arquivo <strong>{fileToDelete?.name}</strong> sai da base de conhecimento e o objeto correspondente é removido do armazenamento. O artigo gerado a partir dele também é excluído e deixa de alimentar a IA. Não pode ser desfeito.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={confirmDeleteFile}>
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Excluir artigo é destrutivo: o clique na linha só abre este diálogo. */}
      <AlertDialog open={articleToDelete !== null} onOpenChange={(next) => { if (!next) setArticleToDelete(null); }}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            const origem = deleteOriginRef.current;
            if (origem && origem.isConnected) origem.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir artigo?</AlertDialogTitle>
            <AlertDialogDescription>
              O artigo <strong>{articleToDelete?.title}</strong> sai da base de conhecimento. Não pode ser desfeito.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive hover:bg-destructive/90" onClick={confirmDeleteArticle}>
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
