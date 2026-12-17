import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// E20: rota de instância da Evolution GO identifica a conexão pelo TOKEN da
// instância. Sem ele o evoFetch falha fechado (400 `instance token ausente`),
// então todo ponto que chama rota de instância precisa passar o 8º argumento,
// resolvido por resolveInstanceToken. Este contrato impede que um desses pontos
// volte a chamar a rota sem token — regressão silenciosa: 400 em toda conexão
// que não é a padrão (mídia não baixa, envio não sai).
const raiz = resolve(__dirname, '../..');

const arquivos = [
  'supabase/functions/_shared/evolution-media.ts',
  'supabase/functions/_shared/evolution-sync-actions.ts',
  'supabase/functions/_shared/evolution-webhook-messages.ts',
  'supabase/functions/migrate-media-storage/index.ts',
  'supabase/functions/recover-corrupted-audios/index.ts',
  'supabase/functions/recover-message-media/index.ts',
  'supabase/functions/talkx-send/index.ts',
  'supabase/functions/webhook-diagnostic/index.ts',
];

// Bloco de cada chamada `evoFetch(...)`, com parênteses balanceados.
function blocosEvoFetch(fonte: string): string[] {
  const blocos: string[] = [];
  let i = fonte.indexOf('evoFetch(');
  while (i >= 0) {
    let profundidade = 0;
    let fim = i;
    for (let j = i + 'evoFetch'.length; j < fonte.length; j += 1) {
      const c = fonte[j];
      if (c === '(') profundidade += 1;
      else if (c === ')') {
        profundidade -= 1;
        if (profundidade === 0) { fim = j + 1; break; }
      }
    }
    blocos.push(fonte.slice(i, fim));
    i = fonte.indexOf('evoFetch(', i + 1);
  }
  return blocos;
}

// Rota de instância = path montado por template com interpolação
// (`/message/sendText/${instance}`), que é o caso em que a GO escolhe a conexão
// pela credencial. Chamadas sem interpolação não são rota de instância.
function ehRotaDeInstancia(bloco: string): boolean {
  return /`\/[A-Za-z][^`]*\$\{/.test(bloco);
}

describe('E20: token da instância em toda rota de instância da Evolution', () => {
  for (const arquivo of arquivos) {
    it(`${arquivo} — nenhuma rota de instância sem token`, () => {
      const fonte = readFileSync(resolve(raiz, arquivo), 'utf8');
      expect(fonte, `${arquivo} não importa resolveInstanceToken`).toContain(
        'evolution-instance-token',
      );
      const rotas = blocosEvoFetch(fonte).filter(ehRotaDeInstancia);
      expect(rotas.length, `${arquivo}: nenhuma rota de instância encontrada`).toBeGreaterThan(0);
      // O token da conexão pode chegar pelo NOME da variável (`instanceToken`),
      // por `instanceToken: ...` no objeto de opções ou pelo literal `Token`.
      const semToken = rotas.filter((bloco) => !/Token/.test(bloco));
      expect(
        semToken.map((bloco) => bloco.split('\n')[0].trim()),
        `${arquivo}: rota de instância chamada sem token da conexão`,
      ).toEqual([]);
    });
  }
});