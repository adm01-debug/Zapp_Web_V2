/**
 * A-06: seções do painel da tarefa — Resultado, Tempo (estimativa e cronômetro),
 * Checklist, Comentários com @menção, Anexos e Histórico. Só aparece quando a fonte
 * tem `painel` (tabela `tarefas`); no Zapp (`conversation_tasks`) o Sheet segue igual.
 * As travas são do banco (RLS, resultado obrigatório, 25 MB, SHA-256); aqui só se
 * mostra o erro em português.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { obterAdaptadorTarefas, type EventoPainel, type FonteDoPainel } from '../../../../adapter';
import { MAX_ANEXO_BYTES, MAX_COMENTARIO, novoComentario } from '../../../../hooks/tasks/colaboracao';

export const painelKey = (tarefaId: string) => ['tarefa-painel', tarefaId] as const;

/** "1 h 05 min", "45 min", "0 min". */
export function formatarMinutos(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`;
}

const ROTULO_STATUS: Record<string, string> = {
  backlog: 'Entrada', todo: 'A fazer', doing: 'Fazendo', waiting: 'Aguardando', done: 'Concluída', cancelled: 'Cancelada',
};

/** Uma linha do histórico em português, a partir de `tarefa_eventos.dados`. */
export function descreverEvento(e: EventoPainel): string {
  const d = e.dados ?? {};
  if (d.cronometro === 'iniciado') return 'Cronômetro iniciado';
  if (d.cronometro === 'pausado') return `Cronômetro pausado (total ${formatarMinutos(Number(d.tempo_gasto_minutos ?? 0))})`;
  if (d.tempo_gasto_minutos !== undefined) return `Tempo lançado (total ${formatarMinutos(Number(d.tempo_gasto_minutos))})`;
  if (e.tipo === 'tarefa.criada') return 'Tarefa criada';
  if (e.tipo === 'tarefa.cancelada') return `Cancelada${d.motivo_cancelamento ? `: ${String(d.motivo_cancelamento)}` : ''}`;
  if (e.tipo === 'tarefa.concluida') return `Concluída${d.resultado ? `: ${String(d.resultado)}` : ''}`;
  const status = ROTULO_STATUS[String(d.status ?? '')];
  return status ? `Atualizada (${status})` : 'Atualizada';
}

function mensagemDoErro(erro: unknown): string {
  const hint = (erro as { hint?: string })?.hint;
  if (hint === 'grande_demais') return 'O arquivo passa de 25 MB.';
  if (hint === 'vazio') return 'O arquivo está vazio.';
  if (hint === 'tarefa_fechada') return 'A tarefa está fechada: o cronômetro não inicia.';
  if (hint === 'minutos_invalidos') return 'Lance entre 1 e 1440 minutos.';
  if ((erro as { code?: string })?.code === '42501' || hint === 'sem_permissao') return 'Você não pode mudar esta tarefa.';
  return 'Não deu para salvar. Tente de novo.';
}

interface Props { tarefaId: string; fechada: boolean }

export function PainelColaboracao({ tarefaId, fechada }: Props) {
  const adaptador = obterAdaptadorTarefas();
  const painel = adaptador.fonte.painel as FonteDoPainel;
  const usuarioId = adaptador.useUsuarioId();
  const queryClient = useQueryClient();
  const [erro, setErro] = useState<string | null>(null);
  const [novoItem, setNovoItem] = useState('');
  const [comentario, setComentario] = useState('');
  const [lancar, setLancar] = useState('');
  const [resultado, setResultado] = useState<string | null>(null);
  const [estimativa, setEstimativa] = useState<string | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: painelKey(tarefaId),
    queryFn: () => painel.carregar(tarefaId),
  });
  const { data: colegas = [] } = useQuery({
    queryKey: ['tarefa-painel-colegas'],
    queryFn: () => painel.listarColegas!(),
    enabled: typeof painel.listarColegas === 'function',
    staleTime: 10 * 60_000,
  });

  const acao = useMutation({
    mutationFn: (fn: () => Promise<void>) => fn(),
    onMutate: () => setErro(null),
    onError: (e) => setErro(mensagemDoErro(e)),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: painelKey(tarefaId) });
      void queryClient.invalidateQueries({ queryKey: ['work-items'] });
    },
  });
  const rodar = (fn: () => Promise<void>, depois?: () => void) =>
    acao.mutate(fn, { onSuccess: () => depois?.() });

  if (isLoading) return <p data-testid="painel-carregando" className="text-2xs text-muted-foreground">Carregando painel…</p>;
  if (isError || !data) return <p role="alert" className="text-2xs text-destructive">Não deu para carregar checklist, comentários e anexos.</p>;

  const resultadoAtual = resultado ?? data.resultado ?? '';
  const estimativaAtual = estimativa ?? (data.estimativa_minutos ? String(data.estimativa_minutos) : '');
  const rodando = !!data.cronometro_iniciado_em;
  const nomeDe = (id: string | null) => colegas.find((c) => c.id === id)?.nome ?? (id === usuarioId ? 'Você' : 'Colega');

  return (
    <div data-testid="painel-colaboracao" className="flex flex-col gap-4 border-t border-border/70 pt-3">
      {erro && <p role="alert" data-testid="painel-erro" className="text-2xs text-destructive">{erro}</p>}

      <section aria-label="Resultado">
        <Label htmlFor="painel-resultado">Resultado</Label>
        <Textarea
          id="painel-resultado"
          data-testid="painel-resultado"
          value={resultadoAtual}
          maxLength={4000}
          onChange={(e) => setResultado(e.target.value)}
          placeholder="O que foi feito (obrigatório para concluir tarefa de regra)"
          className="mt-1.5 resize-y bg-input/40 border-border/70"
          rows={2}
        />
        <Button type="button" size="sm" variant="outline" className="mt-1.5" data-testid="painel-salvar-resultado"
          disabled={resultado === null || resultado === (data.resultado ?? '')}
          onClick={() => rodar(() => painel.salvarResultado(tarefaId, resultadoAtual), () => setResultado(null))}>
          Salvar resultado
        </Button>
      </section>

      <section aria-label="Tempo" className="flex flex-col gap-1.5">
        <Label>Tempo</Label>
        <p data-testid="painel-tempo" className="text-xs">
          Gasto: {formatarMinutos(data.tempo_gasto_minutos)}
          {data.estimativa_minutos ? ` de ${formatarMinutos(data.estimativa_minutos)} estimados` : ''}
          {rodando ? ' · rodando' : ''}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" data-testid="painel-cronometro" disabled={!rodando && fechada}
            onClick={() => rodar(() => painel.cronometro(tarefaId, rodando ? 'pausar' : 'iniciar'))}>
            {rodando ? 'Pausar' : 'Iniciar'}
          </Button>
          <Input aria-label="Minutos a lançar" data-testid="painel-lancar-minutos" inputMode="numeric" value={lancar}
            onChange={(e) => setLancar(e.target.value.replace(/\D/g, ''))} className="h-9 w-24" placeholder="min" />
          <Button type="button" size="sm" variant="ghost" data-testid="painel-lancar" disabled={!lancar}
            onClick={() => rodar(() => painel.cronometro(tarefaId, 'lancar', Number(lancar)), () => setLancar(''))}>
            Lançar
          </Button>
          <Input aria-label="Estimativa em minutos" data-testid="painel-estimativa" inputMode="numeric" value={estimativaAtual}
            onChange={(e) => setEstimativa(e.target.value.replace(/\D/g, ''))} className="h-9 w-28" placeholder="estimativa" />
          <Button type="button" size="sm" variant="ghost" data-testid="painel-salvar-estimativa" disabled={estimativa === null}
            onClick={() => rodar(() => painel.salvarEstimativa(tarefaId, estimativaAtual ? Number(estimativaAtual) : null), () => setEstimativa(null))}>
            Salvar estimativa
          </Button>
        </div>
      </section>

      <section aria-label="Checklist" className="flex flex-col gap-1">
        <Label>Checklist ({data.checklist.filter((i) => i.feito).length}/{data.checklist.length})</Label>
        <ul data-testid="painel-checklist" className="flex flex-col gap-0.5">
          {data.checklist.map((i) => (
            <li key={i.id}>
              <label className="flex min-h-9 items-center gap-2 text-xs">
                <input type="checkbox" checked={i.feito} disabled={fechada}
                  aria-label={i.item}
                  onChange={() => rodar(() => painel.marcarItem(i.id, !i.feito, usuarioId))} />
                <span className={i.feito ? 'line-through text-muted-foreground' : ''}>{i.item}</span>
                {i.obrigatorio && <span className="text-2xs text-destructive">obrigatório</span>}
              </label>
            </li>
          ))}
        </ul>
        {!fechada && (
          <form className="flex gap-2" onSubmit={(e) => {
            e.preventDefault();
            if (novoItem.trim()) rodar(() => painel.adicionarItem(tarefaId, novoItem, false), () => setNovoItem(''));
          }}>
            <Input aria-label="Novo item do checklist" data-testid="painel-novo-item" value={novoItem}
              onChange={(e) => setNovoItem(e.target.value)} className="h-9" placeholder="Novo item" />
            <Button type="submit" size="sm" variant="outline" disabled={!novoItem.trim()}>Adicionar</Button>
          </form>
        )}
      </section>

      <section aria-label="Comentários" className="flex flex-col gap-1">
        <Label>Comentários ({data.comentarios.length})</Label>
        <ul data-testid="painel-comentarios" className="flex flex-col gap-1">
          {data.comentarios.map((c) => (
            <li key={c.id} className="rounded-md bg-muted/40 px-2 py-1 text-xs">
              <span className="font-medium">{nomeDe(c.autor_id)}</span>: {c.texto}
            </li>
          ))}
        </ul>
        <form className="flex flex-col gap-1.5" onSubmit={(e) => {
          e.preventDefault();
          const r = novoComentario(tarefaId, usuarioId, comentario, colegas);
          if (!r.ok) { setErro(r.reason === 'longo' ? `Comentário passa de ${MAX_COMENTARIO} caracteres.` : 'Escreva o comentário.'); return; }
          rodar(() => painel.comentar(tarefaId, usuarioId, r.comentario.texto, r.comentario.mencoes), () => setComentario(''));
        }}>
          <Textarea aria-label="Novo comentário" data-testid="painel-comentario" value={comentario} rows={2}
            onChange={(e) => setComentario(e.target.value)} placeholder="Comente; cite um colega com @Nome"
            className="resize-y bg-input/40 border-border/70" />
          <Button type="submit" size="sm" variant="outline" className="self-start" data-testid="painel-comentar"
            disabled={!comentario.trim()}>Comentar</Button>
        </form>
      </section>

      <section aria-label="Anexos" className="flex flex-col gap-1">
        <Label htmlFor="painel-anexo">Anexos ({data.anexos.length})</Label>
        <ul data-testid="painel-anexos" className="flex flex-col gap-0.5 text-xs">
          {data.anexos.map((a) => (
            <li key={a.id}>
              {a.nome ?? 'arquivo'}
              {a.tamanho_bytes ? ` · ${(a.tamanho_bytes / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB` : ''}
            </li>
          ))}
        </ul>
        {!fechada && (
          <input
            id="painel-anexo"
            data-testid="painel-anexo"
            type="file"
            className="text-xs"
            onChange={(e) => {
              const arquivo = e.target.files?.[0];
              e.target.value = '';
              if (!arquivo) return;
              if (arquivo.size > MAX_ANEXO_BYTES) { setErro('O arquivo passa de 25 MB.'); return; }
              rodar(() => painel.anexar(tarefaId, usuarioId, arquivo));
            }}
          />
        )}
      </section>

      <section aria-label="Histórico" className="flex flex-col gap-1">
        <Label>Histórico</Label>
        <ol data-testid="painel-historico" className="flex flex-col gap-0.5 text-2xs text-muted-foreground">
          {data.historico.map((e) => (
            <li key={e.seq}>
              {new Date(e.criado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} — {descreverEvento(e)}
              {e.autor_id ? ` · ${nomeDe(e.autor_id)}` : ' · regra'}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
