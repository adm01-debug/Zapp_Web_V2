import { useEffect, useMemo, useRef, useState } from 'react';
import { useStableCallback } from '@/hooks/performance/useTimingHooks';
import { updateMultiplixDraft, upsertMultiplixTextBlock } from './useMultiplixReview';

/**
 * F78 — autosave do rascunho do Multiplix.
 *
 * Antes o rascunho só mudava no botão "Atualizar rascunho"; quem editava e saía
 * da tela perdia o texto (e a revisão do servidor continuava sobre o texto
 * velho). Agora, DEPOIS que o rascunho existe, título, texto e conexão salvam
 * sozinhos: o texto vai para o BLOCO (fonte do envio) e `message_template` fica
 * como espelho, na mesma ordem do salvamento manual.
 *
 * Regras de produto:
 * - só autosalva rascunho já criado — criar disparo continua sendo ação
 *   explícita do operador (e mexe em audiência, que não se recria sozinha);
 * - espera o operador parar de digitar (debounce) e nunca dispara durante um
 *   envio/início em andamento (`enabled=false`);
 * - falha não entra em laço: mostra o erro, mantém o botão manual como saída e
 *   só tenta de novo quando o conteúdo mudar.
 */

/** Tempo de silêncio antes de salvar. Digitar não deve gerar uma chamada por tecla. */
export const AUTOSAVE_DELAY_MS = 1500;

export type DraftAutosaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface UseMultiplixDraftAutosaveInput {
  /** Rascunho já salvo. Sem ele não há o que atualizar. */
  draftId: string | null;
  name: string;
  text: string;
  whatsappConnectionId: string | null;
  /** Bloco de texto da prévia, quando a tela já conhece. */
  blockId: string | null;
  /** `false` durante o salvamento/início manual — o autosave não pode competir. */
  enabled: boolean;
  /** Devolve o id do bloco criado/atualizado, para a próxima gravação atualizar o mesmo. */
  onBlockSaved: (blockId: string) => void;
  /** Chamado depois de uma gravação bem-sucedida (a revisão é recalculada no servidor). */
  onSaved?: () => void;
}

export interface UseMultiplixDraftAutosaveResult {
  status: DraftAutosaveStatus;
  /** O que está na tela ainda não foi para o servidor. */
  dirty: boolean;
  error: string | null;
}

export function useMultiplixDraftAutosave({
  draftId,
  name,
  text,
  whatsappConnectionId,
  blockId,
  enabled,
  onBlockSaved,
  onSaved,
}: UseMultiplixDraftAutosaveInput): UseMultiplixDraftAutosaveResult {
  const [status, setStatus] = useState<DraftAutosaveStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  // Referência do que já está no servidor para ESTE rascunho.
  const [baseline, setBaseline] = useState<{ draftId: string | null; key: string } | null>(null);
  const salvandoRef = useRef(false);
  const notificarBlocoSalvo = useStableCallback(onBlockSaved as (...args: unknown[]) => unknown);
  const notificarSalvo = useStableCallback((onSaved ?? (() => {})) as (...args: unknown[]) => unknown);

  const assinaturaConteudo = useMemo(
    () => JSON.stringify([name, text, whatsappConnectionId]),
    [name, text, whatsappConnectionId],
  );

  // Rascunho novo (ou carregado do servidor) começa limpo: a referência passa a
  // ser o que está na tela, senão o primeiro autosave gravaria sem mudança.
  // Ajuste durante o render — o padrão que o React indica para estado derivado de
  // prop, sem passar por um efeito.
  if ((baseline?.draftId ?? null) !== draftId) {
    setBaseline({ draftId, key: assinaturaConteudo });
  }
  const assinaturaSalva = baseline?.draftId === draftId ? baseline.key : assinaturaConteudo;

  useEffect(() => {
    if (!draftId || !enabled) return;
    // Nada mudou desde a última gravação (ou desde que o rascunho carregou).
    if (assinaturaConteudo === assinaturaSalva) return;
    if (salvandoRef.current) return;

    const timer = setTimeout(async () => {
      salvandoRef.current = true;
      setStatus('saving');
      setError(null);
      try {
        const texto = text.trim();
        await updateMultiplixDraft(draftId, {
          name: name.trim(),
          messageTemplate: texto,
          whatsappConnectionId,
        });
        const novoBloco = await upsertMultiplixTextBlock({ dispatchId: draftId, text: texto, blockId });
        notificarBlocoSalvo(novoBloco);
        setBaseline({ draftId, key: assinaturaConteudo });
        setStatus('saved');
        notificarSalvo();
      } catch (e) {
        // Sem retry automático: o conteúdo continua na tela e o botão manual resolve.
        setStatus('error');
        setError(e instanceof Error ? e.message : 'Falha ao salvar o rascunho');
      } finally {
        salvandoRef.current = false;
      }
    }, AUTOSAVE_DELAY_MS);

    return () => clearTimeout(timer);
  }, [blockId, draftId, enabled, name, notificarBlocoSalvo, notificarSalvo, assinaturaConteudo, assinaturaSalva, text, whatsappConnectionId]);

  return {
    status,
    dirty: Boolean(draftId) && assinaturaConteudo !== assinaturaSalva,
    error,
  };
}
