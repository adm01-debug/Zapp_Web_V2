import { QueryClient, QueryClientContext, useQuery } from '@tanstack/react-query';
import { useContext } from 'react';
import { supabase } from '@/integrations/supabase/client';

/**
 * Atributos de CRM/compra do contato, lidos da RPC `talkx_contact_attributes_batch`.
 *
 * A projeção `public.talkx_contact_attributes` tem 4.462 contatos, é alimentada pela
 * edge `crm-integration` (via `talkx_apply_contact_attributes_batch`) e NENHUMA tela
 * lia: empresa, cidade/UF, vendedor, estágio de relacionamento, score, sentimento do
 * CRM, origem do lead, última compra, nº de pedidos, total gasto, ticket médio e RFM
 * só existiam no banco.
 *
 * A RPC é STABLE, roda como o próprio usuário (não é SECURITY DEFINER) e já filtra
 * por `is_admin_or_supervisor(auth.uid()) OR is_contact_visible_to_user(...)` — quem
 * não pode ver o contato recebe zero linhas, não erro. Por isso "sem atributos" e
 * "sem permissão" caem no mesmo estado vazio, e a tela diz isso sem inventar número.
 */

/** Assinatura dinâmica: a RPC não está em `types.ts` (gerado), igual a `admin_list_cron_jobs`. */
type RpcDinamica = (
  fn: string,
  args: Record<string, unknown>,
) => Promise<{ data: unknown; error: Error | null }>;

export interface ContactCrmAttributes {
  contactId: string;
  company: string | null;
  city: string | null;
  state: string | null;
  sellerName: string | null;
  relationshipStage: string | null;
  relationshipScore: number | null;
  crmSentiment: string | null;
  leadSource: string | null;
  lastPurchaseAt: string | null;
  ordersCount: number;
  totalSpent: number;
  avgTicket: number | null;
  rfmSegment: string | null;
  rfmRecencyDays: number | null;
  rfmFrequency: number | null;
  rfmMonetary: number | null;
  updatedAt: string | null;
}

function texto(bruto: unknown): string | null {
  return typeof bruto === 'string' && bruto.trim() !== '' ? bruto : null;
}

function inteiro(bruto: unknown): number {
  const n = typeof bruto === 'string' ? Number(bruto) : bruto;
  return typeof n === 'number' && Number.isFinite(n) ? Math.trunc(n) : 0;
}

/** Valor ausente continua ausente: `null`, nunca 0 (que leria como "gastou zero"). */
function numeroOuNulo(bruto: unknown): number | null {
  const n = typeof bruto === 'string' ? Number(bruto) : bruto;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

/** Leitura defensiva: coluna que faltar não derruba a ficha do contato. */
export function mapContactCrmAttributes(bruto: unknown): ContactCrmAttributes | null {
  if (bruto === null || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const linha = bruto as Record<string, unknown>;
  const id = texto(linha.contact_id);
  if (id === null) return null;

  return {
    contactId: id,
    company: texto(linha.company),
    city: texto(linha.city),
    state: texto(linha.state),
    sellerName: texto(linha.seller_name),
    relationshipStage: texto(linha.relationship_stage),
    relationshipScore: numeroOuNulo(linha.relationship_score),
    crmSentiment: texto(linha.crm_sentiment),
    leadSource: texto(linha.lead_source),
    lastPurchaseAt: texto(linha.last_purchase_at),
    ordersCount: inteiro(linha.orders_count),
    totalSpent: numeroOuNulo(linha.total_spent) ?? 0,
    avgTicket: numeroOuNulo(linha.avg_ticket),
    rfmSegment: texto(linha.rfm_segment),
    rfmRecencyDays: numeroOuNulo(linha.rfm_recency_days),
    rfmFrequency: numeroOuNulo(linha.rfm_frequency),
    rfmMonetary: numeroOuNulo(linha.rfm_monetary),
    updatedAt: texto(linha.updated_at),
  };
}

/** `true` quando a projeção existe mas não tem nada de útil para mostrar. */
export function semConteudo(dados: ContactCrmAttributes | null): boolean {
  if (dados === null) return true;
  return (
    dados.company === null &&
    dados.city === null &&
    dados.sellerName === null &&
    dados.relationshipStage === null &&
    dados.relationshipScore === null &&
    dados.crmSentiment === null &&
    dados.leadSource === null &&
    dados.lastPurchaseAt === null &&
    dados.ordersCount === 0 &&
    dados.totalSpent === 0 &&
    dados.rfmSegment === null
  );
}

/**
 * Busca os atributos de um contato. Exportada porque algumas telas precisam dos
 * atributos fora do react-query (arvore sem QueryClient) e nao podem pagar o
 * erro "No QueryClient set" que `useQuery` lanca nesse caso.
 */
export async function buscarAtributosCrm(
  contactId: string,
): Promise<ContactCrmAttributes | null> {
  const { data, error } = await (supabase.rpc as unknown as RpcDinamica)(
    'talkx_contact_attributes_batch',
    { p_contact_ids: [contactId] },
  );
  if (error) throw error;
  const linhas = Array.isArray(data) ? data : [];
  // A RPC devolve 0 linhas quando o contato não tem projeção OU quando a RLS
  // esconde o contato: nos dois casos a tela mostra vazio, nunca zeros.
  return linhas.length === 0 ? null : mapContactCrmAttributes(linhas[0]);
}

/**
 * Cliente de reserva para as árvores SEM `QueryClientProvider` (preview e testes):
 * o painel do copiloto é montado nelas, e `useQuery` lança "No QueryClient set"
 * mesmo com `enabled: false`. Passar um cliente explícito (2º argumento de
 * `useQuery`, suportado no react-query 5) deixa o hook ser chamado SEMPRE — sem a
 * chamada condicional que quebrava `react-hooks/rules-of-hooks` — e, sem provider,
 * a consulta fica desabilitada: nenhuma rede, nenhum dado, o mesmo estado vazio de
 * antes. Criado sob demanda para não custar nada em quem tem provider.
 */
let clienteDeReserva: QueryClient | undefined;
function reserva(): QueryClient {
  clienteDeReserva ??= new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return clienteDeReserva;
}

export function useContactCrmAttributes(contactId: string | null | undefined) {
  const clienteDoProvider = useContext(QueryClientContext);
  const temProvider = clienteDoProvider !== undefined;
  return useQuery(
    {
      queryKey: ['contact-crm-attributes', contactId],
      enabled: temProvider && typeof contactId === 'string' && contactId !== '',
      staleTime: 60_000,
      queryFn: async (): Promise<ContactCrmAttributes | null> => {
        if (typeof contactId !== 'string' || contactId === '') return null;
        return buscarAtributosCrm(contactId);
      },
    },
    temProvider ? clienteDoProvider : reserva(),
  );
}
