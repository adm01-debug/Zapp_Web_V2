import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Json, Tables } from '@/integrations/supabase/types';

/**
 * Histórico de versões (`public.entity_versions`) — hoje só de `playbooks`.
 *
 * O banco grava cada criação/edição/exclusão por gatilho (`entity_versions_snapshot`);
 * o cliente só LÊ (a RLS bloqueia INSERT e só admin/supervisor lê). Restaurar não toca a
 * tabela de versões: reaplica `data` em `playbooks` por UPDATE/INSERT normal, e o gatilho
 * registra uma NOVA versão (o histórico antigo nunca é reescrito).
 */

export type EntityVersionRow = Tables<'entity_versions'>;

export const ENTITY_VERSIONS_LIMIT = 50;
/** `change_summary` que o gatilho grava no DELETE. */
export const RESUMO_EXCLUIDO = 'Excluído';

export const entityVersionsKey = (entityType: string, entityId: string | null) =>
  ['entity-versions', entityType, entityId] as const;
export const deletedEntitiesKey = (entityType: string) => ['entity-versions-deleted', entityType] as const;

export interface EntityVersionsData {
  versions: EntityVersionRow[];
  /** `auth.uid()` de quem mudou -> nome do perfil. Vazio se a leitura dos nomes falhar. */
  names: Record<string, string>;
}

async function nomesDosAutores(versions: EntityVersionRow[]): Promise<Record<string, string>> {
  const ids = [...new Set(versions.map((v) => v.changed_by).filter((id): id is string => !!id))];
  const names: Record<string, string> = {};
  if (ids.length === 0) return names;
  const { data } = await supabase.from('profiles').select('user_id, name').in('user_id', ids);
  for (const perfil of data ?? []) names[perfil.user_id] = perfil.name;
  return names;
}

export function useEntityVersions(entityType: string, entityId: string | null, enabled = true) {
  return useQuery<EntityVersionsData>({
    queryKey: entityVersionsKey(entityType, entityId),
    enabled: enabled && !!entityId,
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('entity_versions')
        .select('*')
        .eq('entity_type', entityType)
        .eq('entity_id', entityId as string)
        .order('version_number', { ascending: false })
        .limit(ENTITY_VERSIONS_LIMIT);
      if (error) throw new Error(error.message || 'Falha ao ler o histórico');
      const versions = data ?? [];
      return { versions, names: await nomesDosAutores(versions) };
    },
  });
}

/**
 * Entidades excluídas: a última versão da entidade é a de DELETE. Uma recriação (INSERT
 * com o mesmo id) grava versão nova depois do DELETE, então a entidade sai da lista —
 * `existingIds` cobre isso sem uma segunda consulta.
 */
export function useDeletedEntities(entityType: string, existingIds: string[], enabled = true) {
  return useQuery<EntityVersionsData>({
    queryKey: [...deletedEntitiesKey(entityType), [...existingIds].sort().join(',')],
    enabled,
    staleTime: 0,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('entity_versions')
        .select('*')
        .eq('entity_type', entityType)
        .eq('change_summary', RESUMO_EXCLUIDO)
        .order('created_at', { ascending: false })
        .limit(ENTITY_VERSIONS_LIMIT);
      if (error) throw new Error(error.message || 'Falha ao ler os excluídos');
      const vistos = new Set<string>(existingIds);
      const versions: EntityVersionRow[] = [];
      for (const linha of data ?? []) {
        if (vistos.has(linha.entity_id)) continue;
        vistos.add(linha.entity_id);
        versions.push(linha);
      }
      return { versions, names: await nomesDosAutores(versions) };
    },
  });
}

/** Campos de um playbook como o gatilho os guarda em `data` (linha inteira de `playbooks`). */
export interface PlaybookSnapshot {
  name: string;
  description: string | null;
  category: string;
  steps: Json;
  is_active: boolean;
}

export function playbookDaVersao(data: Json): PlaybookSnapshot {
  const origem = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  return {
    name: typeof origem.name === 'string' ? origem.name : '',
    description: typeof origem.description === 'string' ? origem.description : null,
    category: typeof origem.category === 'string' ? origem.category : 'general',
    steps: Array.isArray(origem.steps) ? origem.steps : [],
    is_active: typeof origem.is_active === 'boolean' ? origem.is_active : true,
  };
}

/** Restaura uma versão sobre o playbook existente (UPDATE normal; gera NOVA versão). */
export async function restaurarVersaoDePlaybook(playbookId: string, data: Json): Promise<void> {
  const { data: linhas, error } = await supabase
    .from('playbooks')
    .update(playbookDaVersao(data))
    .eq('id', playbookId)
    .select('id');
  if (error) throw new Error(error.message || 'Falha ao restaurar a versão');
  // RLS que filtra a linha não dá erro: 0 linhas = nada foi restaurado.
  if ((linhas ?? []).length === 0) throw new Error('Playbook não encontrado ou sem permissão para editar');
}

/** Recria um playbook excluído com o MESMO id (INSERT normal; gera NOVA versão). */
export async function recriarPlaybookExcluido(playbookId: string, data: Json): Promise<void> {
  const { error } = await supabase.from('playbooks').insert({ id: playbookId, ...playbookDaVersao(data) });
  if (error) throw new Error(error.message || 'Falha ao recriar o playbook');
}

const CATEGORIAS: Record<string, string> = {
  sales: 'Vendas',
  support: 'Suporte',
  billing: 'Financeiro',
  complaint: 'Reclamação',
  onboarding: 'Onboarding',
  general: 'Geral',
};

export interface PlaybookAtual {
  id: string;
  name: string;
  description: string | null;
  category: string;
  steps: unknown[];
  is_active: boolean;
}

export interface Diferenca {
  campo: string;
  versao: string;
  atual: string;
  mudou: boolean;
}

/** Comparação enxuta da versão escolhida com o playbook de hoje. */
export function compararComAtual(versao: PlaybookSnapshot, atual: PlaybookAtual): Diferenca[] {
  const passosVersao = Array.isArray(versao.steps) ? versao.steps : [];
  const passosAtuais = atual.steps;
  const total = Math.max(passosVersao.length, passosAtuais.length);
  let alterados = 0;
  for (let i = 0; i < total; i += 1) {
    if (JSON.stringify(passosVersao[i] ?? null) !== JSON.stringify(passosAtuais[i] ?? null)) alterados += 1;
  }
  const linha = (campo: string, v: string, a: string): Diferenca => ({ campo, versao: v, atual: a, mudou: v !== a });
  return [
    linha('Nome', versao.name, atual.name),
    linha('Categoria', CATEGORIAS[versao.category] ?? versao.category, CATEGORIAS[atual.category] ?? atual.category),
    linha('Ativo', versao.is_active ? 'Sim' : 'Não', atual.is_active ? 'Sim' : 'Não'),
    linha('Passos', String(passosVersao.length), String(passosAtuais.length)),
    linha('Passos que mudaram', String(alterados), '—'),
  ];
}
