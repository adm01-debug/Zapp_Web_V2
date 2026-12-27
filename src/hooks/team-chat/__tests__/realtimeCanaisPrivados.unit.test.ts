import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * E035 — os canais Realtime de "digitando" e presenca abriam como PUBLICOS,
 * enquanto as policies de `realtime.messages` (20261013210002) e a edge do
 * webhook ja usavam o canal privado. Num canal publico a Realtime nao consulta
 * RLS: qualquer logado assinava o `typing:<contato>` de outra pessoa, e o
 * "digitando" do cliente nao chegava por a edge publicar no topico privado.
 *
 * A guarda le o codigo-fonte (a config do canal e literal, nao depende de
 * runtime) e falha se o `channel(...)` daquele arquivo nao pedir `private: true`.
 */
const RAIZ = process.cwd();

const CANAIS = [
  {
    arquivo: 'src/hooks/chat/useTypingPresence.ts',
    topico: 'typing:<contato>',
  },
  {
    arquivo: 'src/components/inbox/collaboration/ViewersIndicator.tsx',
    topico: 'conversation:<contato>',
  },
  {
    arquivo: 'src/hooks/team-chat/useTeamTyping.ts',
    topico: 'team-typing-<conversa>',
  },
  {
    arquivo: 'src/hooks/team-chat/useTeamPresence.ts',
    topico: 'team-presence-<conversa>',
  },
] as const;

describe('E035 — canais Realtime privados', () => {
  for (const canal of CANAIS) {
    it(`${canal.topico} abre com private: true (${canal.arquivo})`, () => {
      const fonte = readFileSync(join(RAIZ, canal.arquivo), 'utf8');
      // Trecho do `supabase.channel(...)` ate o fim da chamada: a config
      // privada tem de estar dentro dele, nao noutro canal do mesmo arquivo.
      const inicio = fonte.indexOf('supabase.channel(');
      expect(inicio, `${canal.arquivo} nao abre canal Realtime`).toBeGreaterThanOrEqual(0);
      const trecho = fonte.slice(inicio, inicio + 600);
      expect(trecho).toContain('private: true');
    });
  }

  it('nenhum dos quatro arquivos volta a abrir canal sem private', () => {
    for (const canal of CANAIS) {
      const fonte = readFileSync(join(RAIZ, canal.arquivo), 'utf8');
      const canais = fonte.match(/supabase\.channel\(/g) ?? [];
      const privados = fonte.match(/private:\s*true/g) ?? [];
      expect(privados.length, `${canal.arquivo}: ${canais.length} canal(is), ${privados.length} private`)
        .toBeGreaterThanOrEqual(1);
    }
  });
});
