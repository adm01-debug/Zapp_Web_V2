import { supabase } from '@/integrations/supabase/client';
import { withoutTestFixtureConnections } from '@/lib/whatsapp/sendConnection';
import { invalidateContactsAggregates } from '@/hooks/crm/contactsAggregates';
import { queryClient } from '@/lib/queryClient';
import { log } from '@/lib/logger';

/**
 * Criação do contato a partir do deep link de telefone (`?view=inbox&telefone=`).
 *
 * Sem isto o deep link só servia para quem já tinha conversado pelo WhatsApp: o
 * Zapp só ganha contato quando a pessoa escreve primeiro, então fornecedor novo
 * do Supply, cliente novo do Finance ou candidato novo do DP caíam em "cadastre
 * o contato" e o atendente abandonava o link.
 *
 * Três regras do repositório que esta criação respeita:
 * - E41: contato nunca nasce sem `whatsapp_connection_id`. Sem número de origem
 *   definido o servidor escolhe uma conexão qualquer na hora de enviar.
 * - P0-1: a conexão de teste do E2E não entra na escolha
 *   (`withoutTestFixtureConnections`).
 * - RLS de `contacts` (policy "Users can insert contacts"): o insert só passa se
 *   quem cria é admin/supervisor **ou** se `assigned_to` é o próprio perfil.
 *   Por isso o perfil é resolvido antes do insert, e não depois.
 */

export type ResultadoCriacaoContato =
  | { ok: true; contactId: string; criado: boolean }
  | { ok: false; motivo: 'sem_conexao' | 'sem_perfil' | 'na_lixeira' | 'erro' };

/** unique_violation: `contacts_phone_key` cobre `phone`. */
const TELEFONE_DUPLICADO = '23505';

/** Teto do nome vindo da URL — defensivo, não é limite do banco. */
const NOME_MAX = 120;

/** Nome do contato novo: o que a origem mandou, ou o próprio número. */
export function nomeDoContatoNovo(nome: string | null | undefined, chave: string): string {
  const limpo = (nome ?? '').trim();
  return limpo.length > 0 ? limpo.slice(0, NOME_MAX) : chave;
}

/** Conexão que vai no contato: a marcada como padrão vence a primeira conectada. */
async function conexaoParaOContato(): Promise<string | null> {
  const { data, error } = await supabase
    .from('whatsapp_connections')
    .select('id, name, instance_id, is_default')
    .eq('status', 'connected');
  if (error) {
    log.error('[deep-link-telefone] conexões não lidas', { error: error.message });
    return null;
  }
  const conectadas = withoutTestFixtureConnections(data);
  const escolhida = conectadas.find((c) => c.is_default === true) ?? conectadas[0];
  return escolhida?.id ?? null;
}

/** Perfil de quem clicou — exigido pela RLS de insert em `contacts`. */
async function perfilDeQuemClicou(): Promise<string | null> {
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth?.user?.id;
  if (!userId) return null;
  const { data, error } = await supabase
    .from('profiles')
    .select('id')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    log.error('[deep-link-telefone] perfil não lido', { error: error.message });
    return null;
  }
  return data?.id ?? null;
}

/**
 * Cria o contato da chave (`55` + DDD + número) e devolve o id para abrir a
 * conversa. `criado: false` quando a corrida com outra aba/sessão perdeu e o
 * contato já existia — inclusive o que a busca não devolve (contato legado de
 * LID), caso em que abrir o que já existe é o certo.
 */
export async function criarContatoDoDeepLink(
  chave: string,
  nome: string | null,
): Promise<ResultadoCriacaoContato> {
  const connectionId = await conexaoParaOContato();
  if (!connectionId) return { ok: false, motivo: 'sem_conexao' };

  const assignedTo = await perfilDeQuemClicou();
  if (!assignedTo) return { ok: false, motivo: 'sem_perfil' };

  const { data, error } = await supabase
    .from('contacts')
    .insert({
      name: nomeDoContatoNovo(nome, chave),
      phone: chave,
      whatsapp_connection_id: connectionId,
      assigned_to: assignedTo,
    })
    .select('id')
    .single();

  if (!error && data) {
    // O contato novo muda a contagem e o tipo default dos contadores de CRM.
    invalidateContactsAggregates(queryClient);
    return { ok: true, contactId: data.id, criado: true };
  }

  if (error?.code !== TELEFONE_DUPLICADO) {
    log.error('[deep-link-telefone] criação falhou', { chave, error: error?.message });
    return { ok: false, motivo: 'erro' };
  }

  const { data: existente, error: erroExistente } = await supabase
    .from('contacts')
    .select('id, deleted_at')
    .eq('phone', chave)
    .maybeSingle();
  if (erroExistente || !existente) {
    log.error('[deep-link-telefone] duplicado sem contato legível', {
      chave,
      error: erroExistente?.message,
    });
    return { ok: false, motivo: 'erro' };
  }
  // Restaurar da lixeira é decisão de quem apagou, não do link.
  if (existente.deleted_at !== null) return { ok: false, motivo: 'na_lixeira' };
  return { ok: true, contactId: existente.id, criado: false };
}
