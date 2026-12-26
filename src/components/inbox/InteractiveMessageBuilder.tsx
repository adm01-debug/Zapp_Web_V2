import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus, Trash2, ExternalLink, Phone, MessageSquare,
  X, Check, List, Layers, ChevronDown, ChevronUp,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import {
  Collapsible, CollapsibleContent, CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { InteractiveMessage } from '@/types/chat';
import { cn } from '@/lib/utils';
import { useInteractiveMessage } from './interactive-builder/useInteractiveMessage';
import { getButtonTypeIcon, getButtonTypeLabel } from './interactive-builder/ButtonTypeHelpers';
import { MessagePreview } from './interactive-builder/MessagePreview';

interface InteractiveMessageBuilderProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Contrato explícito de envio: resolve SÓ quando o transporte aceitou a
   * composição; rejeita quando o envio não foi confirmado (a composição fica
   * preservada no formulário, sem fechar nem limpar).
   */
  onSend: (interactive: InteractiveMessage) => Promise<void>;
}

export function InteractiveMessageBuilder({ open, onOpenChange, onSend }: InteractiveMessageBuilderProps) {
  const {
    messageType, setMessageType,
    body, setBody, footer, setFooter, headerText, setHeaderText,
    buttons, listButtonText, setListButtonText,
    sections, sectionIds, expandedSections,
    resetForm, addButton, updateButton, removeButton,
    moveButtonToFirst,
    addSection, updateSection, removeSection,
    addRowToSection, updateRow, removeRow, moveRow,
    toggleSection, getTotalRows,
    validate, buildMessage,
  } = useInteractiveMessage();

  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  // Fecha/limpa só depois do ACEITE do transporte; em rejeição a composição
  // continua no formulário (R2-INB-003).
  const handleOpenChange = (nextOpen: boolean) => {
    // Não desmonta o formulário enquanto o transporte ainda decide se a
    // mensagem foi aceita. A Promise pode concluir depois que o diálogo some.
    if (!nextOpen && isSending) return;
    if (!nextOpen) setSendError(null);
    onOpenChange(nextOpen);
  };

  const handleSend = async () => {
    if (isSending) return;
    if (!validate()) return;
    setIsSending(true);
    setSendError(null);
    try {
      await onSend(buildMessage());
      resetForm();
      // O fechamento de sucesso é intencional mesmo com isSending=true;
      // fechamentos originados pelo usuário durante o envio são bloqueados.
      setSendError(null);
      onOpenChange(false);
    } catch (error) {
      setSendError(
        error instanceof Error && error.message
          ? error.message
          : 'Não foi possível enviar a mensagem interativa. Sua composição foi mantida.',
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent aria-describedby={undefined} className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-primary" />
            Mensagem Interativa
          </DialogTitle>
          <DialogDescription>
            Crie mensagens com botões de ação ou listas seguindo o padrão WhatsApp Business
          </DialogDescription>
        </DialogHeader>

        <fieldset disabled={isSending} className="m-0 min-w-0 border-0 p-0">
        <Tabs value={messageType} onValueChange={(v) => setMessageType(v as 'buttons' | 'list')}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="buttons" className="gap-2">
              <MessageSquare className="w-4 h-4" />
              Botões
            </TabsTrigger>
            <TabsTrigger value="list" className="gap-2">
              <List className="w-4 h-4" />
              Lista
            </TabsTrigger>
          </TabsList>

          <div className="space-y-4 mt-4">
            {/* Header */}
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Cabeçalho (opcional)</Label>
              <Input aria-label="Cabeçalho (opcional)" placeholder="Título da mensagem..." value={headerText} onChange={(e) => setHeaderText(e.target.value)} maxLength={60} />
              <p className="text-3xs text-muted-foreground text-right">{headerText.length}/60</p>
            </div>

            {/* Body */}
            <div className="space-y-2">
              <Label>Mensagem *</Label>
              <Textarea aria-label="Mensagem" placeholder="Digite o corpo da mensagem..." value={body} onChange={(e) => setBody(e.target.value)} maxLength={1024} rows={3} />
              <p className="text-3xs text-muted-foreground text-right">{body.length}/1024</p>
            </div>

            {/* Footer */}
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Rodapé (opcional)</Label>
              <Input aria-label="Rodapé (opcional)" placeholder="Texto do rodapé..." value={footer} onChange={(e) => setFooter(e.target.value)} maxLength={60} />
              <p className="text-3xs text-muted-foreground text-right">{footer.length}/60</p>
            </div>

            {/* Buttons Tab */}
            <TabsContent value="buttons" className="mt-0 space-y-4">
              <div className="space-y-2">
                <Label>Adicionar Botão</Label>
                <div className="flex gap-2">
                  {([
                    { type: 'reply' as const, icon: MessageSquare, label: 'Resposta' },
                    { type: 'url' as const, icon: ExternalLink, label: 'URL' },
                    { type: 'call' as const, icon: Phone, label: 'Ligar' },
                  ]).map(({ type, icon: Icon, label }) => (
                    <Button key={type} type="button" variant="outline" size="sm" onClick={() => addButton(type)} disabled={buttons.length >= 3} className="flex-1 gap-2">
                      <Icon className="w-4 h-4" />{label}
                    </Button>
                  ))}
                </div>
                <p className="text-3xs text-muted-foreground">{buttons.length}/3 botões (limite WhatsApp)</p>
              </div>

              <AnimatePresence mode="popLayout">
                {buttons.map((button, index) => (
                  <motion.div key={button.id} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="p-3 rounded-lg border border-border bg-muted/30 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary" className="gap-1">{getButtonTypeIcon(button.type)}{getButtonTypeLabel(button.type)}</Badge>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button type="button" variant="ghost" size="icon" aria-label="Subir botão para a primeira posição" disabled={index === 0} className="h-7 w-7" onClick={() => moveButtonToFirst(index)}>
                          <ChevronUp className="w-4 h-4" />
                        </Button>
                        <Button type="button" variant="ghost" size="icon" aria-label={`Remover botão ${index + 1}`} className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => removeButton(index)}>
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Input aria-label="Título do botão (máx. 20 caracteres)" placeholder="Título do botão (máx. 20 caracteres)" value={button.title} onChange={(e) => updateButton(index, { title: e.target.value })} maxLength={20} />
                      {button.type === 'url' && <Input aria-label="Link do botão" placeholder="https://exemplo.com" value={button.url || ''} onChange={(e) => updateButton(index, { url: e.target.value })} type="url" />}
                      {button.type === 'call' && <Input aria-label="Telefone do botão" placeholder="+55 11 99999-0000" value={button.phoneNumber || ''} onChange={(e) => updateButton(index, { phoneNumber: e.target.value })} type="tel" />}
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>

              {buttons.length === 0 && (
                <div className="text-center py-6 text-muted-foreground">
                  <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">Adicione botões clicando acima</p>
                </div>
              )}
            </TabsContent>

            {/* List Tab */}
            <TabsContent value="list" className="mt-0 space-y-4">
              <div className="space-y-2">
                <Label>Texto do Botão de Lista *</Label>
                <Input aria-label="Texto do Botão de Lista" placeholder="Ver opções" value={listButtonText} onChange={(e) => setListButtonText(e.target.value)} maxLength={20} />
                <p className="text-3xs text-muted-foreground">{listButtonText.length}/20 - Este botão abrirá a lista de opções</p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Seções</Label>
                  <Button type="button" variant="outline" size="sm" onClick={addSection} disabled={sections.length >= 10} className="gap-1 h-7">
                    <Plus className="w-3.5 h-3.5" />Seção
                  </Button>
                </div>
                <p className="text-3xs text-muted-foreground">{sections.length}/10 seções · {getTotalRows()} itens total</p>
              </div>

              <AnimatePresence mode="popLayout">
                {sections.map((section, sectionIndex) => {
                  const sectionId = sectionIds[sectionIndex];
                  const isExpanded = expandedSections.includes(sectionId);
                  return (
                    <motion.div key={sectionId} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="rounded-lg border border-border bg-muted/30 overflow-hidden">
                      <Collapsible open={isExpanded} onOpenChange={() => toggleSection(sectionId)}>
                        <div className="flex items-center">
                          <CollapsibleTrigger aria-label={`Seção ${sectionIndex + 1}`} className="flex-1 min-w-0 p-3 flex items-center justify-between hover:bg-muted/50 transition-colors">
                            <div className="flex items-center gap-2">
                              <ChevronDown className={cn("w-4 h-4 text-muted-foreground transition-transform", isExpanded && "rotate-180")} />
                              <Badge variant="outline" className="gap-1"><List className="w-3 h-3" />Seção {sectionIndex + 1}</Badge>
                              {section.title && <span className="text-sm text-muted-foreground truncate max-w-[150px]">{section.title}</span>}
                              <Badge variant="secondary" className="text-3xs">{section.rows.length} {section.rows.length === 1 ? 'item' : 'itens'}</Badge>
                            </div>
                          </CollapsibleTrigger>
                          <Button type="button" variant="ghost" size="icon" aria-label={`Remover seção ${sectionIndex + 1}`} className="h-7 w-7 mr-3 text-destructive hover:text-destructive" onClick={() => removeSection(sectionIndex)}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                        <CollapsibleContent>
                          <div className="p-3 pt-0 space-y-3 border-t border-border/50">
                            <div className="space-y-1">
                              <Label className="text-xs">Título da Seção *</Label>
                              <Input aria-label="Título da Seção" placeholder="Ex: Categorias, Opções, Produtos..." value={section.title} onChange={(e) => updateSection(sectionIndex, { title: e.target.value })} maxLength={24} />
                              <p className="text-3xs text-muted-foreground text-right">{section.title.length}/24</p>
                            </div>
                            <div className="space-y-2">
                              <div className="flex items-center justify-between">
                                <Label className="text-xs">Itens</Label>
                                <Button type="button" variant="ghost" size="sm" onClick={() => addRowToSection(sectionIndex)} disabled={section.rows.length >= 10} className="gap-1 h-6 text-xs">
                                  <Plus className="w-3 h-3" />Item
                                </Button>
                              </div>
                              <AnimatePresence mode="popLayout">
                                {section.rows.map((row, rowIndex) => (
                                  <motion.div key={row.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} className="p-2 rounded-md bg-background border border-border/50 space-y-2">
                                    <div className="flex items-start gap-2">
                                      <div className="flex flex-col gap-1">
                                        <Button type="button" variant="ghost" size="icon" aria-label="Subir item" disabled={rowIndex === 0} className="h-6 w-6" onClick={() => moveRow(sectionIndex, rowIndex, 'up')}>
                                          <ChevronUp className="w-3 h-3" />
                                        </Button>
                                        <Button type="button" variant="ghost" size="icon" aria-label="Descer item" disabled={rowIndex === section.rows.length - 1} className="h-6 w-6" onClick={() => moveRow(sectionIndex, rowIndex, 'down')}>
                                          <ChevronDown className="w-3 h-3" />
                                        </Button>
                                      </div>
                                      <div className="flex-1 space-y-2">
                                        <Input aria-label="Título do item (máx. 24)" placeholder="Título do item (máx. 24)" value={row.title} onChange={(e) => updateRow(sectionIndex, rowIndex, { title: e.target.value })} maxLength={24} className="h-8 text-sm" />
                                        <Input aria-label="Descrição (opcional, máx. 72)" placeholder="Descrição (opcional, máx. 72)" value={row.description || ''} onChange={(e) => updateRow(sectionIndex, rowIndex, { description: e.target.value })} maxLength={72} className="h-8 text-sm" />
                                      </div>
                                      <Button type="button" variant="ghost" size="icon" aria-label={`Remover item ${rowIndex + 1}`} className="h-6 w-6 text-destructive hover:text-destructive shrink-0" onClick={() => removeRow(sectionIndex, rowIndex)}>
                                        <X className="w-3 h-3" />
                                      </Button>
                                    </div>
                                  </motion.div>
                                ))}
                              </AnimatePresence>
                              {section.rows.length === 0 && <div className="text-center py-3 text-muted-foreground text-xs">Adicione itens a esta seção</div>}
                            </div>
                          </div>
                        </CollapsibleContent>
                      </Collapsible>
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              {sections.length === 0 && (
                <div className="text-center py-6 text-muted-foreground border border-dashed border-border rounded-lg">
                  <List className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">Adicione seções para criar a lista</p>
                  <p className="text-xs mt-1">Cada seção pode ter até 10 itens</p>
                </div>
              )}
            </TabsContent>
          </div>
        </Tabs>

        <MessagePreview
          body={body}
          headerText={headerText}
          footer={footer}
          messageType={messageType}
          buttons={buttons}
          listButtonText={listButtonText}
          sections={sections}
        />
        </fieldset>

        {sendError && (
          <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
            {sendError}
          </p>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={isSending}>Cancelar</Button>
          <Button onClick={() => { void handleSend(); }} disabled={isSending} className="gap-2"><Check className="w-4 h-4" />{isSending ? 'Enviando...' : 'Enviar Mensagem'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
