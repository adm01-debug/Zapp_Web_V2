/**
 * Integrações do ecossistema Promo — projetos, chaves, colaboradores, grupos e envios.
 *
 * O Zapp é a porta de mensagens do ecossistema: outros sistemas (Gifts, Champions,
 * Finance, Singu, Loggi, Lalamove, Fast Gravações, Supply, DP…) se identificam por
 * `external_projects` + `external_project_keys` e pedem envio; cada pedido vira linha
 * em `external_message_log`. Nada disso tinha tela: em 17/12/2026 havia 16 projetos,
 * 7 chaves ativas, 19 colaboradores espelhados, 5 grupos e 15 envios (3 com falha) e
 * só o SQL do banco mostrava isso.
 *
 * Quem barra é a RLS que já existe: as policies `external_*_admin_*` exigem
 * `is_admin_or_supervisor(auth.uid())`. Nenhuma policy foi criada ou afrouxada para
 * esta tela — por isso a leitura é direta nas tabelas, sem RPC nova.
 *
 * `external_project_keys.api_key_hash` NUNCA é selecionado: a tela diz que a chave
 * existe e está ativa, nunca o material dela.
 */
import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError, isAccessDeniedError } from '@/lib/rlsError';

export interface ProjetoDoEcossistema {
  slug: string;
  nome: string | null;
  ativo: boolean | null;
  /** Chave de API cadastrada e ativa para este projeto (nunca o hash). */
  temChaveAtiva: boolean;
  colaboradores: number;
  colaboradoresAtivos: number;
  grupos: number;
  enviados: number;
  falhas: number;
  ultimoEnvio: string | null;
}

export interface EnvioDoEcossistema {
  id: string;
  request_id: string | null;
  project: string | null;
  audience: string | null;
  channel: string | null;
  status: string | null;
  error_code: string | null;
  instance_id: string | null;
  created_at: string | null;
  completed_at: string | null;
}

export interface ColaboradorEspelhado {
  id: string;
  project: string | null;
  full_name: string | null;
  email: string | null;
  telefone_mascarado: string | null;
  active: boolean | null;
  updated_at: string | null;
}

/**
 * Rota de instância: qual conexão do WhatsApp atende cada par projeto/audiência.
 * A edge `external-send-message` resolve a instância nesta ordem — instância da própria
 * linha, ESTA rota, instância padrão do ambiente — e falha fechada sem nenhuma das três
 * (`resolveInstance`, index.ts:313). Até esta tela a tabela só podia ser preenchida por SQL.
 */
export interface RotaDeCanal {
  id: string;
  project: string;
  audience: 'collaborator' | 'group';
  instance_id: string;
  enabled: boolean;
  updated_at: string | null;
}

export interface InstanciaDisponivel {
  instance_id: string;
  name: string | null;
  status: string | null;
  padrao: boolean;
}

export interface GrupoEspelhado {
  id: string;
  project: string | null;
  group_key: string | null;
  display_name: string | null;
  active: boolean | null;
  instance_id: string | null;
}

export const CHAVE_ECOSSISTEMA = ['admin-ecossistema-integracoes'] as const;

interface RespostaCrua {
  data: Record<string, unknown>[] | null;
  error: { message: string } | null;
}

interface ConsultaCrua extends PromiseLike<RespostaCrua> {
  select(colunas: string): ConsultaCrua;
  order(coluna: string, opcoes?: { ascending?: boolean }): ConsultaCrua;
  limit(quantidade: number): ConsultaCrua;
  eq(coluna: string, valor: unknown): ConsultaCrua;
  upsert(valores: Record<string, unknown>, opcoes?: { onConflict?: string }): PromiseLike<{ error: { message: string } | null }>;
  delete(): ConsultaCrua;
}

/** Uma porta só para as tabelas `external_*`, ainda ausentes do tipo gerado. */
const bancoDoEcossistema = supabase as unknown as { from(tabela: string): ConsultaCrua };

/** Telefone de colaborador sai só com os 4 últimos dígitos, como no painel de eventos. */
export function mascararTelefone(valor: unknown): string | null {
  if (typeof valor !== 'string' || valor.trim() === '') return null;
  const limpo = valor.trim();
  if (limpo.length <= 4) return '•'.repeat(limpo.length);
  return '•'.repeat(limpo.length - 4) + limpo.slice(-4);
}

function texto(valor: unknown): string | null {
  return typeof valor === 'string' && valor.trim() !== '' ? valor : null;
}

/** Recusa de escrita da rota: a RLS exige admin ou supervisor. */
function mensagemDaEscrita(error: unknown): string {
  if (isAccessDeniedError(error)) return describeAccessError(error);
  const texto = error && typeof error === 'object' && 'message' in error ? String((error as { message: unknown }).message) : '';
  if (texto.includes('external_channel_routing_project_fk')) return 'Projeto não cadastrado na porta de mensagens.';
  if (texto.includes('external_channel_routing_audience_check')) return 'Público inválido: use colaborador ou grupo.';
  return 'Não foi possível gravar a rota. Tente novamente.';
}

function mensagemDeErro(error: unknown): string {
  if (isAccessDeniedError(error)) return describeAccessError(error);
  return 'Não foi possível ler as integrações do ecossistema. Tente novamente.';
}

interface LinhasCruas {
  projetos: Record<string, unknown>[];
  chaves: Record<string, unknown>[];
  colaboradores: Record<string, unknown>[];
  grupos: Record<string, unknown>[];
  envios: Record<string, unknown>[];
}

/** Junta as 5 leituras numa linha por projeto — a contagem é feita aqui, não no banco. */
export function montarProjetos(linhas: LinhasCruas): ProjetoDoEcossistema[] {
  const porProjeto = new Map<string, ProjetoDoEcossistema>();

  for (const p of linhas.projetos) {
    const slug = texto(p.slug);
    if (!slug) continue;
    porProjeto.set(slug, {
      slug,
      nome: texto(p.nome),
      ativo: typeof p.ativo === 'boolean' ? p.ativo : null,
      temChaveAtiva: false,
      colaboradores: 0,
      colaboradoresAtivos: 0,
      grupos: 0,
      enviados: 0,
      falhas: 0,
      ultimoEnvio: null,
    });
  }

  // Um projeto que aparece só no log ou no espelho também precisa ser visto: é
  // justamente o caso de cadastro faltando (chave sem projeto, envio órfão).
  const garantir = (slug: string | null): ProjetoDoEcossistema | null => {
    if (!slug) return null;
    const existente = porProjeto.get(slug);
    if (existente) return existente;
    const novo: ProjetoDoEcossistema = {
      slug, nome: null, ativo: null, temChaveAtiva: false,
      colaboradores: 0, colaboradoresAtivos: 0, grupos: 0, enviados: 0, falhas: 0, ultimoEnvio: null,
    };
    porProjeto.set(slug, novo);
    return novo;
  };

  for (const k of linhas.chaves) {
    const alvo = garantir(texto(k.project));
    if (alvo && k.active === true) alvo.temChaveAtiva = true;
  }

  for (const c of linhas.colaboradores) {
    const alvo = garantir(texto(c.project));
    if (!alvo) continue;
    alvo.colaboradores += 1;
    if (c.active === true) alvo.colaboradoresAtivos += 1;
  }

  for (const g of linhas.grupos) {
    const alvo = garantir(texto(g.project));
    if (alvo) alvo.grupos += 1;
  }

  for (const e of linhas.envios) {
    const alvo = garantir(texto(e.project));
    if (!alvo) continue;
    const status = texto(e.status);
    if (status === 'failed' || status === 'error') alvo.falhas += 1;
    else alvo.enviados += 1;
    const criado = texto(e.created_at);
    if (criado && (alvo.ultimoEnvio === null || criado > alvo.ultimoEnvio)) alvo.ultimoEnvio = criado;
  }

  return [...porProjeto.values()].sort((a, b) => (a.nome ?? a.slug).localeCompare(b.nome ?? b.slug, 'pt-BR'));
}

export function mapEnvios(linhas: Record<string, unknown>[]): EnvioDoEcossistema[] {
  return linhas.flatMap((r) => {
    const id = texto(r.id);
    if (!id) return [];
    return [{
      id,
      request_id: texto(r.request_id),
      project: texto(r.project),
      audience: texto(r.audience),
      channel: texto(r.channel),
      status: texto(r.status),
      error_code: texto(r.error_code),
      instance_id: texto(r.instance_id),
      created_at: texto(r.created_at),
      completed_at: texto(r.completed_at),
    }];
  });
}

export function mapColaboradores(linhas: Record<string, unknown>[]): ColaboradorEspelhado[] {
  return linhas.flatMap((r) => {
    const id = texto(r.id);
    if (!id) return [];
    return [{
      id,
      project: texto(r.project),
      full_name: texto(r.full_name),
      email: texto(r.email),
      telefone_mascarado: mascararTelefone(r.phone_e164),
      active: typeof r.active === 'boolean' ? r.active : null,
      updated_at: texto(r.updated_at),
    }];
  });
}

export function mapGrupos(linhas: Record<string, unknown>[]): GrupoEspelhado[] {
  return linhas.flatMap((r) => {
    const id = texto(r.id);
    if (!id) return [];
    return [{
      id,
      project: texto(r.project),
      group_key: texto(r.group_key),
      display_name: texto(r.display_name),
      active: typeof r.active === 'boolean' ? r.active : null,
      instance_id: texto(r.instance_id),
    }];
  });
}

export function mapRotas(linhas: Record<string, unknown>[]): RotaDeCanal[] {
  return linhas.flatMap((r) => {
    const id = texto(r.id);
    const project = texto(r.project);
    const instance = texto(r.instance_id);
    const audience = r.audience === 'group' ? 'group' : r.audience === 'collaborator' ? 'collaborator' : null;
    if (!id || !project || !instance || !audience) return [];
    return [{
      id,
      project,
      audience,
      instance_id: instance,
      enabled: r.enabled !== false,
      updated_at: texto(r.updated_at),
    }];
  });
}

export function mapInstancias(linhas: Record<string, unknown>[]): InstanciaDisponivel[] {
  return linhas.flatMap((r) => {
    const instance = texto(r.instance_id);
    if (!instance) return [];
    return [{
      instance_id: instance,
      name: texto(r.name),
      status: texto(r.status),
      padrao: r.is_default === true,
    }];
  });
}

export interface ResumoDoEcossistema {
  projetos: number;
  projetosAtivos: number;
  /** Projeto ativo sem chave: o sistema não consegue pedir envio nenhum. */
  ativosSemChave: number;
  colaboradores: number;
  grupos: number;
  falhas: number;
}

export function resumirEcossistema(projetos: ProjetoDoEcossistema[]): ResumoDoEcossistema {
  const ativos = projetos.filter((p) => p.ativo === true);
  return {
    projetos: projetos.length,
    projetosAtivos: ativos.length,
    ativosSemChave: ativos.filter((p) => !p.temChaveAtiva).length,
    colaboradores: projetos.reduce((s, p) => s + p.colaboradores, 0),
    grupos: projetos.reduce((s, p) => s + p.grupos, 0),
    falhas: projetos.reduce((s, p) => s + p.falhas, 0),
  };
}

export function useEcossistemaIntegracoes(habilitado: boolean) {
  const consulta = useQuery({
    queryKey: CHAVE_ECOSSISTEMA,
    queryFn: async () => {
      const [projetos, chaves, colaboradores, grupos, envios, rotas, instancias] = await Promise.all([
        bancoDoEcossistema.from('external_projects').select('slug, nome, ativo'),
        // Sem `api_key_hash`: a tela diz que a chave existe, nunca o material dela.
        bancoDoEcossistema.from('external_project_keys').select('project, active, note, updated_at'),
        bancoDoEcossistema.from('external_collaborators').select('id, project, full_name, email, phone_e164, active, updated_at').order('updated_at', { ascending: false }).limit(200),
        bancoDoEcossistema.from('external_groups').select('id, project, group_key, display_name, active, instance_id').limit(200),
        bancoDoEcossistema.from('external_message_log').select('id, request_id, project, audience, channel, status, error_code, instance_id, created_at, completed_at').order('created_at', { ascending: false }).limit(100),
        bancoDoEcossistema.from('external_channel_routing').select('id, project, audience, instance_id, enabled, updated_at').order('project', { ascending: true }),
        // Instâncias para escolher na rota: mesma audiência da aba (a policy de
        // `whatsapp_connections` também exige `is_admin_or_supervisor`).
        bancoDoEcossistema.from('whatsapp_connections').select('instance_id, name, status, is_default').order('is_default', { ascending: false }),
      ]);

      const primeiroErro = [projetos, chaves, colaboradores, grupos, envios, rotas, instancias].find((r) => r.error)?.error;
      if (primeiroErro) throw primeiroErro;

      const cruas: LinhasCruas = {
        projetos: (projetos.data ?? []) as Record<string, unknown>[],
        chaves: (chaves.data ?? []) as Record<string, unknown>[],
        colaboradores: (colaboradores.data ?? []) as Record<string, unknown>[],
        grupos: (grupos.data ?? []) as Record<string, unknown>[],
        envios: (envios.data ?? []) as Record<string, unknown>[],
      };

      return {
        projetos: montarProjetos(cruas),
        envios: mapEnvios(cruas.envios),
        colaboradores: mapColaboradores(cruas.colaboradores),
        grupos: mapGrupos(cruas.grupos),
        rotas: mapRotas((rotas.data ?? []) as Record<string, unknown>[]),
        instancias: mapInstancias((instancias.data ?? []) as Record<string, unknown>[]),
      };
    },
    enabled: habilitado,
    staleTime: 60_000,
  });

  const recarregar = useCallback(async () => {
    if (!habilitado) return;
    await consulta.refetch();
  }, [consulta, habilitado]);

  const [salvando, setSalvando] = useState(false);
  const [erroDaRota, setErroDaRota] = useState<string | null>(null);

  /**
   * Grava a rota do par projeto/audiência. A chave única `(project, audience)` manda: a
   * mesma dupla nunca gera duas rotas — a segunda gravação atualiza a primeira.
   */
  const salvarRota = useCallback(async (rota: { project: string; audience: 'collaborator' | 'group'; instance_id: string; enabled: boolean }) => {
    if (salvando) return false;
    setSalvando(true);
    setErroDaRota(null);
    try {
      const { error } = await bancoDoEcossistema
        .from('external_channel_routing')
        .upsert({ ...rota, updated_at: new Date().toISOString() }, { onConflict: 'project,audience' });
      if (error) {
        setErroDaRota(mensagemDaEscrita(error));
        return false;
      }
      await consulta.refetch();
      return true;
    } finally {
      setSalvando(false);
    }
  }, [consulta, salvando]);

  const removerRota = useCallback(async (id: string) => {
    if (salvando) return false;
    setSalvando(true);
    setErroDaRota(null);
    try {
      const { error } = await bancoDoEcossistema.from('external_channel_routing').delete().eq('id', id);
      if (error) {
        setErroDaRota(mensagemDaEscrita(error));
        return false;
      }
      await consulta.refetch();
      return true;
    } finally {
      setSalvando(false);
    }
  }, [consulta, salvando]);

  const dados = consulta.data;

  return {
    projetos: dados?.projetos ?? [],
    envios: dados?.envios ?? [],
    colaboradores: dados?.colaboradores ?? [],
    grupos: dados?.grupos ?? [],
    rotas: dados?.rotas ?? [],
    instancias: dados?.instancias ?? [],
    resumo: resumirEcossistema(dados?.projetos ?? []),
    carregando: consulta.isLoading,
    erro: consulta.error ? mensagemDeErro(consulta.error) : null,
    salvando,
    erroDaRota,
    salvarRota,
    removerRota,
    recarregar,
  };
}
