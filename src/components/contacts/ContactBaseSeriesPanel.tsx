// ContactBaseSeriesPanel.tsx — "Base completa" na visão Analytics de Contatos.
//
// O painel de Analytics calcula tudo no navegador, sobre os contatos da PÁGINA, e avisa
// isso em nota. A RPC `contacts_stats_series` faz as mesmas contas no servidor, sobre a
// base visível inteira, e não tinha nenhum chamador: o operador não tinha de onde saber
// quantos contatos existem de fato, quantas empresas, nem como a base cresceu.
//
// Os rótulos e as leituras das séries estão em ./contactsBaseSeries.ts.

import { useState } from 'react';
import { BarChart3, Building2, RefreshCw, TrendingUp, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { useContactsStatsSeries } from '@/hooks/contacts/useContactsStatsSeries';
import {
  crescimento12s,
  novos30d,
  rotuloBloco30d,
  rotuloSemana12,
  totalNaBase,
} from './contactsBaseSeries';

function Indicador({ titulo, valor, hint }: { titulo: string; valor: string; hint?: string }) {
  return (
    <div className="rounded-[10px] border border-[hsl(var(--contacts-line))] bg-[hsl(var(--contacts-raised))] p-3">
      <p className="m-0 text-2xs uppercase tracking-wider text-[hsl(var(--contacts-quiet))]">{titulo}</p>
      <p className="m-0 mt-1 font-display text-[22px] font-medium tabular-nums text-[hsl(var(--contacts-ink))]">
        {valor}
      </p>
      {hint && <p className="m-0 mt-0.5 text-2xs text-[hsl(var(--contacts-quiet))]">{hint}</p>}
    </div>
  );
}

function Barras({
  titulo,
  icone: Icone,
  valores,
  rotulo,
  vazio,
}: {
  titulo: string;
  icone: typeof TrendingUp;
  valores: number[];
  rotulo: (i: number) => string;
  vazio: string;
}) {
  const maximo = Math.max(...valores, 1);
  return (
    <section className="rounded-[10px] border border-[hsl(var(--contacts-line))] bg-[hsl(var(--contacts-raised))] p-3">
      <h4 className="m-0 mb-[14px] flex items-center gap-[7px] text-xs font-medium text-[hsl(var(--contacts-ink))]">
        <Icone className="h-[13px] w-[13px] text-[hsl(var(--contacts-blue))]" aria-hidden="true" />
        {titulo}
      </h4>
      {valores.length === 0 || valores.every((n) => n === 0) ? (
        <p className="m-0 py-2 text-center text-xs text-[hsl(var(--contacts-quiet))]">{vazio}</p>
      ) : (
        <ul className="m-0 grid list-none gap-2 p-0">
          {valores.map((n, i) => (
            <li
              key={rotulo(i)}
              className="grid grid-cols-[132px_1fr_52px] items-center gap-[12px] text-xs text-[hsl(var(--contacts-muted))] max-[559px]:grid-cols-[96px_1fr_44px]"
            >
              <span className="truncate text-[hsl(var(--contacts-ink))]">{rotulo(i)}</span>
              <span className="h-[9px] overflow-hidden rounded-[8px] bg-[hsl(var(--contacts-panel))]">
                <span
                  className="block h-full rounded-[8px] bg-[hsl(var(--contacts-blue))]"
                  style={{ width: `${Math.round((n / maximo) * 100)}%` }}
                />
              </span>
              <strong className="text-right font-medium tabular-nums text-[hsl(var(--contacts-ink))]">{n}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * "Base completa": total, empresas e crescimento da base visível, medidos pelo banco.
 * Só lê. O interruptor repassa `p_include_legacy` para a RPC — é o mesmo recorte que a
 * lista de contatos usa, então os dois números podem ser comparados.
 */
export function ContactBaseSeriesPanel() {
  const [incluirLegado, setIncluirLegado] = useState(false);
  const { series, loading, isError, erro, refetch, isRefetching } = useContactsStatsSeries(incluirLegado);

  const estado = loading ? 'carregando' : isError ? 'falha' : !series ? 'vazio' : 'dados';
  const total = series ? totalNaBase(series.totalAcumulado12s) : null;
  const crescimento = series ? crescimento12s(series.totalAcumulado12s) : null;

  return (
    <div
      data-contacts-base={estado}
      className="rounded-[12px] border border-[hsl(var(--contacts-line))] bg-[hsl(var(--contacts-panel))] p-[22px] max-[659px]:p-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <BarChart3 className="h-[18px] w-[18px] text-[hsl(var(--contacts-blue))]" aria-hidden="true" />
        <h3 className="m-0 font-display text-[22px] font-medium leading-[1.2] tracking-[-.3px] text-[hsl(var(--contacts-ink))] max-[899px]:text-[19px]">
          Base completa
        </h3>
        <Badge variant="secondary" className="ml-auto text-2xs">medido no servidor</Badge>
        <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isRefetching}>
          <RefreshCw className={isRefetching ? 'h-3.5 w-3.5 mr-1.5 animate-spin' : 'h-3.5 w-3.5 mr-1.5'} />
          Atualizar
        </Button>
      </div>
      <p className="mb-[18px] mt-[7px] text-xs text-[hsl(var(--contacts-quiet))]">
        Estes números vêm do banco e cobrem todos os contatos que você pode ver — não só os
        desta página.
      </p>

      <div className="mb-[18px] flex items-center gap-2">
        <Switch
          id="contacts-base-legado"
          checked={incluirLegado}
          onCheckedChange={setIncluirLegado}
        />
        <Label htmlFor="contacts-base-legado" className="text-xs text-[hsl(var(--contacts-muted))]">
          Incluir contatos legados e números fora do padrão
        </Label>
      </div>

      {loading && <p className="m-0 text-xs text-[hsl(var(--contacts-quiet))]">Medindo a base…</p>}

      {!loading && isError && (
        <p role="status" className="m-0 rounded-[10px] border border-destructive/40 bg-destructive/5 p-3 text-xs text-[hsl(var(--contacts-ink))]">
          {erro ?? 'A leitura da base falhou.'}
        </p>
      )}

      {!loading && !isError && series && (
        <>
          <div className="grid max-w-[680px] grid-cols-2 gap-3 md:grid-cols-4">
            <Indicador
              titulo="Contatos na base"
              valor={total === null ? '—' : String(total)}
              hint={incluirLegado ? 'com legados' : 'sem legados'}
            />
            <Indicador titulo="Empresas distintas" valor={String(series.empresasDistintas)} />
            <Indicador titulo="Novos em 30 dias" valor={String(novos30d(series.novosPorBloco30d))} />
            <Indicador
              titulo="Crescimento 12 semanas"
              valor={crescimento === null ? '—' : `+${crescimento}`}
            />
          </div>

          <div className="mt-6 grid max-w-[680px] gap-4">
            <Barras
              titulo="Novos contatos (30 dias)"
              icone={TrendingUp}
              valores={series.novosPorBloco30d}
              rotulo={rotuloBloco30d}
              vazio="Nenhum contato novo nos últimos 30 dias."
            />
            <Barras
              titulo="Total da base por semana"
              icone={Users}
              valores={series.totalAcumulado12s}
              rotulo={rotuloSemana12}
              vazio="Sem histórico de 12 semanas."
            />
            <Barras
              titulo="Fornecedores por semana"
              icone={Building2}
              valores={series.fornecedoresPorSemana12}
              rotulo={rotuloSemana12}
              vazio="Nenhum fornecedor cadastrado nas últimas 12 semanas."
            />
          </div>
        </>
      )}
    </div>
  );
}
