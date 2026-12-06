import { useCallback, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/auth/useAuth';
import { EVALUATED_FEATURE_FLAGS_QUERY_KEY, FEATURE_FLAGS_QUERY_KEY } from '@/hooks/system/useFeatureFlag';
import { describeAccessError, isAccessDeniedError } from '@/lib/rlsError';
import { logAudit } from '@/lib/audit';

/**
 * IA-009 — chaves de desligamento da IA lidas pelo SERVIDOR
 * (`supabase/functions/_shared/ai-feature-flags.ts`), sem cache: o que se grava
 * aqui vale na próxima requisição de IA, sem deploy.
 *
 * Semântica (a mesma do servidor — não inventar outra):
 * - `ai.capability.*` e `ai.provider.*`: só `enabled = false` desliga. A tela mostra
 *   APENAS as linhas que existem: a ausência de `ai.capability.chatbot_l1` vale
 *   DESLIGADO no servidor (`readChatbotL1Flag`), então criar essa linha daqui
 *   colocaria o robô no ar por engano.
 * - `ai.bot.<connectionId>`: pausa de UMA conexão; linha ausente = não pausada
 *   (`isAiBotPaused`). Pausar cria a linha com `enabled = false` (upsert).
 */
export const PREFIXO_CAPACIDADE = 'ai.capability.';
export const PREFIXO_PROVEDOR = 'ai.provider.';
export const PREFIXO_BOT = 'ai.bot.';

export interface ChaveIa {
  key: string;
  enabled: boolean;
  description: string | null;
  updated_at: string | null;
  updated_by: string | null;
}

export interface ConexaoBot {
  id: string;
  name: string;
  key: string;
  /** `false` só com pausa explícita (`enabled = false`). */
  ativo: boolean;
  chave: ChaveIa | null;
}

export const CHAVE_KILL_SWITCH_IA = ['admin-ai-kill-switch'] as const;

function mensagemDeErro(error: unknown): string {
  if (isAccessDeniedError(error)) return describeAccessError(error);
  return 'Não foi possível carregar as chaves de IA. Tente novamente.';
}

/** Mesma normalização de `aiBotFlagKey` no servidor (minúsculas). */
export function chaveDoBot(connectionId: string): string {
  return `${PREFIXO_BOT}${connectionId.trim().toLowerCase()}`;
}

export function useAiKillSwitch() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [alterando, setAlterando] = useState<string | null>(null);
  // Trava de reentrada: dois cliques não podem disparar duas gravações.
  const emAndamento = useRef(false);

  const { data, error, isLoading, refetch } = useQuery({
    queryKey: CHAVE_KILL_SWITCH_IA,
    queryFn: async () => {
      const [flags, conexoes] = await Promise.all([
        supabase
          .from('feature_flags')
          .select('key, enabled, description, updated_at, updated_by')
          .like('key', 'ai.%')
          .order('key'),
        supabase.from('whatsapp_connections').select('id, name').order('name'),
      ]);
      if (flags.error) throw flags.error;
      if (conexoes.error) throw conexoes.error;

      const linhas = (flags.data ?? []) as ChaveIa[];
      const porChave = new Map(linhas.map((linha) => [linha.key, linha]));
      return {
        capacidades: linhas.filter((l) => l.key.startsWith(PREFIXO_CAPACIDADE)),
        provedores: linhas.filter((l) => l.key.startsWith(PREFIXO_PROVEDOR)),
        conexoes: (conexoes.data ?? []).map((c): ConexaoBot => {
          const key = chaveDoBot(c.id);
          const chave = porChave.get(key) ?? null;
          return { id: c.id, name: c.name, key, ativo: chave?.enabled !== false, chave };
        }),
      };
    },
    staleTime: 30_000,
  });

  const recarregar = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const alternar = useCallback(
    async (key: string, enabled: boolean) => {
      if (emAndamento.current) return false;
      emAndamento.current = true;
      setAlterando(key);

      // Upsert (não update().eq()): pausar uma conexão sem linha precisa CRIAR a
      // linha — um update atingiria 0 linhas sem erro. Só key/enabled/updated_by:
      // a descrição e o rollout semeados não são sobrescritos.
      const { error: erroGravacao } = await supabase
        .from('feature_flags')
        .upsert({ key, enabled, updated_by: user?.id ?? null }, { onConflict: 'key' });

      emAndamento.current = false;
      setAlterando(null);

      if (erroGravacao) {
        toast.error(isAccessDeniedError(erroGravacao)
          ? describeAccessError(erroGravacao)
          : 'Não foi possível gravar a chave. Nada foi alterado.');
        return false;
      }

      await logAudit({
        action: 'settings_changed',
        entityType: 'feature_flag',
        entityId: key,
        details: { key, enabled, origem: 'ia009_kill_switch' },
      });
      toast.success(enabled ? 'IA religada.' : 'IA desligada.');
      // A lista desta aba e os dois caches do `useFeatureFlag` (5 min) do resto da
      // tela: a tabela e a avaliação do banco (`evaluate_feature_flags`), senão a
      // chave recém-alternada só valeria no próximo ciclo.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: CHAVE_KILL_SWITCH_IA }),
        queryClient.invalidateQueries({ queryKey: FEATURE_FLAGS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: EVALUATED_FEATURE_FLAGS_QUERY_KEY }),
      ]);
      return true;
    },
    [queryClient, user?.id],
  );

  return {
    capacidades: data?.capacidades ?? [],
    provedores: data?.provedores ?? [],
    conexoes: data?.conexoes ?? [],
    carregando: isLoading,
    erro: error ? mensagemDeErro(error) : null,
    alterando,
    recarregar,
    alternar,
  };
}
