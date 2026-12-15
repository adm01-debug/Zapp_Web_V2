import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { BASE36_MAIUSCULO, secureRandomChars } from '@/lib/secureRandom';
import { log } from '@/lib/logger';

// L-39 — codigos de backup do 2FA.
//
// O componente `MFABackupCodes` gerava os codigos no navegador e nada mais
// acontecia com eles: sem persistencia nao havia como entrar na conta quando o
// celular se perdia. Aqui os codigos passam a ser gerados AQUI (o PRNG
// criptografico do navegador, que e o unico lugar em que eles existem em claro),
// enviados para `mfa_gerar_codigos_backup` (que grava so o bcrypt) e devolvidos
// a tela uma unica vez. A validacao no login usa `mfa_consumir_codigo_backup`.
//
// O formato `XXXX-XXXX` (duas partes base36 maiusculo) e o mesmo de sempre: e o
// que o usuario ja conhece e o que a RPC aceita (>= 8 caracteres).

export const QUANTIDADE_CODIGOS_BACKUP = 10;

export function gerarCodigosNoNavegador(count: number = QUANTIDADE_CODIGOS_BACKUP): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const part1 = secureRandomChars(4, BASE36_MAIUSCULO);
    const part2 = secureRandomChars(4, BASE36_MAIUSCULO);
    codes.push(`${part1}-${part2}`);
  }
  return codes;
}

// Codigo errado nao e erro tecnico: e uma recusa de negocio. A mensagem separa
// isso de "nao consegui falar com o servidor", que o usuario resolve tentando
// de novo.
const MENSAGEM_RECUSA = 'Código de backup inválido ou já utilizado. Confira e tente outro.';
const MENSAGEM_FALHA = 'Não foi possível validar o código de backup agora. Tente novamente.';

export interface ResultadoCodigoBackup {
  ok: boolean;
  restantes: number;
}

export function useBackupCodes() {
  const [restantes, setRestantes] = useState<number | null>(null);
  const [gerando, setGerando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const atualizarSaldo = useCallback(async () => {
    const { data, error } = await supabase.rpc('mfa_backup_restantes');
    if (error) {
      setRestantes(null);
      return null;
    }
    setRestantes(typeof data === 'number' ? data : null);
    return typeof data === 'number' ? data : null;
  }, []);

  const gerar = useCallback(async (): Promise<string[] | null> => {
    setGerando(true);
    setErro(null);
    try {
      const codigos = gerarCodigosNoNavegador();
      const { data, error } = await supabase.rpc('mfa_gerar_codigos_backup', { p_codigos: codigos });
      if (error) throw error;
      const linha = Array.isArray(data) ? data[0] : data;
      if (linha && typeof linha.restantes === 'number') setRestantes(linha.restantes);
      return codigos;
    } catch (err) {
      log.error('Falha ao gerar codigos de backup:', err);
      setErro('Não foi possível gerar os códigos de backup agora. Tente novamente.');
      return null;
    } finally {
      setGerando(false);
    }
  }, []);

  return { restantes, gerando, erro, gerar, atualizarSaldo };
}

/**
 * Valida um codigo de backup e, quando aceito, queima o codigo no servidor.
 * Devolve `{ ok, restantes }`; falha de rede vira excecao com mensagem pt-BR.
 */
export async function consumirCodigoBackup(codigo: string): Promise<ResultadoCodigoBackup> {
  const { data, error } = await supabase.rpc('mfa_consumir_codigo_backup', { p_codigo: codigo });
  if (error) {
    log.error('Falha ao consumir codigo de backup:', error);
    throw new Error(MENSAGEM_FALHA);
  }
  const linha = Array.isArray(data) ? data[0] : data;
  return {
    ok: Boolean(linha?.ok),
    restantes: typeof linha?.restantes === 'number' ? linha.restantes : 0,
  };
}

export function mensagemCodigoBackup(ok: boolean): string {
  return ok ? 'Código aceito.' : MENSAGEM_RECUSA;
}

export { MENSAGEM_RECUSA, MENSAGEM_FALHA };

/**
 * Saldo de codigos de backup para exibir na tela de seguranca. Nao dispara em
 * quem nao tem 2FA configurado (`ativo = false`): sem fator verificado a RPC
 * devolveria 0 e a tela diria "nenhum codigo" para quem nunca chegou lá.
 */
export function useSaldoCodigosBackup(ativo: boolean) {
  const [saldo, setSaldo] = useState<number | null>(null);

  useEffect(() => {
    // Sem 2FA ativo nao ha codigos a consultar: a guarda fica no efeito (e nao
    // um setState sincrono) para nao disparar render em cascata.
    if (!ativo) return;
    let vivo = true;
    void supabase.rpc('mfa_backup_restantes').then(({ data, error }) => {
      if (!vivo) return;
      if (error) {
        setSaldo(null);
        return;
      }
      setSaldo(typeof data === 'number' ? data : null);
    });
    return () => {
      vivo = false;
    };
  }, [ativo]);

  return ativo ? saldo : null;
}
