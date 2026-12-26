/**
 * Registrador de erro injetável (E083): os quatro handlers de servidor avisam
 * pelo `logErro` do sistema; sem ele, por `console.error`, como sempre foi. O
 * que vai para o registrador é só tipo, id do evento e código/motivo — nunca o
 * corpo do evento nem o texto livre do erro do banco.
 *
 *   deno test --node-modules-dir=none edge/_shared/promo-tarefas/registrador.test.ts
 */
import { assert, assertEquals } from 'jsr:@std/assert@1';
import { cabecalhosAssinados } from './assinatura.ts';
import { criarHandlerApi } from './api.ts';
import type { BancoTarefas } from './banco.ts';
import { criarHandlerDespachante, criarHandlerRecebedor, type CaixaDeEntrada, type FilaDeSaida } from './eventos.ts';
import { type LogErro, motivoDoErro, registradorDe } from './http.ts';
import { criarHandlerInbox } from './inbox.ts';
import { REGISTRO, type Registro } from './contratos.gerado.ts';

const SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres!!';
const EV = '11111111-1111-4111-8111-111111111111';
const UUID_A = '22222222-2222-4222-8222-222222222222';
// Dado pessoal de mentira: não pode aparecer em nenhuma linha de log.
const EMAIL = 'maria.souza@cliente.example';
const CPF = '123.456.789-09';

/** Erro como o supabase-js devolve: o `details` do Postgres traz o valor da linha. */
function erroDoBanco() {
  return {
    code: '23505',
    message: `duplicate key value violates unique constraint "contatos_email_key" (${EMAIL})`,
    details: `Key (email)=(${EMAIL}) already exists. Failing row contains (${CPF}).`,
    hint: SEGREDO,
  };
}

const EVENTO = {
  evento_id: EV, tipo: 'pedido.criado', versao: 1, origem: 'promo_champions',
  ocorrido_em: '2026-12-11T12:00:00Z',
  ids: { champions_pedido_id: UUID_A },
  dados: { numero: 'PED-1', email: EMAIL, cpf: CPF },
};

const bancoQueFalha: BancoTarefas = {
  processarEvento: () => Promise.reject(erroDoBanco()),
  listar: () => Promise.reject(erroDoBanco()),
  atualizar: () => Promise.reject(erroDoBanco()),
};
const caixaQueFalha: CaixaDeEntrada = { receber: () => Promise.reject(erroDoBanco()) };
const filaQueFalha: FilaDeSaida = {
  reservarLote: () => Promise.reject(erroDoBanco()),
  finalizar: () => Promise.resolve(null),
};

async function postAssinado(corpo: unknown): Promise<{ req: Request; assinatura: string }> {
  const texto = JSON.stringify(corpo);
  const headers = await cabecalhosAssinados(SEGREDO, texto);
  const assinatura = Object.entries(headers).find(([nome]) => nome.toLowerCase().includes('signature'))?.[1] ?? '';
  return { req: new Request('http://local/edge', { method: 'POST', headers, body: texto }), assinatura };
}

/** Cada caso: monta o handler com o registrador dado e devolve o pedido que o faz falhar. */
/** Registro sem versão de saída: aqui se testa o defeito, não o aviso de `pedido.criado@1` (0.23.0). */
const EM_DIA: Registro = { ...REGISTRO, eventos: REGISTRO.eventos.map(({ descontinuado: _sai, ...e }) => e) };

const CASOS: Array<{
  nome: string;
  prefixo: string;
  status: number;
  chamar: (logErro?: LogErro) => Promise<{ res: Response; assinatura: string }>;
}> = [
  {
    nome: 'tarefas-api', prefixo: 'tarefas-api: falha', status: 500,
    chamar: async (logErro) => {
      const { req, assinatura } = await postAssinado({ acao: 'listar', responsavel_id: UUID_A, observacao: EMAIL });
      return { res: await criarHandlerApi({ segredos: [SEGREDO], banco: bancoQueFalha, logErro })(req), assinatura };
    },
  },
  {
    nome: 'tarefas-inbox', prefixo: 'tarefas-inbox: falha ao processar', status: 500,
    chamar: async (logErro) => {
      const { req, assinatura } = await postAssinado(EVENTO);
      return { res: await criarHandlerInbox({ segredos: [SEGREDO], banco: bancoQueFalha, registro: EM_DIA, logErro })(req), assinatura };
    },
  },
  {
    nome: 'eventos-inbox', prefixo: 'eventos-inbox: falha', status: 500,
    chamar: async (logErro) => {
      const { req, assinatura } = await postAssinado(EVENTO);
      return { res: await criarHandlerRecebedor({ segredos: [SEGREDO], caixa: caixaQueFalha, registro: EM_DIA, logErro })(req), assinatura };
    },
  },
  {
    nome: 'eventos-inbox (contrato em avisar)', prefixo: 'eventos-inbox: contrato_invalido', status: 200,
    chamar: async (logErro) => {
      const { req, assinatura } = await postAssinado(EVENTO);
      const caixa: CaixaDeEntrada = { receber: () => Promise.resolve(true) };
      return {
        res: await criarHandlerRecebedor({ segredos: [SEGREDO], caixa, registro: EM_DIA, modoContrato: 'avisar', logErro })(req),
        assinatura,
      };
    },
  },
  {
    nome: 'eventos-inbox (tipo sem contrato em avisar)', prefixo: 'eventos-inbox: contrato_nao_registrado', status: 200,
    chamar: async (logErro) => {
      const { req, assinatura } = await postAssinado({ ...EVENTO, tipo: 'tipo.que.ninguem.registrou' });
      const caixa: CaixaDeEntrada = { receber: () => Promise.resolve(true) };
      return {
        res: await criarHandlerRecebedor({ segredos: [SEGREDO], caixa, registro: EM_DIA, modoContrato: 'avisar', logErro })(req),
        assinatura,
      };
    },
  },
  {
    nome: 'eventos-despachante', prefixo: 'eventos-despachante: falha', status: 500,
    chamar: async (logErro) => {
      const req = new Request('http://local/edge', { method: 'POST', headers: { 'x-cron-secret': SEGREDO } });
      const h = criarHandlerDespachante({ segredoCron: SEGREDO, fila: filaQueFalha, segredoDe: () => SEGREDO, logErro });
      return { res: await h(req), assinatura: '' };
    },
  },
];

/** Troca `console.error` por um espião durante `fn` e devolve o que ele viu. */
async function espiandoConsole<T>(fn: () => Promise<T>): Promise<{ valor: T; chamadas: unknown[][] }> {
  const original = console.error;
  const chamadas: unknown[][] = [];
  console.error = (...args: unknown[]) => { chamadas.push(args); };
  try {
    return { valor: await fn(), chamadas };
  } finally {
    console.error = original;
  }
}

/** A linha como um registrador de texto a gravaria (objeto vira JSON, para não esconder nada). */
function comoTexto(args: unknown[]): string {
  return args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
}

function conferirSemDadoSensivel(linha: string, assinatura: string) {
  // Nome de campo do contrato (`payload.dados.item`) pode; valor do evento e texto do banco, não.
  for (const proibido of [EMAIL, CPF, SEGREDO, 'PED-1', 'Failing row', 'duplicate key', 'already exists']) {
    assert(!linha.includes(proibido), `a linha de log não pode conter "${proibido}": ${linha}`);
  }
  if (assinatura) assert(!linha.includes(assinatura), `a linha de log não pode conter a assinatura: ${linha}`);
}

for (const caso of CASOS) {
  Deno.test(`${caso.nome}: sem registrador, o erro vai para console.error (como sempre foi)`, async () => {
    const { valor, chamadas } = await espiandoConsole(() => caso.chamar());
    assertEquals(valor.res.status, caso.status);
    await valor.res.body?.cancel();
    assertEquals(chamadas.length, 1);
    assertEquals(chamadas[0][0], caso.prefixo);
    conferirSemDadoSensivel(comoTexto(chamadas[0]), valor.assinatura);
  });

  Deno.test(`${caso.nome}: com registrador injetado, ele é chamado e console.error não`, async () => {
    const recebidas: unknown[][] = [];
    const { valor, chamadas } = await espiandoConsole(() => caso.chamar((...args) => { recebidas.push(args); }));
    assertEquals(valor.res.status, caso.status);
    await valor.res.body?.cancel();
    assertEquals(chamadas.length, 0, 'console.error não pode ser chamado quando o sistema injeta o registrador');
    assertEquals(recebidas.length, 1);
    assertEquals(recebidas[0][0], caso.prefixo);
    // Só texto e número: nenhum objeto de erro (nem o corpo) chega ao registrador.
    for (const arg of recebidas[0]) assert(typeof arg === 'string' || typeof arg === 'number', `argumento não é texto: ${typeof arg}`);
    conferirSemDadoSensivel(comoTexto(recebidas[0]), valor.assinatura);
  });
}

Deno.test('as falhas levam tipo, id do evento e código — o suficiente para achar o evento', async () => {
  const recebidas: unknown[][] = [];
  const log: LogErro = (...args) => { recebidas.push(args); };
  for (const nome of ['tarefas-inbox', 'eventos-inbox']) {
    const { res } = await CASOS.find((c) => c.nome === nome)!.chamar(log);
    await res.body?.cancel();
  }
  assertEquals(recebidas, [
    ['tarefas-inbox: falha ao processar', 'pedido.criado', EV, '23505'],
    ['eventos-inbox: falha', 'pedido.criado', EV, '23505'],
  ]);
});

Deno.test('registradorDe: devolve o injetado; sem ele, o console.error do momento da chamada', () => {
  const meu: LogErro = () => {};
  assertEquals(registradorDe(meu), meu);
  assertEquals(registradorDe(), console.error);
  assertEquals(registradorDe(undefined), console.error);
});

Deno.test('motivoDoErro: só nome, código e motivo em snake_case; texto livre fica de fora', () => {
  assertEquals(motivoDoErro(erroDoBanco()), '23505');
  assertEquals(motivoDoErro(new Error('coluna_cheia')), 'Error coluna_cheia');
  assertEquals(motivoDoErro(new TypeError(`fetch falhou para ${EMAIL}`)), 'TypeError');
  assertEquals(motivoDoErro({ code: 'PGRST116', message: 'JSON object requested, multiple rows returned' }), 'PGRST116');
  assertEquals(motivoDoErro('falha_de_rede'), 'falha_de_rede');
  // Um valor solto (CPF só com dígitos, nome, e-mail) não passa por código nem por motivo.
  assertEquals(motivoDoErro({ code: '12345678909', message: 'Maria' }), 'erro_sem_codigo');
  assertEquals(motivoDoErro(EMAIL), 'erro_sem_codigo');
  assertEquals(motivoDoErro(null), 'erro_sem_codigo');
  assertEquals(motivoDoErro(undefined), 'erro_sem_codigo');
});
