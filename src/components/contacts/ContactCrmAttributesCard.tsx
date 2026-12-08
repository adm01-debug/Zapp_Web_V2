/**
 * Bloco "CRM e compras" da aba Visão geral da ficha do contato.
 *
 * Mostra o que a projeção `talkx_contact_attributes` (4.462 contatos, alimentada pela
 * edge `crm-integration`) guardava sem nenhuma tela ler: empresa, cidade/UF, vendedor,
 * estágio de relacionamento, score, sentimento do CRM, origem do lead, última compra,
 * nº de pedidos, total gasto, ticket médio e segmento RFM.
 */
import { Building2, Calendar } from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Badge } from '@/components/ui/badge';
import {
  semConteudo,
  useContactCrmAttributes,
  type ContactCrmAttributes,
} from '@/hooks/crm/useContactCrmAttributes';

const dinheiro = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const inteiro = new Intl.NumberFormat('pt-BR');

function data(iso: string | null): string | null {
  if (iso === null) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : format(d, 'dd/MM/yyyy', { locale: ptBR });
}

function Linha({ rotulo, valor, testid }: { rotulo: string; valor: string; testid: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-2xs text-[hsl(var(--contacts-quiet))]">{rotulo}</dt>
      <dd
        className="min-w-0 truncate text-xs font-semibold text-[hsl(var(--contacts-ink))]"
        data-testid={testid}
      >
        {valor}
      </dd>
    </div>
  );
}

function Conteudo({ dados }: { dados: ContactCrmAttributes }) {
  const local = [dados.city, dados.state]
    .filter((parte): parte is string => parte !== null)
    .join(' / ');
  const ultimaCompra = data(dados.lastPurchaseAt);
  const temSelo =
    dados.relationshipStage !== null ||
    dados.relationshipScore !== null ||
    dados.crmSentiment !== null ||
    dados.rfmSegment !== null;

  return (
    <div
      className="rounded-lg border border-[hsl(var(--contacts-line))] bg-[hsl(var(--contacts-soft-line))] p-3"
      data-testid="contato-crm-dados"
    >
      <dl className="space-y-1.5">
        {dados.company !== null ? (
          <Linha rotulo="Empresa" valor={dados.company} testid="contato-crm-empresa" />
        ) : null}
        {local !== '' ? <Linha rotulo="Local" valor={local} testid="contato-crm-local" /> : null}
        {dados.sellerName !== null ? (
          <Linha rotulo="Vendedor" valor={dados.sellerName} testid="contato-crm-vendedor" />
        ) : null}
        {dados.leadSource !== null ? (
          <Linha rotulo="Origem" valor={dados.leadSource} testid="contato-crm-origem" />
        ) : null}
        <Linha rotulo="Pedidos" valor={inteiro.format(dados.ordersCount)} testid="contato-crm-pedidos" />
        <Linha rotulo="Total gasto" valor={dinheiro.format(dados.totalSpent)} testid="contato-crm-total" />
        <Linha
          rotulo="Ticket médio"
          valor={dados.avgTicket === null ? '—' : dinheiro.format(dados.avgTicket)}
          testid="contato-crm-ticket"
        />
        <Linha
          rotulo="Última compra"
          valor={ultimaCompra ?? 'sem compra registrada'}
          testid="contato-crm-ultima-compra"
        />
      </dl>

      {temSelo ? (
        <div className="mt-3 flex flex-wrap gap-1.5" data-testid="contato-crm-selos">
          {dados.relationshipStage !== null ? (
            <Badge variant="secondary" className="h-4 px-1.5 text-3xs">
              {dados.relationshipStage}
            </Badge>
          ) : null}
          {dados.relationshipScore !== null ? (
            <Badge variant="outline" className="h-4 px-1.5 text-3xs">
              score {inteiro.format(dados.relationshipScore)}
            </Badge>
          ) : null}
          {dados.crmSentiment !== null ? (
            <Badge variant="outline" className="h-4 px-1.5 text-3xs">
              {dados.crmSentiment}
            </Badge>
          ) : null}
          {dados.rfmSegment !== null ? (
            <Badge variant="outline" className="h-4 px-1.5 text-3xs">
              RFM {dados.rfmSegment}
            </Badge>
          ) : null}
        </div>
      ) : null}

      {dados.updatedAt !== null ? (
        <span className="mt-3 flex items-center gap-1 text-caption" data-testid="contato-crm-atualizado">
          <Calendar className="h-2.5 w-2.5" />
          Sincronizado em {data(dados.updatedAt) ?? '—'}
        </span>
      ) : null}
    </div>
  );
}

export function ContactCrmAttributesCard({ contactId }: { contactId: string }) {
  const { data: dados, isLoading, isError } = useContactCrmAttributes(contactId);
  const vazio = semConteudo(dados ?? null);

  return (
    <div data-testid="contato-crm">
      <h3 className="mb-3 flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wider text-[hsl(var(--contacts-muted))]">
        <Building2 className="h-3 w-3" />
        CRM e compras
      </h3>

      {isLoading ? (
        <div className="space-y-2" data-testid="contato-crm-carregando">
          {[1, 2].map(i => (
            <div key={i} className="h-10 animate-pulse rounded-lg bg-[hsl(var(--contacts-soft-line))]" />
          ))}
        </div>
      ) : isError ? (
        <p className="text-2xs text-[hsl(var(--contacts-quiet))]" data-testid="contato-crm-erro">
          Não foi possível carregar os dados de CRM deste contato.
        </p>
      ) : vazio || dados === null || dados === undefined ? (
        <div className="py-4 text-center" data-testid="contato-crm-vazio">
          <Building2 className="mx-auto mb-2 h-8 w-8 text-[hsl(var(--contacts-quiet))]" />
          <p className="text-2xs text-[hsl(var(--contacts-quiet))]">
            Sem dados de CRM para este contato.
          </p>
        </div>
      ) : (
        <Conteudo dados={dados} />
      )}
    </div>
  );
}
