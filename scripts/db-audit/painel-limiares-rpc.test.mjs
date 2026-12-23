/**
 * Contrato da migration 20261219216000_painel_limiares_ia_ops.sql.
 *
 * Três tabelas de configuração mandavam no alerta e no custo sem nenhuma tela:
 * `ops_alert_thresholds` (RLS habilitada SEM policy e sem grant para `authenticated`),
 * `ai_alert_thresholds` (só SELECT) e `ai_model_prices` (INSERT/UPDATE barrados pela
 * RLS). A migration acrescenta a camada de RPCs do painel; este contrato trava o que
 * ela NÃO pode perder:
 *
 *  - toda RPC passa pela guarda (`limiares_painel_guarda`), leitura com `false` e
 *    escrita com `true` — leitura é admin ou supervisor, escrita é só admin;
 *  - nenhuma RPC é concedida a `anon` (só `authenticated`);
 *  - `public` perde EXECUTE em todas elas (não herda por padrão);
 *  - toda escrita grava trilha em `audit_logs`;
 *  - nenhuma policy de tabela é criada, alterada ou removida aqui;
 *  - preço novo fecha a janela anterior do mesmo modelo e unidade (duas janelas
 *    abertas deixariam o custo de `ai_usage_cost_summary` ambíguo);
 *  - limiar de operação só atualiza sinal existente (`sinal_desconhecido`).
 *
 * Prova de comportamento (PostgreSQL 16 descartável, 16 casos) está no corpo da PR:
 * sem sessão, atendente, `anon` sem EXECUTE, supervisor lê mas não escreve, cada ação,
 * limiar inválido, janela de preço fechada e a trilha gravada.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const sql = await readFile(
  new URL('../../supabase/migrations/20261219216000_painel_limiares_ia_ops.sql', import.meta.url),
  'utf8',
);

/** O mesmo arquivo sem as linhas de comentário: contagem não pode cair na prosa do topo. */
const codigo = sql
  .split('\n')
  .filter((linha) => !linha.trimStart().startsWith('--'))
  .join('\n');

const LEITURAS = [
  'limiares_ia_listar',
  'limiares_ops_listar',
  'precos_modelo_ia_listar',
  'ops_saude_painel',
];

const ESCRITAS = [
  'limiar_ia_salvar',
  'limiar_ops_salvar',
  'preco_modelo_ia_registrar',
  'ops_alertas_checar_agora',
];

/** Corpo de uma função `create or replace function public.<nome>(` até o `$$;` final. */
function corpoDa(nome) {
  const inicio = codigo.indexOf(`create or replace function public.${nome}(`);
  assert.notEqual(inicio, -1, `função ${nome} não existe na migration`);
  const fim = codigo.indexOf('$$;', inicio);
  assert.notEqual(fim, -1, `função ${nome} sem fechamento $$;`);
  return codigo.slice(inicio, fim);
}

test('toda leitura chama a guarda em modo leitura', () => {
  for (const nome of LEITURAS) {
    assert.match(
      corpoDa(nome),
      /perform public\.limiares_painel_guarda\(false\)/,
      `${nome} não chama a guarda de leitura`,
    );
  }
});

test('toda escrita chama a guarda em modo escrita (só admin)', () => {
  for (const nome of ESCRITAS) {
    assert.match(
      corpoDa(nome),
      /perform public\.limiares_painel_guarda\(true\)/,
      `${nome} não chama a guarda de escrita`,
    );
  }
});

test('a guarda separa leitura (admin ou supervisor) de escrita (admin)', () => {
  const guarda = corpoDa('limiares_painel_guarda');
  assert.match(guarda, /if auth\.uid\(\) is null then\s*\n\s*raise exception 'not_authenticated'/);
  assert.match(guarda, /if p_escrita then\s*\n\s*if not public\.is_admin\(auth\.uid\(\)\)/);
  assert.match(guarda, /elsif not public\.is_admin_or_supervisor\(auth\.uid\(\)\)/);
});

test('toda função é SECURITY DEFINER com search_path fixo', () => {
  const total = LEITURAS.length + ESCRITAS.length + 1; // +1 = a própria guarda
  const definer = codigo.match(/security definer/g) ?? [];
  const caminhos = codigo.match(/set search_path to 'pg_catalog', 'public'/g) ?? [];
  assert.equal(definer.length, total, `esperado ${total} security definer, achei ${definer.length}`);
  assert.equal(caminhos.length, total, `esperado ${total} search_path fixos, achei ${caminhos.length}`);
});

test('nada é concedido a anon e public perde EXECUTE em tudo', () => {
  assert.equal(/grant execute on function[^;]*to[^;]*anon/.test(codigo), false, 'alguma RPC foi concedida a anon');
  for (const nome of [...LEITURAS, ...ESCRITAS, 'limiares_painel_guarda']) {
    assert.match(
      codigo,
      new RegExp(`revoke all on function public\\.${nome}\\(`),
      `${nome} não teve EXECUTE revogado de public`,
    );
  }
  // A guarda não recebe EXECUTE: ela só existe para as RPCs chamarem.
  assert.equal(
    /grant execute on function public\.limiares_painel_guarda/.test(codigo),
    false,
    'a guarda não pode receber EXECUTE',
  );
});

test('toda escrita grava trilha em audit_logs com a ação correspondente', () => {
  for (const nome of ESCRITAS) {
    const corpo = corpoDa(nome);
    assert.match(corpo, /insert into public\.audit_logs \(user_id, action, entity_type, entity_id, details\)/, `${nome} sem trilha`);
    assert.match(corpo, new RegExp(`'${nome}'`), `${nome} não grava o próprio nome como ação`);
  }
});

test('a migration não cria, altera nem apaga policy de tabela', () => {
  for (const proibido of [/create policy/i, /alter policy/i, /drop policy/i, /alter table[^;]*enable row level security/i]) {
    assert.equal(proibido.test(codigo), false, `a migration mexe em RLS: ${proibido}`);
  }
});

test('preço novo fecha a janela anterior do mesmo modelo e unidade', () => {
  const corpo = corpoDa('preco_modelo_ia_registrar');
  assert.match(corpo, /update public\.ai_model_prices[\s\S]*set valid_to = v_agora/);
  assert.match(corpo, /and pr\.unit = p_unidade/);
  assert.match(corpo, /and pr\.valid_to is null/);
  assert.match(corpo, /insert into public\.ai_model_prices/);
});

test('limiar de operação só atualiza sinal que já existe', () => {
  const corpo = corpoDa('limiar_ops_salvar');
  assert.match(corpo, /update public\.ops_alert_thresholds/);
  assert.equal(/insert into public\.ops_alert_thresholds/.test(corpo), false, 'sinal novo não pode ser inventado pela tela');
  assert.match(corpo, /raise exception 'sinal_desconhecido'/);
});

test('as ações de operação delegam às rotinas existentes, sem reimplementar regra', () => {
  assert.match(corpoDa('ops_saude_painel'), /return public\.ops_health_snapshot\(\)/);
  assert.match(corpoDa('ops_alertas_checar_agora'), /public\.ops_alert_check\(\)/);
  assert.equal(/warroom_alerts/.test(codigo), false, 'o painel não escreve alerta direto: quem escreve é ops_alert_check');
});

test('valor inválido é recusado antes de tocar na tabela', () => {
  assert.match(corpoDa('limiar_ia_salvar'), /raise exception 'limiar_invalido'/);
  assert.match(corpoDa('limiar_ia_salvar'), /raise exception 'amostras_invalidas'/);
  assert.match(corpoDa('limiar_ops_salvar'), /raise exception 'limiar_invalido'/);
  assert.match(corpoDa('preco_modelo_ia_registrar'), /raise exception 'preco_invalido'/);
  assert.match(corpoDa('preco_modelo_ia_registrar'), /raise exception 'unidade_invalida'/);
});

test('a leitura de preços tem teto de linhas', () => {
  assert.match(corpoDa('precos_modelo_ia_listar'), /least\(greatest\(coalesce\(p_limite, 100\), 1\), 500\)/);
});
