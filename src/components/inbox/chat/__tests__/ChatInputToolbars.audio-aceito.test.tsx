/**
 * IA-126 — no inbox o envio do áudio TTS só é ACEITO (gravado e despachado); a
 * entrega aparece no status da bolha. O SecondaryToolbar do inbox precisa passar
 * ao TextToAudioButton o texto de "na fila", para o botão não dizer "Áudio enviado!".
 */
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { createRef } from 'react';

const { recebidas } = vi.hoisted(() => ({ recebidas: [] as Array<Record<string, unknown>> }));

vi.mock('../../TextToAudioButton', () => ({
  TextToAudioButton: (props: Record<string, unknown>) => {
    recebidas.push(props);
    return null;
  },
}));
vi.mock('../AIRewriteButton', () => ({ AIRewriteButton: () => null }));
vi.mock('../RichTextToolbar', () => ({ RichTextToggle: () => null }));
vi.mock('../../StickerPicker', () => ({ StickerPicker: () => null }));
vi.mock('../../AudioMemePicker', () => ({ AudioMemePicker: () => null }));
vi.mock('../../VoiceChangerPicker', () => ({ VoiceChangerPicker: () => null }));
vi.mock('@/components/mobile/VoiceDictationButton', () => ({ VoiceDictationButton: () => null }));
vi.mock('../../AISuggestions', () => ({ AISuggestions: () => null }));
vi.mock('../../MessageTemplates', () => ({ MessageTemplates: () => null }));
vi.mock('../../AdvancedMessageMenu', () => ({ AdvancedMessageMenu: () => null }));
vi.mock('@/components/catalog/ExternalProductCatalog', () => ({ ExternalProductCatalog: () => null }));

import { SecondaryToolbar } from '../ChatInputToolbars';

describe('IA-126 — SecondaryToolbar do inbox', () => {
  it('passa ao TextToAudioButton o toast de "na fila de envio" com o status de entrega', () => {
    const onAudioSend = vi.fn();
    render(
      <SecondaryToolbar
        inputRef={createRef<HTMLTextAreaElement>()}
        inputValue="oi"
        showRichToolbar={false}
        onToggleRichToolbar={vi.fn()}
        isRecordingAudio={false}
        onSendSticker={vi.fn()}
        onSendAudioMeme={vi.fn()}
        onAudioSend={onAudioSend}
        onVoiceDictation={vi.fn()}
      />,
    );

    const props = recebidas[recebidas.length - 1];
    expect(props?.onAudioReady).toBe(onAudioSend);
    expect(props?.successToast).toEqual({
      title: 'Áudio na fila de envio',
      description: expect.stringContaining('Entregue'),
    });
  });
});
