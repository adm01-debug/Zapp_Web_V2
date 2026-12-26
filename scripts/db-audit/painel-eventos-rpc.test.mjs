/**
 * Contrato da migration 20261219206000_painel_eventos_operacao.sql.
 *
 * A malha de eventos entrou em produção sem tela: `outbox`, `outbox_entregas`,
 * `evento_inbox`, `evento_publicacao_falha` e `pode_fechar_sinais` têm RLS
 * habilitada SEM policy (só `service_role` lê) e as rotinas de conserto
 * (`eventos_reenfileirar`, `eventos_reprocessar_entrada`,
 * `eventos_republicar_sem_destino`, `eventos_reenviar_janela`) só tinham EXECUTE
 * para `postgres`/`service_role`. A migration acrescenta a camada de RPCs do
 * painel; este contrato trava o que ela NÃO pode perder:
 *
 *  - toda RPC passa pela guarda de admin (`eventos_painel_guarda`);
 *  - nenhuma RPC é concedida a `anon` (só `authenticated`);
 *  - `public` perde EXECUTE em todas elas (não herda por padrão);
 *  - as ações gravam trilha em `audit_logs`;
 *  - a janela de reenvio é limitada a 24 h;
 *  - o sinal "pode fechar" nunca devolve o texto da mensagem nem o telefone cru.
 *
 * Prova de comportamento (PostgreSQL 16 descartável, 17 casos) está no corpo da PR:
 * guarda sem sessão, não-admin, `anon` sem EXECUTE, leitura de admin, cada ação e a
 * trilha gravada.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const sql = await readFile(
  new URL('../../supabase/migrations/20261219206000_painel_eventos_operacao.sql', import.meta.url),
  'utf8',
);

/** O mesmo arquivo sem as linhas de comentário: contagem não pode cair na prosa do topo. */
const codigo = sql
  .split('\n')
  .filter((linha) => !linha.trimStart().startsWith('--'))
  .join('\n');

const LEITURAS = [
  'eventos_painel_fila',
  'eventos_painel_entregas',
  'eventos_painel_entradas',
  'eventos_painel_falhas',
  'eventos_painel_sinais',
];

const ACOES = [
  'eventos_admin_reenfileirar',
  'eventos_admin_reprocessar_entrada',
  'eventos_admin_republicar_sem_destino',
  'eventos_admin_reenviar_janela',
];

test('a guarda exige sessão e papel admin', () => {
  assert.match(sql, /create or replace function public\.eventos_painel_guarda\(\)/i);
  assert.match(sql, /if auth\.uid\(\) is null then\s*\n\s*raise exception 'not_authenticated' using errcode = '42501'/i);
  assert.match(sql, /if not public\.is_admin\(auth\.uid\(\)\) then\s*\n\s*raise exception 'not_authorized' using errcode = '42501'/i);
});

test('toda RPC do painel chama a guarda antes de ler ou escrever', () => {
  for (const fn of [...LEITURAS, ...ACOES]) {
    const corpo = sql.slice(sql.indexOf(`function public.${fn}(`));
    const fim = corpo.indexOf('$$;');
    assert.ok(fim > 0, `corpo de ${fn} não encontrado`);
    assert.match(corpo.slice(0, fim), /perform public\.eventos_painel_guarda\(\)/i, `${fn} sem guarda`);
  }
});

test('as RPCs são SECURITY DEFINER com search_path fixo', () => {
  const definers = codigo.match(/security definer/gi) ?? [];
  assert.equal(definers.length, LEITURAS.length + ACOES.length + 1); // +1 = a guarda
  const paths = codigo.match(/set search_path to 'pg_catalog', 'public'/gi) ?? [];
  assert.equal(paths.length, LEITURAS.length + ACOES.length + 1);
});

test('nada é concedido a anon e public perde EXECUTE', () => {
  assert.doesNotMatch(sql, /grant execute on function public\.eventos_(painel|admin)[^;]*to[^;]*anon/i);
  for (const fn of [...LEITURAS, ...ACOES, 'eventos_painel_guarda']) {
    assert.match(sql, new RegExp(`revoke all on function public\\.${fn}\\(`, 'i'), `${fn} sem revoke de public`);
  }
  // A guarda é interna: ela NÃO recebe EXECUTE de authenticated.
  assert.doesNotMatch(sql, /grant execute on function public\.eventos_painel_guarda\(\) to authenticated/i);
  for (const fn of [...LEITURAS, ...ACOES]) {
    assert.match(sql, new RegExp(`grant execute on function public\\.${fn}\\([^)]*\\) to authenticated`, 'i'), `${fn} sem grant a authenticated`);
  }
});

test('cada ação grava trilha em audit_logs', () => {
  const trilhas = sql.match(/insert into public\.audit_logs/gi) ?? [];
  assert.equal(trilhas.length, ACOES.length);
  for (const acao of ['eventos_reenfileirar', 'eventos_reprocessar_entrada', 'eventos_republicar_sem_destino', 'eventos_reenviar_janela']) {
    assert.match(sql, new RegExp(`'${acao}', 'evento'`, 'i'), `trilha de ${acao} ausente`);
  }
});

test('a janela de reenvio é limitada a 24 h e recusa intervalo invertido', () => {
  assert.match(sql, /p_ate - p_de > interval '24 hours'/i);
  assert.match(sql, /raise exception 'janela_longa_demais'/i);
  assert.match(sql, /p_de > p_ate then\s*\n\s*raise exception 'janela_invalida'/i);
});

test('os limites de linha são travados no servidor', () => {
  const limites = sql.match(/least\(greatest\(coalesce\(p_limite, \d+\), 1\), \d+\)/gi) ?? [];
  // 4 leituras com p_limite + a ação de republicar
  assert.equal(limites.length, 5);
});

test('o sinal "pode fechar" não devolve texto da mensagem nem telefone cru', () => {
  const corpo = sql.slice(sql.indexOf('function public.eventos_painel_sinais('));
  const fim = corpo.indexOf('$$;');
  const sinais = corpo.slice(0, fim);
  const assinatura = sinais.slice(sinais.indexOf('returns table('), sinais.indexOf(')\nlanguage'));
  // A assinatura de saída não tem `texto` nem `telefone` cru: só a versão mascarada.
  assert.doesNotMatch(assinatura, /\btexto\b/i);
  assert.doesNotMatch(assinatura, /^\s*telefone\s+text/im);
  assert.match(assinatura, /telefone_mascarado text/i);
  // O corpo lê a coluna só para mascarar — nunca a devolve inteira.
  assert.doesNotMatch(sinais, /\bs\.texto\b/i);
  assert.match(sinais, /right\(s\.telefone, 4\)/i);
});

test('as ações delegam às rotinas existentes em vez de reescrever o conserto', () => {
  assert.match(sql, /public\.eventos_reenfileirar\(p_evento_id, p_destino\)/i);
  assert.match(sql, /public\.eventos_reprocessar_entrada\(p_evento_id\)/i);
  assert.match(sql, /public\.eventos_republicar_sem_destino\(p_tipo, v_limite\)/i);
  assert.match(sql, /public\.eventos_reenviar_janela\(p_destino, p_de, p_ate\)/i);
  // Nenhum UPDATE direto nas tabelas da malha: o contrato de conserto é das rotinas.
  assert.doesNotMatch(sql, /update public\.outbox_entregas/i);
  assert.doesNotMatch(sql, /update public\.evento_inbox/i);
});
