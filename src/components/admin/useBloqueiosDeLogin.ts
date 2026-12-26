import { useCallback, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabaseHelpers';
import { describeAccessError, isAccessDeniedError } from '@/lib/rlsError';

/**
 * Tentativas de login e bloqueios — a aba "Acessos" do Admin.
 *
 * A tabela `public.login_attempts` (17 linhas no banco oficial em 06/12/2026) e a RPC
 * `public.admin_unlock_login(p_email)` existiam e NENHUMA tela as usava: um atendente travado
 * pelo contador de tentativas só saía do bloqueio por SQL. A RLS já permitia a leitura
 * ("Admins and supervisors can view login attempts"); a RPC exige admin (`admin_required`,
 * 42501) e, além de liberar o acesso, APAGA a linha de tentativas e grava `login_unlock` em
 * `audit_logs` com o e-mail mascarado.
 *
 * E030: a tabela deixou de ser legivel por supervisor. A leitura vai pela RPC
 * `admin_login_attempts` (e-mail mascarado, sem IP, cada consulta auditada) e o
 * desbloqueio continua em `admin_unlock_login`, que usa o MESMO e-mail mascarado.
 */
/**
 * Formatos devolvidos pelas RPCs da E030. O e-mail chega MASCARADO ("a***@dominio") e
 * o IP nao vem: tentativa de login ? dado de conta e a tela de supervisao nao precisa
 * do dispositivo de ninguem.
 */
export interface TentativaDeLogin {
  id: string;
  email_masked: string;
  attempt_count: number;
  last_attempt_at: string;
  locked_until: string | null;
}




/** Quantas linhas a aba lista — as mais recentes primeiro. */
export const LIMITE_TENTATIVAS = 50;

export const CHAVE_BLOQUEIOS_DE_LOGIN = ['admin-login-attempts'] as const;

/** `locked_until` no futuro = conta travada agora. */
export function estaBloqueado(tentativa: TentativaDeLogin, agora: Date = new Date()): boolean {
  if (!tentativa.locked_until) return false;
  const limite = new Date(tentativa.locked_until);
  return !Number.isNaN(limite.getTime()) && limite.getTime() > agora.getTime();
}

// Erro cru (nome de tabela, policy ou função) nunca vai para a tela: negação de acesso usa a
// mensagem fixa do helper, o resto vira texto genérico.
function mensagemDeErro(error: unknown): string {
  if (isAccessDeniedError(error)) return describeAccessError(error);
  return 'Não foi possível ler as tentativas de login. Tente novamente.';
}

export function useBloqueiosDeLogin() {
  const [desbloqueando, setDesbloqueando] = useState<string | null>(null);
  // Trava de reentrada: dois cliques no mesmo botão dispariam duas chamadas da RPC.
  const emAndamento = useRef(false);

  const { data, error, isLoading, refetch } = useQuery({
    queryKey: CHAVE_BLOQUEIOS_DE_LOGIN,
    queryFn: async (): Promise<TentativaDeLogin[]> => {
      const { data: linhas, error: erroConsulta } = await supabase.rpc('admin_login_attempts', {
        p_limit: LIMITE_TENTATIVAS,
        p_offset: 0,
      });
      if (erroConsulta) throw erroConsulta;
      return (linhas ?? []) as TentativaDeLogin[];
    },
    staleTime: 30_000,
  });

  const recarregar = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const desbloquear = useCallback(
    async (email: string) => {
      // O chamador entrega o e-mail MASCARADO que a RPC de leitura devolveu: e o
      // proprio banco que resolve o mascarado de volta para a chave real.
      if (emAndamento.current) return false;
      emAndamento.current = true;
      setDesbloqueando(email);

      const { error: erroRpc } = await supabase.rpc('admin_unlock_login', { p_email: email });

      emAndamento.current = false;
      setDesbloqueando(null);

      if (erroRpc) {
        toast.error(isAccessDeniedError(erroRpc) ? describeAccessError(erroRpc) : 'Não foi possível desbloquear este acesso.');
        return false;
      }

      toast.success(`Acesso de ${email} liberado.`);
      await refetch();
      return true;
    },
    [refetch],
  );

  // A tela so conhece o e-mail mascarado: e o que a RPC devolve e o que a
  // auditoria grava. O e-mail completo nunca chega ao navegador.
  return {
    tentativas: data ?? [],
    carregando: isLoading,
    erro: error ? mensagemDeErro(error) : null,
    desbloqueando,
    recarregar,
    desbloquear,
  };
}
