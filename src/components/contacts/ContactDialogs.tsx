import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { ContactForm } from '@/components/contacts/ContactForm';
import { Button } from '@/components/ui/button';
import {
  Tooltip, TooltipContent, TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription,
} from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { CheckCircle2, Copy, ContactRound, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Contact } from './useContactsCRUD';
import { copiarTexto } from '@/lib/clipboard';

interface ContactFormValues {
  name: string;
  nickname?: string | null;
  surname?: string | null;
  job_title?: string | null;
  company?: string | null;
  phone: string;
  email?: string | null;
  contact_type?: string | null;
  postal_code?: string | null;
  address?: string | null;
  address_number?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
  latitude?: string | null;
  longitude?: string | null;
}

interface ContactDialogsProps {
  // Add dialog
  isAddDialogOpen: boolean;
  setIsAddDialogOpen: (open: boolean) => void;
  newContact: ContactFormValues;
  handleNewContactChange: (field: string, value: string) => void;
  handleAddContact: () => void;
  handleCancelForm: () => void;
  isSubmitting: boolean;
  // Edit dialog
  isEditDialogOpen: boolean;
  setIsEditDialogOpen: (open: boolean) => void;
  editingContact: Contact | null;
  handleEditContactChange: (field: string, value: string) => void;
  handleEditContact: () => void;
  // Success dialog
  showSuccess: { name: string; protocol: string } | null;
  setShowSuccess: (val: { name: string; protocol: string } | null) => void;
  // Delete dialog
  deleteTarget: Contact | null;
  setDeleteTarget: (val: Contact | null) => void;
  handleDeleteContact: (id: string) => void;
}

export function ContactDialogs({
  isAddDialogOpen, setIsAddDialogOpen, newContact, handleNewContactChange,
  handleAddContact, handleCancelForm, isSubmitting,
  isEditDialogOpen, setIsEditDialogOpen, editingContact, handleEditContactChange, handleEditContact,
  showSuccess, setShowSuccess,
  deleteTarget, setDeleteTarget, handleDeleteContact,
}: ContactDialogsProps) {
  return (
    <>
      {/* Add Dialog — o gatilho é o botão verde flutuante, portaled para o body
          para escapar do scroller e da transformação de troca de módulo. */}
      <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
        {createPortal(
          <Tooltip>
            <TooltipTrigger asChild>
              <DialogTrigger asChild>
                <button
                  type="button"
                  aria-label="Novo contato"
                  data-testid="contact-create-fab"
                  className="group fixed z-20 after:content-[''] after:absolute after:inset-0 right-4 bottom-[calc(76px+env(safe-area-inset-bottom,0px))] md:right-6 md:bottom-24 w-14 h-14 rounded-full bg-success text-success-foreground shadow-[0_8px_24px_-10px_hsl(var(--success)/.8)] hover:bg-success/90 hover:scale-105 active:scale-95 transition-all flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <span
                    aria-hidden="true"
                    style={{ animationDuration: '3s' }}
                    className="pointer-events-none absolute inset-0 m-auto h-10 w-10 rounded-full bg-success opacity-60 animate-ping motion-reduce:hidden group-hover:[animation-play-state:paused]"
                  />
                  <Plus className="relative w-6 h-6" strokeWidth={2.5} />
                </button>
              </DialogTrigger>
            </TooltipTrigger>
            <TooltipContent side="left" sideOffset={8}>
              Novo contato
            </TooltipContent>
          </Tooltip>,
          document.body,
        )}
        <DialogContent
          aria-describedby={undefined}
          className="max-h-[90vh] max-w-[620px] overflow-y-auto rounded-[17px] border-[hsl(var(--contacts-line))] bg-[hsl(var(--contacts-panel))]"
        >
          <DialogHeader>
            <span className="flex items-center gap-[8px] text-xs text-[hsl(var(--contacts-muted))]">
              <ContactRound className="h-4 w-4 text-[hsl(var(--contacts-blue))]" aria-hidden="true" />
              Contatos / Cadastro
            </span>
            <DialogTitle className="mt-[9px] font-display text-[26px] font-medium leading-[1.15] tracking-[-.4px] text-[hsl(var(--contacts-ink))]">
              Adicionar Contato
            </DialogTitle>
          </DialogHeader>
          <ContactForm
            values={newContact}
            onChange={handleNewContactChange}
            onSubmit={handleAddContact}
            onCancel={handleCancelForm}
            submitLabel="Adicionar"
            isSubmitting={isSubmitting}
          />
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent
          aria-describedby={undefined}
          className="max-h-[90vh] max-w-[620px] overflow-y-auto rounded-[17px] border-[hsl(var(--contacts-line))] bg-[hsl(var(--contacts-panel))]"
        >
          <DialogHeader>
            <span className="flex items-center gap-[8px] text-xs text-[hsl(var(--contacts-muted))]">
              <ContactRound className="h-4 w-4 text-[hsl(var(--contacts-blue))]" aria-hidden="true" />
              Contatos / Edição
            </span>
            <DialogTitle className="mt-[9px] font-display text-[26px] font-medium leading-[1.15] tracking-[-.4px] text-[hsl(var(--contacts-ink))]">
              Editar Contato
            </DialogTitle>
          </DialogHeader>
          {editingContact && (
            <ContactForm
              values={editingContact}
              onChange={handleEditContactChange}
              onSubmit={handleEditContact}
              onCancel={handleCancelForm}
              submitLabel="Salvar"
              isSubmitting={isSubmitting}
              excludeContactId={editingContact.id}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Success Dialog */}
      <Dialog open={!!showSuccess} onOpenChange={() => setShowSuccess(null)}>
        <DialogContent aria-describedby={undefined} className="max-w-sm text-center">
          <DialogHeader>
            <DialogTitle className="flex flex-col items-center gap-3">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 200, damping: 15 }}
              >
                <CheckCircle2 className="w-16 h-16 text-success" />
              </motion.div>
              Contato Adicionado!
            </DialogTitle>
            <DialogDescription className="text-center space-y-3 pt-2">
              <p><strong>{showSuccess?.name}</strong> foi adicionado com sucesso.</p>
              <div className="bg-muted/50 rounded-lg p-3 space-y-1">
                <p className="text-xs text-muted-foreground">Protocolo</p>
                <div className="flex items-center justify-center gap-2">
                  <code className="text-sm font-mono font-semibold text-foreground">{showSuccess?.protocol}</code>
                  <Button
                    variant="ghost" size="icon" className="w-6 h-6"
                    aria-label="Copiar protocolo"
                    onClick={() => {
                      void copiarTexto(showSuccess?.protocol || '').then((ok) =>
                        ok ? toast.success('Protocolo copiado!') : toast.error('Não foi possível copiar'),
                      );
                    }}
                  >
                    <Copy className="w-3 h-3" />
                  </Button>
                </div>
              </div>
            </DialogDescription>
          </DialogHeader>
          <Button onClick={() => setShowSuccess(null)} className="w-full bg-success hover:bg-success/90 text-success-foreground">
            Continuar
          </Button>
        </DialogContent>
      </Dialog>

      {/* Delete Dialog */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent className="rounded-[17px] border-[hsl(var(--contacts-line))] bg-[hsl(var(--contacts-panel))]">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-[24px] font-medium tracking-[-.3px] text-[hsl(var(--contacts-ink))]">
              Excluir contato
            </AlertDialogTitle>
            <AlertDialogDescription>
              {/* CT-086: `delete_contact` é soft-delete auditado e `contacts_trash`/
                  `restore_contacts` existem em produção — a exclusão é reversível. A frase
                  "não pode ser desfeita" contradizia a própria tela de Lixeira. */}
              Tem certeza que deseja excluir <strong>{deleteTarget?.name}</strong>? O contato vai para a
              Lixeira e fica 30 dias disponível para restauração.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteTarget && handleDeleteContact(deleteTarget.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              <Trash2 className="w-4 h-4 mr-2" />Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
