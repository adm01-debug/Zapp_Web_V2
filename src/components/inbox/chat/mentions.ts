import { useState, useCallback } from 'react';

export interface AgentMention {
  id: string;
  name: string | null;
  email: string | null;
  avatar_url?: string | null;
}

/**
 * Hook to manage mention state in a textarea
 */
export function useMentions(inputRef: React.RefObject<HTMLTextAreaElement | null>) {
  const [isOpen, setIsOpen] = useState(false);
  const [cursorPos, setCursorPos] = useState(0);
  // Quem foi escolhido no autocomplete nos ultimos envios. O rotulo sozinho nao serve para
  // notificar: so o id identifica a pessoa (F-86/TC-79).
  const [mentioned, setMentioned] = useState<AgentMention[]>([]);

  const checkForMention = useCallback((value: string, position: number) => {
    const textBefore = value.substring(0, position);
    const atIndex = textBefore.lastIndexOf('@');
    if (atIndex >= 0 && (atIndex === 0 || textBefore[atIndex - 1] === ' ' || textBefore[atIndex - 1] === '\n')) {
      setIsOpen(true);
      setCursorPos(position);
    } else {
      setIsOpen(false);
    }
  }, []);

  const handleSelect = useCallback((agent: AgentMention, startPos: number) => {
    const el = inputRef.current;
    const label = mentionLabel(agent);
    if (!el || !label) return;
    
    const before = el.value.substring(0, startPos);
    const after = el.value.substring(cursorPos);
    const newValue = `${before}@${label} ${after}`;
    
    // Update via native setter for React compatibility
    const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
    if (nativeSetter) {
      nativeSetter.call(el, newValue);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      const newPos = startPos + label.length + 2;
      setTimeout(() => {
        el.focus();
        el.setSelectionRange(newPos, newPos);
      }, 0);
    }
    
    setIsOpen(false);
    setMentioned((prev) => [...prev.filter((m) => m.id !== agent.id), agent]);
  }, [inputRef, cursorPos]);

  const close = useCallback(() => setIsOpen(false), []);
  // Depois do envio a lista recomeca vazia: o texto ja foi limpo e as mencoes antigas nao valem.
  const resetMentions = useCallback(() => setMentioned([]), []);

  return { isOpen, cursorPos, checkForMention, handleSelect, close, mentioned, resetMentions };
}


/** Ids das mencoes que continuam no texto: quem apagou o "@Nome" deixa de ser mencionado. */
export function mencionadosNoTexto(textValue: string, mentioned: AgentMention[]): string[] {
  return mentioned
    .filter((agent) => {
      const label = mentionLabel(agent);
      return label ? textValue.includes(`@${label}`) : false;
    })
    .map((agent) => agent.id);
}

export function mentionLabel(agent: AgentMention): string | null {
  const name = agent.name?.trim();
  if (name) return name;
  const email = agent.email?.trim();
  return email || null;
}

/** Texto pesquisável da menção; `null` quando o perfil não tem nome nem e-mail. */
export function mentionHaystack(agent: AgentMention): string | null {
  const label = mentionLabel(agent);
  if (!label) return null;
  return `${label} ${agent.email ?? ''}`.toLowerCase();
}
