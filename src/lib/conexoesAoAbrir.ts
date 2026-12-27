import { supabase } from '@/integrations/supabase/client';
import { criarLeituraConjunta } from '@/lib/leituraConjunta';

interface Conexao {
  id: string;
  name: string | null;
  instance_id: string;
  phone_number: string | null;
  status: string;
  is_default: boolean | null;
}

const { parte } = criarLeituraConjunta<Conexao[]>('conexoes-ao-abrir', () => supabase
  .from('whatsapp_connections')
  .select('id, name, instance_id, phone_number, status, is_default')
  .or('is_default.eq.true,status.eq.disconnected'), true);

/**
 * Conexão padrão (canais de ligação) e conexões caídas (faixa de aviso) num pedido só ao abrir
 * o app. `null` = quem pediu lê sozinho; mudança avisada pelo tempo real não passa por aqui.
 */
export async function conexoesAoAbrir(filtro: (conexao: Conexao) => boolean): Promise<Conexao[] | null> {
  const lida = await parte('todas', ['whatsapp_connections'], ['conexoes-ao-abrir', 'parte'], (lista) => lista.filter(filtro));
  return lida ? lida.valor : null;
}
