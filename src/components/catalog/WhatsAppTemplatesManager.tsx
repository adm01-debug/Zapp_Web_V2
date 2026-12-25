import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Plus, Edit2, Trash2, Copy, Eye, Search, FileText, Send, CheckCircle2, Clock, XCircle, Loader2, Variable, Globe } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import {
  useWhatsAppTemplates, TEMPLATE_CATEGORIES, TEMPLATE_LANGUAGES,
  STATUS_BADGES, EMPTY_TEMPLATE, type WhatsAppTemplate,
} from '@/hooks/integrations/useWhatsAppTemplates';
import { useUserRole } from '@/hooks/system/useUserRole';
import { MetaTemplatesDialog } from './MetaTemplatesDialog';
import { SendTemplateDialog } from './SendTemplateDialog';
import { useIsUnsupported } from '@/hooks/evolution/useUnsupportedActions';

const STATUS_ICONS: Record<string, React.ElementType> = {
  CheckCircle2, Clock, XCircle, FileText,
};

export function WhatsAppTemplatesManager() {
  const {
    templates, loading, search, setSearch,
    filterCategory, setFilterCategory, filterStatus, setFilterStatus,
    isDialogOpen, setIsDialogOpen, isPreviewOpen, setIsPreviewOpen,
    editingTemplate, setEditingTemplate, previewTemplate, previewVariables, setPreviewVariables,
    isSaving, handleContentChange, handleSave, handleDelete, handleDuplicate,
    handlePreview, renderPreviewContent, openNew, openEdit,
  } = useWhatsAppTemplates();

  // A RLS permite escrita a admin e supervisor; agentes podem apenas consultar.
  // O gate acompanha essa permissão para não oferecer ações que falhariam no banco.
  const { isSupervisor: canWrite } = useUserRole();

  // CT-70 — com "reduzir movimento" ligado, as linhas aparecem sem fade.
  const prefersReducedMotion = useReducedMotion();

  // Exclusão de template é irreversível: o clique abre a confirmação e só o
  // "Excluir" do diálogo chama `handleDelete` (cancelar não apaga nada).
  const [pendingDelete, setPendingDelete] = useState<WhatsAppTemplate | null>(null);
  // Templates oficiais na Meta (find/create/delete-template, restauradas após o #2054).
  const [metaAberto, setMetaAberto] = useState(false);
  // Envio pelo `send-template` da Edge (template aprovado pela Meta).
  const [templateParaEnviar, setTemplateParaEnviar] = useState<WhatsAppTemplate | null>(null);
  // A Evolution GO não envia template: depois do primeiro aviso o botão Enviar some.
  const envioTemplateIndisponivel = useIsUnsupported('send-template');

  return (
    <div className="space-y-4 md:space-y-6 w-full min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg md:text-xl font-bold text-foreground">Templates WhatsApp</h2>
          <p className="text-xs md:text-sm text-muted-foreground">Gerencie templates oficiais aprovados pelo WhatsApp Business API</p>
          {!canWrite && <p className="text-xs text-muted-foreground mt-1">Somente administradores e supervisores podem criar, editar ou excluir templates.</p>}
        </div>
        {canWrite && (
          <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
            <Button variant="outline" onClick={() => setMetaAberto(true)} className="gap-2 w-full sm:w-auto"><Globe className="w-4 h-4" />Templates na Meta</Button>
            <Button onClick={openNew} className="gap-2 bg-primary hover:bg-primary/90 w-full sm:w-auto"><Plus className="w-4 h-4" />Novo Template</Button>
          </div>
        )}
        {canWrite && metaAberto && <MetaTemplatesDialog open onOpenChange={setMetaAberto} localTemplates={templates} />}
      </div>

      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Buscar templates" placeholder="Buscar templates..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
        </div>
        <Select value={filterCategory} onValueChange={setFilterCategory}>
          <SelectTrigger className="w-[160px]" aria-label="Filtrar por categoria"><SelectValue placeholder="Categoria" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas categorias</SelectItem>
            {TEMPLATE_CATEGORIES.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-[140px]" aria-label="Filtrar por status"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos status</SelectItem>
            <SelectItem value="approved">Aprovado</SelectItem>
            <SelectItem value="pending">Pendente</SelectItem>
            <SelectItem value="rejected">Rejeitado</SelectItem>
            <SelectItem value="draft">Rascunho</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card className="border-secondary/20">
        <CardContent className="p-0 overflow-x-auto">
          {loading ? (
            <div className="p-8 text-center text-muted-foreground">Carregando templates...</div>
          ) : templates.length === 0 ? (
            <div className="p-8 text-center">
              <FileText className="w-12 h-12 mx-auto text-muted-foreground mb-3" />
              <p className="text-muted-foreground">Nenhum template encontrado</p>
              {canWrite && <Button variant="outline" className="mt-4" onClick={openNew}><Plus className="w-4 h-4 mr-2" />Criar primeiro template</Button>}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nome</TableHead><TableHead>Categoria</TableHead><TableHead>Idioma</TableHead>
                  <TableHead>Status</TableHead><TableHead>Variáveis</TableHead><TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <AnimatePresence>
                  {templates.map(template => {
                    const statusInfo = STATUS_BADGES[template.status] || STATUS_BADGES.draft;
                    const StatusIcon = STATUS_ICONS[statusInfo.iconName] || FileText;
                    const categoryInfo = TEMPLATE_CATEGORIES.find(c => c.value === template.category);
                    return (
                      <motion.tr
                        key={template.id}
                        initial={prefersReducedMotion ? false : { opacity: 0 }}
                        animate={prefersReducedMotion ? undefined : { opacity: 1 }}
                        exit={prefersReducedMotion ? undefined : { opacity: 0 }}
                        className="border-b border-border/50"
                      >
                        <TableCell><div><p className="font-medium">{template.name}</p><p className="text-xs text-muted-foreground truncate max-w-[200px]">{template.content}</p></div></TableCell>
                        <TableCell><Badge className={cn('text-xs', categoryInfo?.color)}>{categoryInfo?.label || template.category}</Badge></TableCell>
                        <TableCell><span className="text-sm">{TEMPLATE_LANGUAGES.find(l => l.value === template.language)?.label || template.language}</span></TableCell>
                        <TableCell><Badge className={cn('text-xs gap-1', statusInfo.className)}><StatusIcon className="w-3 h-3" />{statusInfo.label}</Badge></TableCell>
                        <TableCell>
                          {(template.variables?.length || 0) > 0 ? (
                            <div className="flex gap-1">{template.variables?.map((v: string, i: number) => <Badge key={`${v}-${i}`} variant="outline" className="text-xs">{v}</Badge>)}</div>
                          ) : <span className="text-xs text-muted-foreground">—</span>}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex gap-1 justify-end">
                            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Visualizar ${template.name}`} onClick={() => handlePreview(template)}><Eye className="w-4 h-4" /></Button>
                            {/* Só template "Aprovado (local)": o status é do cadastro local, não confirmação da Meta. */}
                            {canWrite && template.status === 'approved' && !envioTemplateIndisponivel && <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Enviar ${template.name}`} title="Enviar (aprovado no cadastro local)" onClick={() => setTemplateParaEnviar(template)}><Send className="w-4 h-4" /></Button>}
                            {canWrite && <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Editar ${template.name}`} onClick={() => openEdit(template)}><Edit2 className="w-4 h-4" /></Button>}
                            {canWrite && <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Duplicar ${template.name}`} onClick={() => handleDuplicate(template)}><Copy className="w-4 h-4" /></Button>}
                            {canWrite && <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" aria-label={`Excluir ${template.name}`} onClick={() => setPendingDelete(template)}><Trash2 className="w-4 h-4" /></Button>}
                          </div>
                        </TableCell>
                      </motion.tr>
                    );
                  })}
                </AnimatePresence>
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent aria-describedby={undefined} className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingTemplate.id ? 'Editar Template' : 'Novo Template'}</DialogTitle>
            <DialogDescription>Configure o template para uso com a WhatsApp Business API</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Nome do Template</Label>
                <Input aria-label="Nome do Template" value={editingTemplate.name || ''} onChange={(e) => setEditingTemplate(prev => ({ ...prev, name: e.target.value }))} placeholder="ex: confirmacao_pedido" />
                <p className="text-xs text-muted-foreground">Apenas letras minúsculas e underscores</p>
              </div>
              <div className="space-y-2">
                <Label>Categoria</Label>
                <Select value={editingTemplate.category || 'utility'} onValueChange={(value) => setEditingTemplate(prev => ({ ...prev, category: value }))}>
                  <SelectTrigger aria-label="Categoria do template"><SelectValue /></SelectTrigger>
                  <SelectContent>{TEMPLATE_CATEGORIES.map(c => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Idioma</Label>
                <Select value={editingTemplate.language || 'pt_BR'} onValueChange={(value) => setEditingTemplate(prev => ({ ...prev, language: value }))}>
                  <SelectTrigger aria-label="Idioma do template"><SelectValue /></SelectTrigger>
                  <SelectContent>{TEMPLATE_LANGUAGES.map(l => <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={editingTemplate.status || 'draft'} onValueChange={(value) => setEditingTemplate(prev => ({ ...prev, status: value }))}>
                  <SelectTrigger aria-label="Status do template"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Rascunho</SelectItem><SelectItem value="pending">Pendente</SelectItem>
                    <SelectItem value="approved">Aprovado</SelectItem><SelectItem value="rejected">Rejeitado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2"><Label>Cabeçalho (opcional)</Label><Input aria-label="Cabeçalho (opcional)" value={editingTemplate.header_text || ''} onChange={(e) => setEditingTemplate(prev => ({ ...prev, header_text: e.target.value }))} placeholder="Texto do cabeçalho" /></div>
            <div className="space-y-2">
              <Label>Conteúdo do Template</Label>
              <Textarea aria-label="Conteúdo do Template" value={editingTemplate.content || ''} onChange={(e) => handleContentChange(e.target.value)} rows={6} placeholder="Olá {{1}}, seu pedido {{2}} foi confirmado!" />
              <div className="flex items-center gap-2 text-xs text-muted-foreground"><Variable className="w-3 h-3" />Use {"{{1}}"}, {"{{2}}"}, etc. para variáveis dinâmicas</div>
              {(editingTemplate.variables?.length || 0) > 0 && <div className="flex gap-1 flex-wrap mt-1">{editingTemplate.variables?.map((v, i) => <Badge key={`${v}-${i}`} variant="secondary" className="text-xs">{v}</Badge>)}</div>}
            </div>
            <div className="space-y-2"><Label>Rodapé (opcional)</Label><Input aria-label="Rodapé (opcional)" value={editingTemplate.footer_text || ''} onChange={(e) => setEditingTemplate(prev => ({ ...prev, footer_text: e.target.value }))} placeholder="Texto do rodapé" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancelar</Button>
            <Button onClick={handleSave} disabled={isSaving}>
              {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Send className="w-4 h-4 mr-2" />}
              {editingTemplate.id ? 'Atualizar' : 'Criar'} Template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
        <DialogContent aria-describedby={undefined} className="max-w-md">
          <DialogHeader><DialogTitle>Preview do Template</DialogTitle><DialogDescription>Visualize como o template será exibido</DialogDescription></DialogHeader>
          {previewTemplate && (
            <div className="space-y-4">
              {(previewTemplate.variables?.length || 0) > 0 && (
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Valores das variáveis:</Label>
                  {previewTemplate.variables?.map((v: string, i: number) => (
                    <div key={`${v}-${i}`} className="flex items-center gap-2">
                      <Badge variant="outline" className="shrink-0">{v}</Badge>
                      <Input aria-label={`Valor para ${v}`} value={previewVariables[v] || ''} onChange={(e) => setPreviewVariables(prev => ({ ...prev, [v]: e.target.value }))} placeholder={`Valor para ${v}`} className="flex-1" />
                    </div>
                  ))}
                </div>
              )}
              {/* CT-38: prévia do template usa o primitivo `.catalog-phone`/tokens `--wa-*`
                  (components.css) — fonte única da cor da bolha WhatsApp. */}
              <div className="catalog-phone">
                <div className="catalog-phone__body">
                  <div className="catalog-phone__bubble">
                    {previewTemplate.header_text && <p className="font-bold text-sm mb-1">{renderPreviewContent(previewTemplate.header_text, previewVariables)}</p>}
                    <p className="text-sm whitespace-pre-wrap">{renderPreviewContent(previewTemplate.content, previewVariables)}</p>
                    {previewTemplate.footer_text && <p className="opacity-60 text-xs mt-2">{renderPreviewContent(previewTemplate.footer_text, previewVariables)}</p>}
                    <p className="opacity-40 text-3xs text-right mt-1">{new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={pendingDelete !== null} onOpenChange={(open) => { if (!open) setPendingDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir template?</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDelete ? <>O template <span className="font-semibold text-foreground">&quot;{pendingDelete.name}&quot;</span> será removido. </> : null}
              Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { if (pendingDelete) handleDelete(pendingDelete.id); setPendingDelete(null); }}
            >Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <SendTemplateDialog template={templateParaEnviar} onOpenChange={(aberto) => { if (!aberto) setTemplateParaEnviar(null); }} />
    </div>
  );
}
