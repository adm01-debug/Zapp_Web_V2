/**
 * CT-086/CT-087 — Lixeira de contatos.
 *
 * Tela que faltava: até aqui excluir contato era definitivo na prática, porque
 * `deleted_at` não tinha caminho de volta pela interface (1022 contatos ficaram
 * na lixeira sem isso). Aqui o admin/supervisor busca, restaura dentro dos 30
 * dias e expurga o que venceu.
 *
 * Contrato do módulo: componente separado, para o topo da tela de Contatos não
 * ganhar cabeçalho duplicado (ver `ContactsView.contratoFonte.test.ts`).
 */
import { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, RotateCcw, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle,
} from '@/components/ui/sheet';
import {
  CONTACT_TRASH_PAGE_SIZE, useContactTrash, useExpireContactTrash, useRestoreContacts,
} from '@/hooks/crm/useContactTrash';

interface ContactTrashDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRestored?: () => void;
}

const RETENTION_DAYS = 30;

function diasRestantes(daysLeft: number): { texto: string; critico: boolean } {
  if (daysLeft <= 0) return { texto: 'expira hoje', critico: true };
  if (daysLeft === 1) return { texto: 'resta 1 dia', critico: true };
  return { texto: `restam ${daysLeft} dias`, critico: daysLeft <= 5 };
}

function formatarData(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function ContactTrashDialog({ open, onOpenChange, onRestored }: ContactTrashDialogProps) {
  const [busca, setBusca] = useState('');
  const [termo, setTermo] = useState('');
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [limite, setLimite] = useState(CONTACT_TRASH_PAGE_SIZE);

  useEffect(() => {
    const timer = setTimeout(() => setTermo(busca), 300);
    return () => clearTimeout(timer);
  }, [busca]);

  // O reset vive no fechamento, nao num efeito: `setState` dentro de `useEffect` dispara
  // render em cascata (regra react-hooks/set-state-in-effect do lint ratchet) e o Radix ja
  // entrega todo fechamento por `onOpenChange` -- Esc, overlay e botao de fechar inclusive.
  const handleOpenChange = (aberto: boolean) => {
    if (!aberto) {
      setBusca('');
      setTermo('');
      setSelecionados([]);
      setLimite(CONTACT_TRASH_PAGE_SIZE);
    }
    onOpenChange(aberto);
  };

  const { rows, total, isLoading, isError, refetch } = useContactTrash(termo, limite);
  const restaurar = useRestoreContacts();
  const expurgar = useExpireContactTrash();

  const todosVisiveisSelecionados = rows.length > 0 && rows.every(r => selecionados.includes(r.id));

  const resumo = useMemo(() => {
    const vencendo = rows.filter(r => r.days_left <= 5).length;
    return { vencendo };
  }, [rows]);

  const alternar = (id: string) => {
    setSelecionados(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const alternarTodos = () => {
    setSelecionados(todosVisiveisSelecionados ? [] : rows.map(r => r.id));
  };

  const handleRestaurar = async (ids: string[]) => {
    if (ids.length === 0) return;
    try {
      const n = await restaurar.mutateAsync(ids);
      if (n === 0) {
        toast.warning('Nenhum contato restaurado (sem permissão ou já fora da lixeira).');
      } else {
        toast.success(n === 1 ? 'Contato restaurado.' : `${n} contatos restaurados.`);
        onRestored?.();
      }
      setSelecionados(prev => prev.filter(id => !ids.includes(id)));
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Falha ao restaurar.';
      toast.error(/prazo|expurgado/i.test(msg)
        ? 'O prazo de 30 dias venceu para esse contato: ele não pode mais ser restaurado.'
        : msg);
      refetch();
    }
  };

  const handleExpurgar = async () => {
    try {
      const n = await expurgar.mutateAsync();
      toast.success(n === 0
        ? 'Nada vencido para expurgar.'
        : `${n} contato(s) vencidos expurgados.`);
      refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao expurgar.');
    }
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-[560px] flex flex-col p-0">
        <SheetHeader className="p-5 pb-3 border-b border-[hsl(var(--contacts-line))]">
          <SheetTitle className="flex items-center gap-2 text-foreground">
            <Trash2 className="w-[18px] h-[18px] text-[hsl(var(--contacts-blue))]" />
            Lixeira de contatos
          </SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground">
            Contatos excluídos ficam aqui por {RETENTION_DAYS} dias e podem ser restaurados.
            Depois do prazo, os dados pessoais são apagados.
          </SheetDescription>

          <div className="relative mt-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por nome, telefone ou e-mail"
              className="h-9 pl-9 text-sm"
              aria-label="Buscar na lixeira"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 mt-3">
            <span className="text-[11px] text-muted-foreground">
              {total === 0 ? 'Nenhum contato na lixeira' : `${total} contato(s) na lixeira`}
              {resumo.vencendo > 0 && ` · ${resumo.vencendo} vencendo em até 5 dias`}
            </span>
            <div className="ml-auto flex items-center gap-2">
              {rows.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs"
                  onClick={alternarTodos}
                >
                  {todosVisiveisSelecionados ? 'Limpar seleção' : 'Selecionar página'}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                className="h-8 text-xs gap-1.5"
                onClick={handleExpurgar}
                disabled={expurgar.isPending}
                title={`Apaga os dados pessoais dos contatos com mais de ${RETENTION_DAYS} dias na lixeira`}
              >
                {expurgar.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                Expurgar vencidos
              </Button>
            </div>
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-5 pt-3">
          {isLoading && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground py-8 justify-center">
              <Loader2 className="w-4 h-4 animate-spin" />
              Carregando a lixeira…
            </div>
          )}

          {isError && !isLoading && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">
              <p className="font-medium text-foreground">Não foi possível ler a lixeira.</p>
              <p className="text-xs text-muted-foreground mt-1">
                A lixeira é restrita a administradores e supervisores.
              </p>
              <Button variant="outline" size="sm" className="mt-3 h-8 text-xs" onClick={() => refetch()}>
                Tentar de novo
              </Button>
            </div>
          )}

          {!isLoading && !isError && rows.length === 0 && (
            <div className="text-center py-12">
              <Trash2 className="w-8 h-8 mx-auto text-muted-foreground/50" />
              <p className="mt-3 text-sm font-medium text-foreground">
                {termo ? 'Nenhum contato encontrado' : 'A lixeira está vazia'}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {termo
                  ? 'Tente outro nome, telefone ou e-mail.'
                  : 'Contatos que você excluir aparecem aqui por 30 dias.'}
              </p>
            </div>
          )}

          {!isLoading && !isError && rows.length > 0 && (
            <ul className="divide-y divide-[hsl(var(--contacts-line))]">
              {rows.map(item => {
                const selecionado = selecionados.includes(item.id);
                const prazo = diasRestantes(item.days_left);
                return (
                  <li key={item.id} className="flex items-start gap-3 py-3">
                    <input
                      type="checkbox"
                      checked={selecionado}
                      onChange={() => alternar(item.id)}
                      aria-label={`Selecionar ${item.name ?? 'contato'}`}
                      className="mt-1 h-4 w-4 rounded border-input"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground truncate">
                        {item.name || 'Sem nome'}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {[item.phone, item.email, item.company].filter(Boolean).join(' · ') || 'Sem contato'}
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        Excluído em {formatarData(item.deleted_at)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-[11px] px-2 py-0.5 rounded-full border ${
                        prazo.critico
                          ? 'border-destructive/40 text-destructive bg-destructive/5'
                          : 'border-[hsl(var(--contacts-line))] text-muted-foreground'
                      }`}
                    >
                      {prazo.texto}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 shrink-0 text-xs gap-1"
                      onClick={() => handleRestaurar([item.id])}
                      disabled={restaurar.isPending}
                    >
                      <RotateCcw className="w-3 h-3" />
                      Restaurar
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}

          {!isLoading && !isError && rows.length < total && (
            <Button
              variant="ghost"
              size="sm"
              className="w-full mt-3 text-xs"
              onClick={() => setLimite(l => l + CONTACT_TRASH_PAGE_SIZE)}
            >
              Carregar mais ({total - rows.length} restantes)
            </Button>
          )}
        </div>

        {selecionados.length > 0 && (
          <div className="border-t border-[hsl(var(--contacts-line))] p-4 flex items-center gap-3">
            <span className="text-xs text-muted-foreground">
              {selecionados.length} selecionado(s)
            </span>
            <Button
              size="sm"
              className="ml-auto h-8 text-xs gap-1.5"
              onClick={() => handleRestaurar(selecionados)}
              disabled={restaurar.isPending}
            >
              {restaurar.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              Restaurar selecionados
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
