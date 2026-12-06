import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { History } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useGoalsHistory } from '@/hooks/analytics/useGoalsHistory';

/**
 * Histórico de alteração das metas, dentro do diálogo de configuração.
 *
 * O trigger `goals_configurations_historico` grava cada versão da meta em
 * `goals_configuration_history` desde que a tabela existe, e nenhuma tela mostrava:
 * o agente salvava uma meta nova e o valor anterior desaparecia da interface.
 *
 * Os rótulos ficam aqui de propósito: o mapa canônico (com ícone) vive em
 * `GoalsConfigDialog`, e importá-lo criaria ciclo, já que é o diálogo que monta
 * este card. Aqui só o texto importa, e um tipo desconhecido aparece como veio do
 * banco em vez de sumir da lista.
 */
const GOAL_LABEL: Record<string, string> = {
  messages_sent: 'Mensagens Enviadas',
  contacts_handled: 'Contatos Atendidos',
  resolution_rate: 'Taxa de Resolução',
};

interface GoalsHistoryCardProps {
  profileId: string | undefined;
  /** O diálogo só busca o histórico quando está aberto. */
  enabled?: boolean;
}

function periodo(validFrom: string, validTo: string | null): string {
  const inicio = format(parseISO(validFrom), "dd/MM/yy 'às' HH:mm", { locale: ptBR });
  if (!validTo) return `desde ${inicio}`;
  return `${inicio} até ${format(parseISO(validTo), 'dd/MM/yy HH:mm', { locale: ptBR })}`;
}

export function GoalsHistoryCard({ profileId, enabled = true }: GoalsHistoryCardProps) {
  const { data, isLoading, error } = useGoalsHistory(profileId, enabled);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <History className="w-4 h-4 text-muted-foreground" aria-hidden />
          Histórico de alterações
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3].map(i => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : error ? (
          <p role="alert" className="text-xs text-destructive">
            Não foi possível carregar o histórico das metas.
          </p>
        ) : !data || data.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Nenhuma alteração registrada: o histórico começa na primeira meta salva.
          </p>
        ) : (
          <ul className="space-y-2" aria-label="Histórico de alterações das metas">
            {data.map(item => (
              <li key={item.id} className="text-xs border-b border-border/50 pb-2 last:border-0 last:pb-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium">{GOAL_LABEL[item.goal_type] ?? item.goal_type}</span>
                  {item.valid_to === null && (
                    <Badge variant="secondary" className="text-3xs">vigente</Badge>
                  )}
                  {!item.is_active && (
                    <Badge variant="outline" className="text-3xs">desativada</Badge>
                  )}
                </div>
                <p className="text-muted-foreground">
                  Diária {item.daily_target} · Semanal {item.weekly_target} · Mensal {item.monthly_target}
                </p>
                <p className="text-muted-foreground">
                  {periodo(item.valid_from, item.valid_to)} ·{' '}
                  {item.author_name ? `por ${item.author_name}` : 'autor não identificado'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
