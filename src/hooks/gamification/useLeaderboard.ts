import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { log } from '@/lib/logger';
import { uniqueRealtimeTopic } from '@/lib/realtimeTopic';
import { useAgentPresenceMap } from '@/hooks/crm/useAgentPresence';
import { useTeamProfiles } from '@/hooks/crm/useTeamProfiles';

export interface LeaderboardAgent {
  id: string;
  profile_id: string;
  name: string;
  avatar?: string;
  xp: number;
  level: number;
  streak: number;
  messagesHandled: number;
  conversationsResolved: number;
  // null = o agente nao tem amostra no periodo (nenhuma 1a resposta medida / nenhuma
  // avaliacao CSAT). Nao confundir com 0: quem consome mostra "—" e deixa o agente
  // FORA das medias da equipe (nao puxa o numero da equipe para baixo).
  avgResponseTime: number | null;
  satisfaction: number | null;
  rank: number;
  previousRank: number;
  achievements: string[];
  achievementsCount: number;
  isOnline: boolean;
}

/** Shape devolvido pela RPC dashboard_leaderboard (issue #777) -- XP/resolvidas/
 * mensagens/tempo de resposta/satisfacao ja calculados por periodo no servidor. */
interface LeaderboardRpcRow {
  profile_id: string;
  name: string;
  avatar: string | null;
  is_online: boolean | null;
  level: number;
  streak: number;
  achievements_count: number;
  xp: number;
  conversations_resolved: number;
  messages_handled: number;
  avg_response_time: number;
  satisfaction: number;
  rank: number;
}

/**
 * Teto da leitura do ranking. Os KPIs do topo da aba Equipe sao calculados sobre
 * TODA a equipe, entao p_limit=10 (que so servia para a tabela) deixava os totais
 * parciais e escondia os demais agentes. A RPC nao pagina (devolve um unico json
 * ordenado), portanto pedimos um teto alto de uma vez; se o retorno encostar no
 * teto, registramos aviso de que a leitura foi truncada (o servidor precisaria
 * expor o total da equipe -- pedido registrado ao worker sql).
 */
export const TEAM_FETCH_LIMIT = 500;

/** Agentes exibidos na TABELA de ranking; os KPIs usam a lista completa. */
export const RANKING_TABLE_LIMIT = 10;

export function useLeaderboard() {
  const [timeRange, setTimeRange] = useState<'today' | 'week' | 'month'>('week');
  const [agents, setAgents] = useState<LeaderboardAgent[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  // Mensagem da ultima leitura que falhou (null = leitura atual bem-sucedida). Sem este
  // sinal, quem consome nao distingue "a leitura falhou" de "o ranking esta vazio" -- o
  // catch antigo so registrava no log e a tela mostrava o vazio nos dois casos.
  const [error, setError] = useState<string | null>(null);
  // Geração da requisição: só a requisição ATUAL escreve no estado. A resposta de um
  // período que já não é o atual (chegou depois da nova) é descartada, em vez de
  // voltar com a tela para o recorte anterior.
  const requisicaoRef = useRef(0);
  // Snapshot do rank da ULTIMA leitura bem-sucedida, por profile_id. previousRank
  // vem daqui (nao do rank recem-calculado) -- sem isso, previousRank = rank sempre
  // e a seta de subiu/caiu e a celebracao de 1o lugar nunca disparam (bug confirmado
  // em useLeaderboard.ts). Agente sem leitura anterior (1a carga ou recem-entrou no
  // ranking) cai no fallback row.rank, sem variacao ficticia.
  // A memoria do rank e POR PERIODO: a RPC `dashboard_leaderboard` recalcula o rank dentro
  // do recorte (hoje/semana/mes), entao comparar a posicao do mes com a de hoje inventava
  // variacao. DASH-059: chave = periodo.
  const previousRanksRef = useRef<Record<string, Record<string, number>>>({});

  // Antes, fetchLeaderboard tinha deps [] e sempre buscava agent_stats (contadores
  // all-time) -- o useEffect refazia a chamada ao trocar timeRange, mas a query
  // nunca usava o periodo, entao o seletor hoje/semana/mes era decorativo (#777).
  // Agora o periodo entra como parametro e vai direto pra RPC no servidor.
  const fetchLeaderboard = useCallback(async (period: 'today' | 'week' | 'month') => {
    const requisicao = requisicaoRef.current + 1;
    requisicaoRef.current = requisicao;
    try {
      const { data, error } = await supabase.rpc('dashboard_leaderboard', {
        p_period: period,
        p_limit: TEAM_FETCH_LIMIT,
      });

      // Resposta superada pelo período novo: descarta sem tocar no estado.
      if (requisicao !== requisicaoRef.current) return;
      if (error) throw error;
      // A leitura ATUAL deu certo: some com o erro da anterior (o descarte por geração
      // acima já saiu antes, então uma resposta obsoleta nunca limpa o erro da atual).
      setError(null);
      const rows = (data || []) as unknown as LeaderboardRpcRow[];
      if (rows.length === 0) { setAgents([]); return; }
      // Encostou no teto: a equipe pode ser maior que o retorno. Sem um total vindo
      // do servidor nao da para afirmar que estes sao todos, entao fica o aviso.
      if (rows.length >= TEAM_FETCH_LIMIT) {
        log.warn(`Ranking da equipe truncado em ${TEAM_FETCH_LIMIT} agentes; total real desconhecido.`);
      }

      const profileIds = rows.map(r => r.profile_id);
      const { data: achievements } = await supabase
        .from('agent_achievements')
        .select('profile_id, achievement_type')
        .in('profile_id', profileIds)
        .order('earned_at', { ascending: false });

      // Continua superada depois da segunda leitura? Descarta também.
      if (requisicao !== requisicaoRef.current) return;

      const achievementsByProfile: Record<string, string[]> = {};
      achievements?.forEach(a => {
        if (!achievementsByProfile[a.profile_id]) achievementsByProfile[a.profile_id] = [];
        if (!achievementsByProfile[a.profile_id].includes(a.achievement_type))
          achievementsByProfile[a.profile_id].push(a.achievement_type);
      });

      const previousRanks = previousRanksRef.current[period] ?? {};
      setAgents(rows.map(row => ({
        id: row.profile_id, profile_id: row.profile_id,
        name: row.name || 'Agente', avatar: row.avatar || undefined,
        xp: row.xp, level: row.level, streak: row.streak,
        messagesHandled: row.messages_handled,
        conversationsResolved: row.conversations_resolved,
        // A RPC devolve 0 quando NAO ha amostra no periodo (nao distingue de um 0
        // real); 0 vira null para a tela mostrar "—" e deixar o agente fora das medias.
        avgResponseTime: row.avg_response_time > 0 ? row.avg_response_time : null,
        satisfaction: row.satisfaction > 0 ? row.satisfaction : null,
        rank: row.rank, previousRank: previousRanks[row.profile_id] ?? row.rank,
        achievements: (achievementsByProfile[row.profile_id] || []).slice(0, 5),
        achievementsCount: row.achievements_count,
        // DASH-060: `is_online` da RPC é `p.is_active` (conta ativa), não presença.
        // A presença real é derivada abaixo, fora do fetch, a partir de agent_presence.
        isOnline: false,
      })));
      // Snapshot pra PROXIMA leitura comparar contra este rank (nao contra ele mesmo).
      previousRanksRef.current[period] = Object.fromEntries(rows.map(row => [row.profile_id, row.rank]));
    } catch (error) {
      log.error('Error fetching leaderboard:', error);
      // Só a leitura ATUAL publica o erro: uma resposta antiga que falhou depois da troca
      // de período não pode marcar erro na tela que já mostra o recorte novo.
      if (requisicao === requisicaoRef.current) {
        setError(error instanceof Error ? error.message : 'Falha ao ler o ranking');
      }
    } finally {
      // Só a requisição atual encerra o carregamento; a obsoleta não mexe na tela.
      if (requisicao === requisicaoRef.current) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetchLeaderboard so seta estado apos o await da RPC; a chamada aqui e sincrona (so dispara a query).
    fetchLeaderboard(timeRange);
    const channel = supabase
      .channel(uniqueRealtimeTopic('leaderboard-updates'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'agent_stats' }, () => {
        log.debug('Agent stats updated, refreshing leaderboard...');
        fetchLeaderboard(timeRange);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [timeRange, fetchLeaderboard]);

  const handleRefresh = useCallback(() => {
    setIsRefreshing(true);
    fetchLeaderboard(timeRange);
  }, [fetchLeaderboard, timeRange]);

  // DASH-060: presença real (agent_presence, por auth user id) cruzada com profile_id via
  // get_team_profiles. Fica fora de fetchLeaderboard/useEffect para a mudança de presença
  // não refazer a RPC nem reassinar o canal. Sem mapeamento ou sem presença = offline
  // (falha segura: nunca "online" falso); 'away' não conta como online, igual aos KPIs.
  const presence = useAgentPresenceMap();
  const { data: teamProfiles } = useTeamProfiles();
  const userIdByProfile = useMemo(
    () => new Map((teamProfiles ?? []).map(p => [p.id, p.user_id] as const)),
    [teamProfiles],
  );
  const agentsComPresenca = useMemo(
    () => agents.map(a => {
      const userId = userIdByProfile.get(a.profile_id);
      return { ...a, isOnline: userId ? presence[userId] === 'online' : false };
    }),
    [agents, userIdByProfile, presence],
  );

  return { agents: agentsComPresenca, isLoading, isRefreshing, error, timeRange, setTimeRange, handleRefresh };
}
