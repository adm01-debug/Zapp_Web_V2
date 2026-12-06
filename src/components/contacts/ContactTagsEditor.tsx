/**
 * O bloco "Tags" da ficha do contato — agora com incluir e remover.
 *
 * Antes era só desenho: `ContactDetailPanel` mapeava `contact.tags` em selos e o bloco
 * inteiro desaparecia quando o contato não tinha nenhuma tag, então não havia onde criar a
 * primeira. A escrita vai pelas RPCs `add_contact_tag`/`remove_contact_tag` (ver
 * `@/hooks/contacts/useContactTags`), que já existiam no banco e nenhuma tela chamava.
 *
 * `podeEditar={false}` (o `can_delete` do contato, o mesmo predicado `can_edit_contact` da
 * policy de UPDATE) mantém o bloco em leitura: sem formulário e sem botgvo de remover —
 * botão que o banco recusaria seria pior que a ausência dele.
 */
import { useState } from 'react';
import { X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useContactTags, CONTACT_TAG_MAX_LENGTH } from '@/hooks/contacts/useContactTags';

export interface ContactTagsEditorProps {
  contactId: string;
  tags?: string[] | null;
  /** `false` deixa o bloco em leitura. Ausente não esconde (o banco decide). */
  podeEditar?: boolean;
}

export function ContactTagsEditor({ contactId, tags, podeEditar = true }: ContactTagsEditorProps) {
  const { tags: atuais, isSaving, error, addTag, removeTag } = useContactTags(contactId, tags);
  const [nova, setNova] = useState('');

  const incluir = async () => {
    const texto = nova;
    await addTag(texto);
    // Só limpa o campo quando havia texto; o erro do hook continua visível.
    if (texto.trim() !== '') setNova('');
  };

  return (
    <div className="space-y-2" data-testid="contact-tags-editor">
      {atuais.length > 0 ? (
        <div className="flex flex-wrap gap-[6px]">
          {atuais.map((tag) => (
            <Badge key={tag} variant="outline" className="gap-1 text-2xs">
              {tag}
              {podeEditar && (
                <button
                  type="button"
                  aria-label={`Remover tag ${tag}`}
                  disabled={isSaving}
                  onClick={() => void removeTag(tag)}
                  className="rounded-sm text-[hsl(var(--contacts-quiet))] hover:text-[hsl(var(--contacts-ink))] disabled:opacity-50"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </Badge>
          ))}
        </div>
      ) : (
        <p className="m-0 text-2xs text-[hsl(var(--contacts-quiet))]">Nenhuma tag neste contato.</p>
      )}

      {podeEditar && (
        <>
          <div className="flex items-center gap-2">
            <Input
              value={nova}
              onChange={(e) => setNova(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void incluir();
                }
              }}
              disabled={isSaving}
              maxLength={CONTACT_TAG_MAX_LENGTH}
              placeholder="Nova tag"
              aria-label="Nova tag"
              className="h-8 text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSaving}
              onClick={() => void incluir()}
              className="h-8 shrink-0 text-xs"
            >
              {isSaving ? 'Salvando…' : 'Adicionar'}
            </Button>
          </div>
          {error && (
            <p role="alert" className="m-0 text-2xs text-[hsl(var(--destructive-text))]">{error}</p>
          )}
        </>
      )}
    </div>
  );
}
