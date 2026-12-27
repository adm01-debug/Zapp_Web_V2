/**
 * A-06: o painel da tarefa na fonte da tabela `tarefas` — checklist, comentários
 * com @menção, anexos (Storage, SHA-256, até 25 MB), histórico, resultado,
 * estimativa e cronômetro. Tudo passa pela RLS do modelo SQL: quem vê a tarefa lê,
 * quem edita grava; nada se apaga (não há DELETE nem troca de arquivo).
 */
import type { AnexoPainel, ComentarioPainel, DadosDoPainel, EventoPainel, FonteDoPainel, ItemChecklistPainel } from '../adapter';
import type { ClienteSupabase } from './supabaseConversationTasks';
import { MAX_ANEXO_BYTES, validarAnexo } from '../hooks/tasks/colaboracao';

export const BUCKET_ANEXOS = 'tarefas-anexos';
const LIMITE_HISTORICO = 200;
/** O PostgREST corta em 1000 sem avisar: a lista pede o teto e, passando dele, fica o mais recente. */
const LIMITE_LISTA = 500;

/** SHA-256 em hex do conteúdo do arquivo (o banco confere o formato). */
export async function sha256Hex(dados: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', dados);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Nome seguro para a chave do Storage (sem barra, sem espaço repetido, até 120 caracteres). */
export function nomeNoStorage(nome: string): string {
  const limpo = nome.normalize('NFC').replace(/[\\/]+/g, '-').replace(/\s+/g, ' ').trim();
  return (limpo || 'arquivo').slice(0, 120);
}

function falhou(error: unknown): never {
  throw error instanceof Error ? error : Object.assign(new Error((error as { message?: string })?.message ?? 'erro'), error as object);
}

export function criarPainelTarefas(
  supabase: ClienteSupabase,
  colegas?: () => Promise<Array<{ id: string; nome: string }>>,
): FonteDoPainel {
  return {
    async carregar(tarefaId): Promise<DadosDoPainel> {
      const [tarefa, checklist, comentarios, anexos, historico] = await Promise.all([
        supabase.from('tarefas').select('resultado,estimativa_minutos,tempo_gasto_minutos,cronometro_iniciado_em')
          .eq('id', tarefaId).single(),
        supabase.from('tarefa_checklist').select('id,item,obrigatorio,feito,posicao')
          .eq('tarefa_id', tarefaId).order('posicao', { ascending: true }).order('id', { ascending: true }).limit(LIMITE_LISTA),
        supabase.from('tarefa_comentarios').select('id,autor_id,texto,mencoes,criado_em')
          .eq('tarefa_id', tarefaId).order('criado_em', { ascending: false }).limit(LIMITE_LISTA),
        supabase.from('tarefa_anexos').select('id,nome,tipo,tamanho_bytes,hash_sha256,enviado_por_id,criado_em')
          .eq('tarefa_id', tarefaId).order('criado_em', { ascending: false }).limit(LIMITE_LISTA),
        supabase.from('tarefa_eventos').select('seq,tipo,autor_id,dados,criado_em')
          .eq('tarefa_id', tarefaId).order('seq', { ascending: false }).limit(LIMITE_HISTORICO),
      ]);
      for (const r of [tarefa, checklist, comentarios, anexos, historico]) if (r.error) falhou(r.error);
      const t = (tarefa.data ?? {}) as Partial<DadosDoPainel>;
      return {
        checklist: (checklist.data ?? []) as ItemChecklistPainel[],
        comentarios: ((comentarios.data ?? []) as ComentarioPainel[]).map((c) => ({ ...c, mencoes: c.mencoes ?? [] })).reverse(),
        anexos: [...((anexos.data ?? []) as AnexoPainel[])].reverse(),
        historico: (historico.data ?? []) as EventoPainel[],
        resultado: t.resultado ?? null,
        estimativa_minutos: t.estimativa_minutos ?? null,
        tempo_gasto_minutos: t.tempo_gasto_minutos ?? 0,
        cronometro_iniciado_em: t.cronometro_iniciado_em ?? null,
      };
    },

    async adicionarItem(tarefaId, item, obrigatorio) {
      const { error } = await supabase.from('tarefa_checklist').insert({ tarefa_id: tarefaId, item: item.trim(), obrigatorio, posicao: 0 });
      if (error) falhou(error);
    },

    async marcarItem(itemId, feito, autorId) {
      const { error } = await supabase.from('tarefa_checklist')
        .update({ feito, feito_por_id: feito ? autorId : null, feito_em: feito ? new Date().toISOString() : null })
        .eq('id', itemId);
      if (error) falhou(error);
    },

    async comentar(tarefaId, autorId, texto, mencoes) {
      const { error } = await supabase.from('tarefa_comentarios').insert({ tarefa_id: tarefaId, autor_id: autorId, texto, mencoes });
      if (error) falhou(error);
    },

    async anexar(tarefaId, autorId, arquivo) {
      if (!supabase.storage) throw new Error('Este sistema não ligou o Storage dos anexos');
      if (arquivo.size > MAX_ANEXO_BYTES) throw Object.assign(new Error('Arquivo acima de 25 MB'), { hint: 'grande_demais' });
      const hash = await sha256Hex(await arquivo.arrayBuffer());
      const nome = nomeNoStorage(arquivo.name);
      const caminho = `${tarefaId}/${hash}-${nome}`;
      const conferido = validarAnexo({ caminho, tipo: arquivo.type, hash_sha256: hash, tamanhoBytes: arquivo.size });
      if (!conferido.ok) throw Object.assign(new Error(`Anexo recusado: ${conferido.reason}`), { hint: conferido.reason });
      const envio = await supabase.storage.from(BUCKET_ANEXOS).upload(caminho, arquivo, {
        upsert: false, contentType: arquivo.type || 'application/octet-stream',
      });
      // Mesmo conteúdo já enviado (mesmo hash e nome): o arquivo existe, só falta o registro.
      const jaExiste = envio.error && /exist|duplicate|409/i.test(JSON.stringify(envio.error));
      if (envio.error && !jaExiste) falhou(envio.error);
      const { error } = await supabase.from('tarefa_anexos').insert({
        tarefa_id: tarefaId, caminho, nome, tipo: arquivo.type || null,
        tamanho_bytes: arquivo.size, hash_sha256: hash, enviado_por_id: autorId,
      });
      if (error) falhou(error);
    },

    async salvarResultado(tarefaId, resultado) {
      const { error } = await supabase.from('tarefas').update({ resultado: resultado?.trim() || null }).eq('id', tarefaId);
      if (error) falhou(error);
    },

    async salvarEstimativa(tarefaId, minutos) {
      const { error } = await supabase.from('tarefas').update({ estimativa_minutos: minutos }).eq('id', tarefaId);
      if (error) falhou(error);
    },

    async cronometro(tarefaId, acao, minutos) {
      if (!supabase.rpc) throw new Error('Este sistema não ligou o RPC do cronômetro');
      const { error } = await supabase.rpc('tarefas_cronometro', { p_tarefa_id: tarefaId, p_acao: acao, p_minutos: minutos ?? null });
      if (error) falhou(error);
    },

    ...(colegas ? { listarColegas: colegas } : {}),
  };
}
