import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// E20: rota de instância da Evolution GO identifica a conexão pelo TOKEN da
// instância. Sem ele o evoFetch falha fechado (400 `instance token ausente`),
// então cada ponto que chama rota de instância precisa passar o 8º argumento
// resolvido por resolveInstanceToken. Este contrato impede que um desses pontos
// volte a chamar a rota sem token (regressão silenciosa: mídia/envio pela
// conexão errada ou 400 em conexão que não é a padrão).
type Caso = {
  arquivo: string;
  rota: string;
  // trecho que precisa aparecer entre a chamada do evoFetch e o fim do bloco
  motivo: string;
};

const raiz = resolve(__dirname, '../..');

const casos: Caso[] = [
  {
    arquivo: 'supabase/functions/_shared/evolution-media.ts',
    rota: '/chat/getBase64FromMediaMessage/',
    motivo: 'download de mídia da conversa',
  },
  {
    arquivo: 'supabase/functions/_shared/evolution-sync-actions.ts',
    rota: '/chat/findContacts/',
    motivo: 'sincronização de contatos',
  },
  {
    arquivo: 'supabase/functions/_shared/evolution-sync-actions.ts',
    rota: '/webhook/set/',
    motivo: 'configuração de webhook da instância',
  },
  {
    arquivo: 'supabase/functions/_shared/evolution-webhook-messages.ts',
    rota: '/chat/getBase64FromMediaMessage/',
    motivo: 'download de sticker recebido',
  },
  {
    arquivo: 'supabase/functions/migrate-media-storage/index.ts',
    rota: '/chat/getBase64FromMediaMessage/',
    motivo: 'migração de mídia antiga',
  },
  {
    arquivo: 'supabase/functions/recover-corrupted-audios/index.ts',
    rota: '/chat/getBase64FromMediaMessage/',
    motivo: 'recuperação de áudio corrompido',
  },
  {
    arquivo: 'supabase/functions/recover-message-media/index.ts',
    rota: '/chat/getBase64FromMediaMessage/',
    motivo: 'recuperação de mídia de mensagem',
  },
  {
    arquivo: 'supabase/functions/talkx-send/index.ts',
    rota: '/message/sendText/',
    motivo: 'envio de teste (texto) do Talk X',
  },
  {
    arquivo: 'supabase/functions/talkx-send/index.ts',
    rota: '/message/sendMedia/',
    motivo: 'envio de teste (mídia) do Talk X',
  },
  {
    arquivo: 'supabase/functions/talkx-send/index.ts',
    rota: '/message/sendWhatsAppAudio/',
    motivo: 'envio de teste (áudio) do Talk X',
  },
];

function trechoDepoisDoEvoFetch(fonte: string, rota: string): string {
  const alvo = fonte.indexOf(rota);
  if (alvo < 0) return '';
  const chamada = fonte.lastIndexOf('evoFetch', alvo);
  if (chamada < 0) return '';
  return fonte.slice(chamada, alvo + 900);
}

describe('E20: token da instância nas rotas de instância da Evolution', () => {
  for (const caso of casos) {
    it(`${caso.arquivo} — ${caso.motivo}`, () => {
      const fonte = readFileSync(resolve(raiz, caso.arquivo), 'utf8');
      expect(fonte, `${caso.arquivo} não importa resolveInstanceToken`).toContain(
        'evolution-instance-token',
      );
      const trecho = trechoDepoisDoEvoFetch(fonte, caso.rota);
      expect(trecho, `rota ${caso.rota} não encontrada em ${caso.arquivo}`).not.toBe('');
      expect(
        /Token/.test(trecho),
        `${caso.arquivo}: ${caso.rota} chamado sem token da instância (${caso.motivo})`,
      ).toBe(true);
    });
  }
});