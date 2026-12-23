/**
 * RG-01 — a lista de regras do time.
 *
 * Estados cobertos: carregando, erro de leitura, vazio (com o porquê de estar
 * vazio, que é o caso real hoje: nenhuma regra = nenhuma tarefa nasce), e lista.
 *
 * Quem não configura este time vê a lista em leitura, sem botões — a decisão é
 * do banco (`tarefas_pode_configurar`); aqui só não oferecemos o que seria
 * recusado.
 */
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useRegrasTarefa, usePodeConfigurarRegras } from '../../../hooks/tasks/useRegrasTarefa';
import { mensagemDoMotivo, type LinhaRegra } from '../../../adapters/supabaseRegrasTarefa';
import { RegraFormDialog } from './RegraFormDialog';

const ROTULO_RESP_CURTO: Record<string, string> = {
  fila: 'fila do time',
  fixo: 'pessoa fixa',
  campo: 'campo do evento',
  papel: 'papel',
  chefe_imediato: 'chefe imediato',
  rodizio: 'rodízio',
  carteira: 'carteira',
};

/** Resumo de uma linha em texto, para quem lê a lista sem abrir a regra. */
export function resumoDaRegra(r: LinhaRegra): string {
  const partes = [`quando ${r.evento}`];
  const cond = Array.isArray(r.condicao)
    ? r.condicao.length
    : Object.values(r.condicao as Record<string, unknown[]>)[0]?.length ?? 0;
  if (cond > 0) partes.push(`${cond} ${cond > 1 ? 'condições' : 'condição'}`);
  partes.push(`para ${ROTULO_RESP_CURTO[r.responsavel?.tipo] ?? r.responsavel?.tipo}`);
  if (r.sla_horas_uteis) partes.push(`SLA ${r.sla_horas_uteis}h úteis`);
  return partes.join(' · ');
}

export interface RegrasTarefaViewProps {
  /** `null` = nenhum quadro à vista; a lista vem somente-leitura. */
  timeId: string | null;
}

export function RegrasTarefaView({ timeId }: RegrasTarefaViewProps) {
  const { regras, carregando, erro, salvar, desligar, apagar, salvando, removendo, ultimoErro } =
    useRegrasTarefa(timeId);
  const podeConfigurar = usePodeConfigurarRegras(timeId);
  const [editando, setEditando] = useState<LinhaRegra | null>(null);
  const [criando, setCriando] = useState(false);
  const [paraApagar, setParaApagar] = useState<LinhaRegra | null>(null);
  const [avisoApagar, setAvisoApagar] = useState<string | null>(null);

  async function confirmarSalvar(rascunho: Parameters<typeof salvar>[0]) {
    const r = await salvar(rascunho);
    if (r.ok) {
      setCriando(false);
      setEditando(null);
    }
  }

  async function confirmarApagar() {
    if (!paraApagar) return;
    const r = await apagar(paraApagar.id);
    if (r.ok) {
      setParaApagar(null);
      setAvisoApagar(null);
    } else {
      // O caso real: a regra já gerou tarefa, então apagar levaria o histórico junto.
      setAvisoApagar(
        r.error === 'regra_com_tarefas' && r.tarefas
          ? `Esta regra já gerou ${r.tarefas} tarefa${r.tarefas > 1 ? 's' : ''}. Desligue em vez de apagar.`
          : mensagemDoMotivo(r.error),
      );
    }
  }

  if (carregando) {
    return <p className="p-4 text-sm text-muted-foreground">Carregando regras…</p>;
  }

  if (erro) {
    return (
      <p role="alert" className="p-4 text-sm text-destructive">
        Não foi possível carregar as regras deste time.
      </p>
    );
  }

  return (
    <section className="flex flex-col gap-3 p-4">
      <header className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Regras: evento vira tarefa</h2>
          <p className="text-sm text-muted-foreground">
            Cada regra escuta um evento e cria a tarefa com título, responsável e prazo.
          </p>
        </div>
        {podeConfigurar && (
          <Button onClick={() => setCriando(true)}>Nova regra</Button>
        )}
      </header>

      {ultimoErro && <p role="alert" className="text-sm text-destructive">{ultimoErro}</p>}

      {regras.length === 0 ? (
        <div className="rounded-md border border-dashed p-6 text-center">
          <p className="text-sm font-medium">Nenhuma regra neste time.</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Enquanto não houver regra, os eventos que chegam ficam registrados mas não viram
            tarefa.{' '}
            {podeConfigurar
              ? 'Crie a primeira para o motor começar a trabalhar.'
              : timeId === null
                ? 'Escolha um quadro para ver e configurar as regras do time dele.'
                : 'Quem configura as regras deste time é o coordenador.'}
          </p>
          {podeConfigurar && (
            <Button className="mt-3" onClick={() => setCriando(true)}>Criar a primeira regra</Button>
          )}
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {regras.map((r) => (
            <li key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-medium">
                  <span className="truncate">{r.nome}</span>
                  {!r.ativa && (
                    <span className="rounded bg-muted px-1.5 py-0.5 text-2xs uppercase text-muted-foreground">
                      desligada
                    </span>
                  )}
                </p>
                <p className="truncate text-sm text-muted-foreground">{resumoDaRegra(r)}</p>
              </div>
              {podeConfigurar && (
                <div className="flex shrink-0 gap-1">
                  <Button variant="outline" size="sm" onClick={() => setEditando(r)}>Alterar</Button>
                  {r.ativa && (
                    <Button variant="ghost" size="sm" disabled={removendo}
                            onClick={() => void desligar(r.id)}>
                      Desligar
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => { setParaApagar(r); setAvisoApagar(null); }}>
                    Apagar
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <RegraFormDialog
        regra={editando}
        timeId={timeId}
        aberto={criando || !!editando}
        salvando={salvando}
        erro={ultimoErro}
        onSalvar={(rascunho) => void confirmarSalvar(rascunho)}
        onFechar={() => { setCriando(false); setEditando(null); }}
      />

      <AlertDialog open={!!paraApagar} onOpenChange={(v) => { if (!v) { setParaApagar(null); setAvisoApagar(null); } }}>
        <AlertDialogContent>
          <AlertDialogTitle>Apagar “{paraApagar?.nome}”?</AlertDialogTitle>
          <AlertDialogDescription>
            Apagar só funciona se a regra nunca tiver gerado tarefa. Se já gerou, desligue: o
            histórico das tarefas continua apontando para ela.
          </AlertDialogDescription>
          {avisoApagar && <p role="alert" className="text-sm text-destructive">{avisoApagar}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void confirmarApagar(); }}
                               disabled={removendo}>
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
