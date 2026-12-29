import { EnderecoDeAnexoInvalido, pastaDeOutroContato, pastaDoAnexo } from './endereco-anexo.ts';
import casos from './endereco-anexo.casos.json' with { type: 'json' };

const CONTATO = 'c0000000-0000-0000-0000-000000000001';
const OUTRO = 'c0000000-0000-0000-0000-000000000002';
const midia = (caminho: string) => `https://proj.supabase.co/storage/v1/object/public/whatsapp-media/${caminho}`;

for (const [nome, url, esperado] of casos.aceitos) {
  Deno.test(`endereço de anexo aceito: ${nome}`, () => {
    const lugar = pastaDoAnexo(url as string);
    const obtido = lugar && `${lugar.espaco}/${lugar.pasta}`;
    if (obtido !== esperado) throw new Error(`esperava ${esperado}, veio ${obtido}`);
  });
}

Deno.test('endereço de anexo sem https ou com espaço é recusado', () => {
  for (const url of [midia(`${CONTATO}/a.png`).replace('https:', 'http:'), midia(`${CONTATO}/a b.png`)]) {
    try {
      pastaDoAnexo(url);
    } catch (erro) {
      if (erro instanceof EnderecoDeAnexoInvalido) continue;
      throw erro;
    }
    throw new Error(`deveria recusar: ${url}`);
  }
});

Deno.test('só a pasta de outro contato, em conversa, pede conferência', () => {
  const casosDePasta: Array<[string, string | null, string | null]> = [
    [midia(`${CONTATO}/a.png`), CONTATO, null],
    [midia(`${OUTRO}/a.png`), CONTATO, OUTRO],
    [midia('image/a.png'), CONTATO, null],
    [`https://proj.supabase.co/storage/v1/object/public/audio-memes/${OUTRO}/a.mp3`, CONTATO, null],
    ['https://imagedelivery.net/conta/foto/public', CONTATO, null],
  ];
  for (const [url, contato, esperado] of casosDePasta) {
    const obtido = pastaDeOutroContato(url, contato);
    if (obtido !== esperado) throw new Error(`${url}: esperava ${esperado}, veio ${obtido}`);
  }
});
