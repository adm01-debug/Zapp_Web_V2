import { useMemo, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { KPI_DICTIONARY, searchKpiDefinitions } from '@/lib/dashboard-kpi-dictionary';

/**
 * DASH-006 — painel "Dicionário de indicadores".
 *
 * Mostra, para cada KPI do dashboard, unidade, numerador e denominador. Existe
 * porque número sem definição vira discussão: a mesma palavra ("Resolvidas")
 * significa coisas diferentes em telas diferentes.
 */
export function KpiDictionaryDialog() {
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const results = useMemo(() => searchKpiDefinitions(term), [term]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2" aria-label="Dicionário de indicadores">
          <BookOpen className="h-4 w-4" />
          <span className="hidden sm:inline">Dicionário</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Dicionário de indicadores</DialogTitle>
          <DialogDescription>
            Unidade, numerador e denominador de cada número do dashboard. A definição descreve
            exatamente o que o sistema calcula.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="Buscar indicador, unidade ou fórmula"
            className="pl-8"
            aria-label="Buscar indicador"
          />
        </div>

        <ScrollArea className="h-[420px] pr-3">
          {results.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Nenhum indicador corresponde a "{term}".
            </p>
          ) : (
            <div className="space-y-5">
              {KPI_DICTIONARY.map((group) => {
                const items = group.items.filter((def) => results.includes(def));
                if (items.length === 0) return null;
                return (
                  <section key={group.id} aria-label={group.title} className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {group.title}
                    </h3>
                    {items.map((def) => (
                      <article
                        key={def.key}
                        className="rounded-md border p-3"
                        data-testid={`kpi-dictionary-${def.key}`}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-medium">{def.label}</h4>
                          <Badge variant="secondary" className="text-[10px]">{def.unitLabel}</Badge>
                        </div>
                        <dl className="mt-2 space-y-1 text-xs text-muted-foreground">
                          <div>
                            <dt className="inline font-medium text-foreground">Numerador: </dt>
                            <dd className="inline">{def.numerator}</dd>
                          </div>
                          <div>
                            <dt className="inline font-medium text-foreground">Denominador: </dt>
                            <dd className="inline">{def.denominator}</dd>
                          </div>
                          {def.note && (
                            <p className="text-muted-foreground/90">{def.note}</p>
                          )}
                        </dl>
                      </article>
                    ))}
                  </section>
                );
              })}
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

export default KpiDictionaryDialog;