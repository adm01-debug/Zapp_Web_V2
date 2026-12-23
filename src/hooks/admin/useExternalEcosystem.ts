import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { describeAccessError } from '@/lib/rlsError';

/**
 * Ecossistema externo: os outros sistemas da casa (Promo Gifts, Supply, Champions, Singu…)
 * que mandam mensagem pelo Zapp usando uma chave de API própria.
 *
 * Cinco tabelas com `GRANT SELECT ... TO authenticated` e policy de admin/supervisor
 * (`external_projects`, `external_project_keys`, `external_collaborators`, `external_groups`,
 * `external_message_log`) e NENHUMA tela: medido em produção em 20/12/2026, 16 projetos
 * cadastrados, 7 com chave ativa, 19 colaboradores, 5 grupos e 15 envios registrados —
 * nada disso aparecia em lugar nenhum do sistema.
 *
 * O que decide negócio e só se vê cruzando as tabelas: projeto cadastrado e ativo **sem
 * chave ativa** não consegue mandar nada, e ninguém é avisado. Por isso a agregação é por
 * projeto, com a chave como coluna.
 *
 * Volume pequeno e teto explícito por tabela: a agregação é feita aqui, sem view nova —
 * nenhum DDL em produção para entregar a tela.
 *
 * `external_project_keys` guarda só `api_key_hash` e a policy dá apenas SELECT; esta tela
 * nunca lê nem mostra a chave em si, só se existe uma ativa.
 */

/** Teto de linhas por tabela. Volume real hoje é de dezenas; serve de freio, não de paginação. */
export const LIMITE_POR_TABELA = 500;
/** Quantas falhas recentes a tela lista. */
export const LIMITE_FALHAS = 20;

/** Um projeto externo com o resumo do que ele tem e do que já mandou. */
export interface ProjetoExterno {
  slug: string;
  nome: string;
  ativo: boolean;
  /** Existe chave de API ativa para o projeto? Sem ela o projeto não manda nada. */
  temChaveAtiva: boolean;
  colaboradoresAtivos: number;
  colaboradoresTotal: number;
  gruposAtivos: number;
  gruposTotal: number;
  enviosOk: number;
  enviosFalhos: number;
  /** ISO do envio mais recente, de qualquer status. */
  ultimoEnvioEm: string | null;
}

/** Um envio que falhou, com o bastante para procurar no sistema de origem. */
export interface FalhaDeEnvio {
  id: string;
  projeto: string;
  requestId: string;
  publico: string;
  canal: string;
  destino: string;
  motivo: string | null;
  criadoEm: string | null;
}

export interface EcossistemaExterno {
  projetos: ProjetoExterno[];
  falhasRecentes: FalhaDeEnvio[];
  /** Projetos ativos sem chave ativa — não conseguem mandar mensagem. */
  ativosSemChave: number;
}

/**
 * Nenhuma das cinco tabelas está em `types.ts` (o arquivo é gerado contra o banco e elas
 * nasceram depois). Mesmo recurso que `useCrmOutboxCadastroPendente` e
 * `useContactCrmAttributes` usam: tipo nomeado no lugar do gerado, só na borda.
 */
type LeitorDeTabela = (relacao: string) => {
  select: (colunas: string) => {
    limit: (n: number) => Promise<{ data: unknown; error: { message: string } | null }>;
    order: (
      coluna: string,
      opcoes: { ascending: boolean },
    ) => {
      limit: (n: number) => Promise<{ data: unknown; error: { message: string } | null }>;
    };
  };
};

function linhas(data: unknown): Record<string, unknown>[] {
  if (!Array.isArray(data)) return [];
  return data.filter((linha): linha is Record<string, unknown> =>
    typeof linha === 'object' && linha !== null,
  );
}

function texto(valor: unknown): string | null {
  return typeof valor === 'string' && valor.length > 0 ? valor : null;
}

function verdadeiro(valor: unknown): boolean {
  return valor === true;
}

/** Conta por projeto, separando o que está ativo. */
function contarPorProjeto(
  registros: Record<string, unknown>[],
): Map<string, { total: number; ativos: number }> {
  const contagem = new Map<string, { total: number; ativos: number }>();
  for (const registro of registros) {
    const projeto = texto(registro.project);
    if (!projeto) continue;
    const atual = contagem.get(projeto) ?? { total: 0, ativos: 0 };
    atual.total += 1;
    if (verdadeiro(registro.active)) atual.ativos += 1;
    contagem.set(projeto, atual);
  }
  return contagem;
}

/** Envios por projeto: quantos saíram, quantos falharam e quando foi o último. */
function contarEnvios(
  registros: Record<string, unknown>[],
): Map<string, { ok: number; falhos: number; ultimo: string | null }> {
  const contagem = new Map<string, { ok: number; falhos: number; ultimo: string | null }>();
  for (const registro of registros) {
    const projeto = texto(registro.project);
    if (!projeto) continue;
    const atual = contagem.get(projeto) ?? { ok: 0, falhos: 0, ultimo: null };
    // Qualquer status que não seja `sent` conta como falha: `failed`, mas também qualquer
    // estado novo que a edge passe a gravar. Preferimos superestimar o problema a escondê-lo.
    if (texto(registro.status) === 'sent') atual.ok += 1;
    else atual.falhos += 1;
    const criadoEm = texto(registro.created_at);
    if (criadoEm && (!atual.ultimo || criadoEm > atual.ultimo)) atual.ultimo = criadoEm;
    contagem.set(projeto, atual);
  }
  return contagem;
}

/** Junta as cinco leituras num resumo por projeto. Exportada para o teste. */
export function montarEcossistema(
  projetosCrus: unknown,
  chavesCruas: unknown,
  colaboradoresCrus: unknown,
  gruposCrus: unknown,
  logCru: unknown,
): EcossistemaExterno {
  const chavesAtivas = new Set(
    linhas(chavesCruas)
      .filter((chave) => verdadeiro(chave.active))
      .map((chave) => texto(chave.project))
      .filter((projeto): projeto is string => projeto !== null),
  );
  const colaboradores = contarPorProjeto(linhas(colaboradoresCrus));
  const grupos = contarPorProjeto(linhas(gruposCrus));
  const envios = contarEnvios(linhas(logCru));

  const projetos: ProjetoExterno[] = linhas(projetosCrus)
    .map((projeto) => {
      const slug = texto(projeto.slug);
      if (!slug) return null;
      const colab = colaboradores.get(slug) ?? { total: 0, ativos: 0 };
      const grupo = grupos.get(slug) ?? { total: 0, ativos: 0 };
      const envio = envios.get(slug) ?? { ok: 0, falhos: 0, ultimo: null };
      return {
        slug,
        nome: texto(projeto.nome) ?? slug,
        ativo: verdadeiro(projeto.ativo),
        temChaveAtiva: chavesAtivas.has(slug),
        colaboradoresAtivos: colab.ativos,
        colaboradoresTotal: colab.total,
        gruposAtivos: grupo.ativos,
        gruposTotal: grupo.total,
        enviosOk: envio.ok,
        enviosFalhos: envio.falhos,
        ultimoEnvioEm: envio.ultimo,
      } satisfies ProjetoExterno;
    })
    .filter((projeto): projeto is ProjetoExterno => projeto !== null);

  // Quem está ativo e sem chave primeiro: é a linha que precisa de ação.
  projetos.sort((a, b) => {
    const pesoA = a.ativo && !a.temChaveAtiva ? 0 : 1;
    const pesoB = b.ativo && !b.temChaveAtiva ? 0 : 1;
    if (pesoA !== pesoB) return pesoA - pesoB;
    return a.nome.localeCompare(b.nome, 'pt-BR');
  });

  const falhasRecentes: FalhaDeEnvio[] = linhas(logCru)
    .filter((registro) => texto(registro.status) !== 'sent')
    .map((registro) => ({
      id: texto(registro.id) ?? texto(registro.request_id) ?? '',
      projeto: texto(registro.project) ?? 'sem projeto',
      requestId: texto(registro.request_id) ?? 'sem id',
      publico: texto(registro.audience) ?? 'sem público',
      canal: texto(registro.channel) ?? 'sem canal',
      destino: texto(registro.recipient_ref) ?? 'sem destino',
      motivo: texto(registro.error_code),
      criadoEm: texto(registro.created_at),
    }))
    .sort((a, b) => (b.criadoEm ?? '').localeCompare(a.criadoEm ?? ''))
    .slice(0, LIMITE_FALHAS);

  return {
    projetos,
    falhasRecentes,
    ativosSemChave: projetos.filter((projeto) => projeto.ativo && !projeto.temChaveAtiva).length,
  };
}

async function fetchEcossistema(): Promise<EcossistemaExterno> {
  const ler = supabase.from.bind(supabase) as unknown as LeitorDeTabela;

  const [projetos, chaves, colaboradores, grupos, log] = await Promise.all([
    ler('external_projects').select('slug, nome, ativo').limit(LIMITE_POR_TABELA),
    ler('external_project_keys').select('project, active').limit(LIMITE_POR_TABELA),
    ler('external_collaborators').select('project, active').limit(LIMITE_POR_TABELA),
    ler('external_groups').select('project, active').limit(LIMITE_POR_TABELA),
    ler('external_message_log')
      .select('id, request_id, project, audience, channel, recipient_ref, status, error_code, created_at')
      .order('created_at', { ascending: false })
      .limit(LIMITE_POR_TABELA),
  ]);

  // Qualquer uma das cinco recusada derruba a tela inteira: um resumo com uma tabela
  // faltando mentiria (projeto apareceria "sem chave" só porque a leitura das chaves
  // foi recusada).
  const recusa = [projetos, chaves, colaboradores, grupos, log].find((r) => r.error !== null);
  if (recusa?.error) throw new Error(describeAccessError(recusa.error));

  return montarEcossistema(
    projetos.data,
    chaves.data,
    colaboradores.data,
    grupos.data,
    log.data,
  );
}

export function useExternalEcosystem() {
  const query = useQuery({
    queryKey: ['admin', 'external-ecosystem'],
    queryFn: fetchEcossistema,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  return {
    projetos: query.data?.projetos ?? [],
    falhasRecentes: query.data?.falhasRecentes ?? [],
    ativosSemChave: query.data?.ativosSemChave ?? 0,
    loading: query.isLoading,
    isError: query.isError,
    erro: query.error instanceof Error ? query.error.message : null,
    refetch: query.refetch,
    isRefetching: query.isRefetching,
  };
}
