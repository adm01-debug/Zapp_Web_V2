import { hasMemoryContent, type ConversationMemoryData, type MemoryItem } from '@/hooks/crm/useConversationMemory';

/** Teto de itens por lista: a nota de handoff não cresce sem controle. */
export const HANDOFF_BRIEFING_MAX_ITEMS = 5;

/** IA-091: hipótese não chega ao colega como fato — o rótulo vai junto. */
function linha(item: MemoryItem): string {
  return item.natureza === 'hipotese' ? `- ${item.texto} (hipótese)` : `- ${item.texto}`;
}

function section(title: string, items: MemoryItem[]): string | null {
  if (items.length === 0) return null;
  const shown = items.slice(0, HANDOFF_BRIEFING_MAX_ITEMS).map(linha);
  const rest = items.length - HANDOFF_BRIEFING_MAX_ITEMS;
  if (rest > 0) shown.push(`- (+${rest} na memória do contato)`);
  return `${title}:\n${shown.join('\n')}`;
}

/**
 * Briefing automático da passagem de atendimento (IA-100): foto da
 * `conversation_memory` no momento da transferência — resumo, promessas,
 * pendências e fatos — para anexar à nota de handoff. Sem memória (ou memória
 * vazia) devolve `null`: nada é anexado.
 */
export function buildHandoffBriefing(memory: ConversationMemoryData | null): string | null {
  if (!memory || !hasMemoryContent(memory)) return null;

  const summary = memory.cumulativeSummary ?? memory.commercialSummary;
  const parts = [
    summary ? `Resumo: ${summary}` : null,
    section('Promessas', memory.promisesMade),
    section('Pendências', memory.pendingItems),
    section('Fatos', memory.facts),
    section('Objeções tratadas', memory.objectionsHandled),
  ].filter((part): part is string => part !== null);

  return ['Briefing automático:', ...parts].join('\n');
}
