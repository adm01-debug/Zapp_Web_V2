/**
 * IA-093 / IA-074 — banner "Importar N promessa(s) da memória da conversa".
 *
 * `conversation_memory.promises_made` (gravada pelo painel de memória) só vira
 * registro de compromisso quando alguém importa. O banner conta os itens da
 * memória que ainda não existem entre as promessas registradas do contato —
 * mesma regra do banco (texto com `btrim` igual) — e só aparece quando há algum.
 * Sem pendência (ou sem memória, ou erro de leitura) não mostra nada.
 */
import { Download, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useConversationMemory } from '@/hooks/crm/useConversationMemory';
import { useSincronizarPromessas } from '@/hooks/crm/useSincronizarPromessas';

interface ImportarPromessasBannerProps {
  contactId: string;
  /** Textos das promessas já registradas no contato (`contact_notes` category 'promise'). */
  promessasRegistradas: string[];
}

export function ImportarPromessasBanner({ contactId, promessasRegistradas }: ImportarPromessasBannerProps) {
  const { memory } = useConversationMemory(contactId);
  const importar = useSincronizarPromessas(contactId);

  const registradas = new Set(promessasRegistradas.map((t) => t.trim()));
  const pendentesSet = new Set<string>();
  for (const item of memory?.promisesMade ?? []) {
    const texto = item.texto.trim();
    // O banco ignora texto vazio ou acima de 2000 caracteres.
    if (!texto || texto.length > 2000 || registradas.has(texto)) continue;
    pendentesSet.add(texto);
  }
  const pendentes = pendentesSet.size;
  if (pendentes === 0) return null;

  return (
    <div
      data-testid="importar-promessas-banner"
      className="flex items-center gap-3 rounded-xl border border-success/40 bg-success/5 px-3 py-2"
    >
      <Download className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
      <p className="text-sm text-foreground">
        {pendentes === 1
          ? '1 promessa da memória da conversa ainda não está registrada.'
          : `${pendentes} promessas da memória da conversa ainda não estão registradas.`}
      </p>
      <Button
        variant="outline"
        size="sm"
        className="ml-auto h-8 gap-1.5"
        disabled={importar.isPending}
        onClick={() => importar.mutate()}
      >
        {importar.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
        {importar.isError
          ? 'Tentar novamente'
          : pendentes === 1 ? 'Importar 1 promessa' : `Importar ${pendentes} promessas`}
      </Button>
    </div>
  );
}
