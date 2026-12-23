/**
 * RG-02 — criar/alterar um robô.
 *
 * O que este editor cobre e o que não cobre:
 *
 * - Os 7 gatilhos, inclusive `evento`. No banco o gatilho `evento` permite
 *   `quadro_id` nulo, mas a policy `tarefa_robos_ler` exige quadro não nulo:
 *   um robô sem quadro some da tela assim que é criado. Por isso aqui o quadro
 *   é sempre o quadro à vista, nos 7 gatilhos.
 * - Até 10 ações (`MAX_ACOES`), nos 6 tipos de `tarefas_robo_acao_valida`.
 * - Condição: só LEITURA nesta versão. O editor de condição é o da regra
 *   (RG-01) e a condição do robô usa a mesma `tarefas_condicao_valida`;
 *   reescrevê-la aqui duplicaria o editor, então a condição criada por SQL é
 *   mostrada e reenviada intacta — achatar mudaria o robô em silêncio.
 *
 * Nada aqui decide permissão: quem pode gravar é `tarefas_pode_configurar` no
 * banco. A tela só evita oferecer o que vai ser recusado.
 */
import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  ACOES_ROBO,
  CAMPOS_MONITORAVEIS,
  COMPLEMENTO_DO_RESPONSAVEL,
  DESTINOS_AVISO,
  GATILHOS_COM_COLUNA,
  GATILHOS_ROBO,
  MAX_ACOES,
  TIPOS_RESPONSAVEL_ROBO,
  type AcaoRobo,
  type CampoMonitoravel,
  type GatilhoRobo,
  type LinhaRobo,
  type ModeloAviso,
  type NoCondicao,
  type RascunhoRobo,
  type TipoAcaoRobo,
  type TipoResponsavel,
} from '../../../adapters/supabaseRobosTarefa';

/** Como chamar, na tela, o complemento que cada tipo de responsável exige. */
const ROTULO_COMPLEMENTO: Record<'colaborador_id' | 'campo' | 'papel', string> = {
  colaborador_id: 'id do colaborador',
  campo: 'campo que traz a pessoa',
  papel: 'papel que assume',
};

/** Rótulo de cada gatilho, na voz de quem configura. */
export const ROTULO_GATILHO: Record<GatilhoRobo, string> = {
  entrar_coluna: 'quando a tarefa entrar numa coluna',
  sair_coluna: 'quando a tarefa sair de uma coluna',
  criada: 'quando a tarefa for criada',
  comentario: 'quando alguém comentar',
  campo_mudou: 'quando um campo mudar',
  prazo_vencido: 'quando o prazo vencer',
  evento: 'quando chegar um evento de outro sistema',
};

export const ROTULO_ACAO: Record<TipoAcaoRobo, string> = {
  mover: 'mover de coluna',
  avisar: 'avisar',
  atribuir: 'trocar o responsável',
  comentar: 'comentar',
  cancelar: 'cancelar a tarefa',
  criar_tarefa: 'criar outra tarefa',
};

export interface ColunaDoQuadro {
  id: string;
  nome: string;
}
export interface RegraDoTime {
  id: string;
  nome: string;
}

export interface RoboFormProps {
  /** `null` = criar. */
  robo: LinhaRobo | null;
  /** Quadro à vista: vai para `quadro_id` sempre, inclusive no gatilho `evento`. */
  quadroId: string;
  sistema: string;
  colunas: readonly ColunaDoQuadro[];
  modelos: readonly ModeloAviso[];
  regras: readonly RegraDoTime[];
  aberto: boolean;
  salvando: boolean;
  erro: string | null;
  onSalvar: (rascunho: RascunhoRobo) => void;
  onFechar: () => void;
}

/** Ação nova de cada tipo, já com o mínimo que o banco aceita. */
function acaoVazia(tipo: TipoAcaoRobo, colunaPadrao: string, modeloPadrao: string): AcaoRobo {
  switch (tipo) {
    case 'mover':
      return { acao: 'mover', coluna_id: colunaPadrao };
    case 'avisar':
      return { acao: 'avisar', modelo_id: modeloPadrao, para: 'responsavel' };
    case 'atribuir':
      return { acao: 'atribuir', responsavel: { tipo: 'fila' } };
    case 'comentar':
      return { acao: 'comentar', texto: '' };
    case 'cancelar':
      return { acao: 'cancelar', motivo: '' };
    case 'criar_tarefa':
      return { acao: 'criar_tarefa', titulo: '' };
  }
}

export function RoboFormDialog({
  robo, quadroId, sistema, colunas, modelos, regras, aberto, salvando, erro, onSalvar, onFechar,
}: RoboFormProps) {
  const [nome, setNome] = useState('');
  const [gatilho, setGatilho] = useState<GatilhoRobo>('criada');
  const [colunaId, setColunaId] = useState('');
  const [campo, setCampo] = useState<CampoMonitoravel>('status');
  const [evento, setEvento] = useState('');
  const [regraId, setRegraId] = useState('');
  const [chaveNegocio, setChaveNegocio] = useState('');
  const [acoes, setAcoes] = useState<AcaoRobo[]>([]);
  const [ativo, setAtivo] = useState(true);

  useEffect(() => {
    if (!aberto) return;
    setNome(robo?.nome ?? '');
    setGatilho(robo?.gatilho ?? 'criada');
    setColunaId(robo?.coluna_id ?? '');
    setCampo(robo?.campo ?? 'status');
    setEvento(robo?.evento ?? '');
    setRegraId(robo?.regra_id ?? '');
    setChaveNegocio(robo?.chave_negocio ?? '');
    setAcoes(robo?.acoes ?? []);
    setAtivo(robo?.ativo ?? true);
  }, [aberto, robo]);

  const precisaColuna = GATILHOS_COM_COLUNA.includes(gatilho);
  const temCondicaoPronta = useMemo(() => {
    const c = robo?.condicao;
    if (!c) return false;
    return Array.isArray(c) ? c.length > 0 : Object.keys(c).length > 0;
  }, [robo]);

  /** Antecipa, com as mesmas palavras, o que a RPC recusaria. */
  const impedimento = useMemo(() => {
    if (!nome.trim()) return 'Dê um nome ao robô.';
    if (precisaColuna && !colunaId) return 'Entrar e sair de coluna exigem a coluna.';
    if (gatilho === 'evento' && (!evento.trim() || !regraId || !chaveNegocio.trim())) {
      return 'O gatilho por evento exige o evento, a regra e a chave de negócio.';
    }
    if (acoes.length === 0) return 'Um robô precisa de ao menos uma ação.';
    if (acoes.length > MAX_ACOES) return `Um robô aceita no máximo ${MAX_ACOES} ações.`;
    for (const a of acoes) {
      if (a.acao === 'comentar' && !a.texto.trim()) return 'A ação de comentar precisa do texto.';
      if (a.acao === 'cancelar' && !a.motivo.trim()) return 'A ação de cancelar precisa do motivo.';
      if (a.acao === 'criar_tarefa' && !a.titulo.trim()) return 'A tarefa nova precisa de título.';
      if (a.acao === 'mover' && !a.coluna_id) return 'Diga para qual coluna mover.';
      if (a.acao === 'avisar' && !a.modelo_id) return 'Escolha o modelo do aviso.';
      if (a.acao === 'atribuir') {
        const chave = COMPLEMENTO_DO_RESPONSAVEL[a.responsavel.tipo];
        if (chave && !String(a.responsavel[chave] ?? '').trim()) {
          return `Preencha o ${ROTULO_COMPLEMENTO[chave]} do novo responsável.`;
        }
      }
    }
    return null;
  }, [nome, precisaColuna, colunaId, gatilho, evento, regraId, chaveNegocio, acoes]);

  function trocarAcao(i: number, nova: AcaoRobo) {
    setAcoes((atual) => atual.map((a, j) => (j === i ? nova : a)));
  }

  function enviar() {
    if (impedimento) return;
    const rascunho: RascunhoRobo = {
      ...(robo ? { id: robo.id } : {}),
      sistema,
      quadro_id: quadroId,
      nome: nome.trim(),
      gatilho,
      coluna_id: precisaColuna ? colunaId : null,
      campo: gatilho === 'campo_mudou' ? campo : null,
      evento: gatilho === 'evento' ? evento.trim() : null,
      regra_id: gatilho === 'evento' ? regraId : null,
      chave_negocio: gatilho === 'evento' ? chaveNegocio.trim() : null,
      // A condição sai como entrou: o editor dela é o da regra (ver cabeçalho).
      condicao: (robo?.condicao ?? []) as NoCondicao,
      acoes,
      ativo,
    };
    onSalvar(rascunho);
  }

  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o) onFechar(); }}>
      <DialogContent className="max-h-[85vh] overflow-auto sm:max-w-2xl" data-testid="robo-form">
        <DialogTitle>{robo ? 'Alterar robô' : 'Novo robô'}</DialogTitle>
        <DialogDescription>
          O robô observa o quadro e age sozinho. Ele não apaga tarefa: move, avisa, atribui,
          comenta, cancela ou cria outra.
        </DialogDescription>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <Label htmlFor="robo-nome">Nome do robô</Label>
            <Input id="robo-nome" value={nome} onChange={(e) => setNome(e.target.value)}
                   placeholder="Cobrar fornecedor parado" />
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="robo-gatilho">Quando rodar</Label>
            <select id="robo-gatilho" className="rounded border bg-background px-2 py-2"
                    value={gatilho} onChange={(e) => setGatilho(e.target.value as GatilhoRobo)}>
              {GATILHOS_ROBO.map((g) => (
                <option key={g} value={g}>{ROTULO_GATILHO[g]}</option>
              ))}
            </select>
          </div>

          {precisaColuna && (
            <div className="flex flex-col gap-1">
              <Label htmlFor="robo-coluna">Coluna</Label>
              <select id="robo-coluna" className="rounded border bg-background px-2 py-2"
                      value={colunaId} onChange={(e) => setColunaId(e.target.value)}>
                <option value="">escolha a coluna</option>
                {colunas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </div>
          )}

          {gatilho === 'campo_mudou' && (
            <div className="flex flex-col gap-1">
              <Label htmlFor="robo-campo">Campo observado</Label>
              <select id="robo-campo" className="rounded border bg-background px-2 py-2"
                      value={campo} onChange={(e) => setCampo(e.target.value as CampoMonitoravel)}>
                {CAMPOS_MONITORAVEIS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          )}

          {gatilho === 'evento' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1">
                <Label htmlFor="robo-evento">Evento</Label>
                <Input id="robo-evento" value={evento} onChange={(e) => setEvento(e.target.value)}
                       placeholder="pagamento.solicitado" />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="robo-regra">Regra</Label>
                <select id="robo-regra" className="rounded border bg-background px-2 py-2"
                        value={regraId} onChange={(e) => setRegraId(e.target.value)}>
                  <option value="">escolha a regra</option>
                  {regras.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="robo-chave">Chave de negócio</Label>
                <Input id="robo-chave" value={chaveNegocio}
                       onChange={(e) => setChaveNegocio(e.target.value)} placeholder="pagamento:{id}" />
              </div>
            </div>
          )}

          {temCondicaoPronta && (
            <div className="rounded border border-dashed p-3 text-sm" data-testid="robo-condicao-travada">
              <p className="font-medium">Condição feita por SQL</p>
              <p className="text-muted-foreground">
                Este robô tem condição configurada fora da tela. Ela sai daqui intacta — para
                mudá-la, fale com a TI.
              </p>
              <pre className="mt-1 overflow-auto text-xs">{JSON.stringify(robo?.condicao)}</pre>
            </div>
          )}

          <fieldset className="flex flex-col gap-2 rounded border p-3">
            <legend className="px-1 text-sm font-medium">O que fazer ({acoes.length}/{MAX_ACOES})</legend>
            {acoes.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Nenhuma ação ainda. Um robô sem ação não é salvo.
              </p>
            )}
            {acoes.map((a, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 rounded bg-muted/40 p-2">
                <span className="text-sm font-medium">{i + 1}.</span>
                <span className="text-sm">{ROTULO_ACAO[a.acao]}</span>

                {a.acao === 'mover' && (
                  <select aria-label={`Coluna de destino da ação ${i + 1}`}
                          className="rounded border bg-background px-2 py-1"
                          value={a.coluna_id}
                          onChange={(e) => trocarAcao(i, { acao: 'mover', coluna_id: e.target.value })}>
                    <option value="">escolha a coluna</option>
                    {colunas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </select>
                )}

                {a.acao === 'avisar' && (
                  <>
                    <select aria-label={`Modelo do aviso da ação ${i + 1}`}
                            className="rounded border bg-background px-2 py-1"
                            value={a.modelo_id}
                            onChange={(e) => trocarAcao(i, { ...a, modelo_id: e.target.value })}>
                      <option value="">escolha o modelo</option>
                      {modelos.map((m) => <option key={m.id} value={m.id}>{m.nome} ({m.canal})</option>)}
                    </select>
                    <select aria-label={`Quem recebe o aviso da ação ${i + 1}`}
                            className="rounded border bg-background px-2 py-1"
                            value={a.para ?? 'responsavel'}
                            onChange={(e) => trocarAcao(i, { ...a, para: e.target.value as 'responsavel' | 'criador' })}>
                      {DESTINOS_AVISO.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </>
                )}

                {a.acao === 'atribuir' && (
                  <>
                    <select aria-label={`Novo responsável da ação ${i + 1}`}
                            className="rounded border bg-background px-2 py-1"
                            value={a.responsavel.tipo}
                            onChange={(e) => trocarAcao(i, {
                              acao: 'atribuir',
                              // Trocar o tipo zera o complemento: `papel` guardado
                              // num responsável `fixo` seria recusado no banco.
                              responsavel: { tipo: e.target.value as TipoResponsavel },
                            })}>
                      {TIPOS_RESPONSAVEL_ROBO.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                    {COMPLEMENTO_DO_RESPONSAVEL[a.responsavel.tipo] && (
                      <Input
                        aria-label={`${ROTULO_COMPLEMENTO[COMPLEMENTO_DO_RESPONSAVEL[a.responsavel.tipo]!]} da ação ${i + 1}`}
                        className="min-w-[10rem] flex-1"
                        placeholder={ROTULO_COMPLEMENTO[COMPLEMENTO_DO_RESPONSAVEL[a.responsavel.tipo]!]}
                        value={String(a.responsavel[COMPLEMENTO_DO_RESPONSAVEL[a.responsavel.tipo]!] ?? '')}
                        onChange={(e) => trocarAcao(i, {
                          acao: 'atribuir',
                          responsavel: {
                            ...a.responsavel,
                            [COMPLEMENTO_DO_RESPONSAVEL[a.responsavel.tipo]!]: e.target.value,
                          },
                        })} />
                    )}
                  </>
                )}

                {a.acao === 'comentar' && (
                  <Input aria-label={`Texto do comentário da ação ${i + 1}`} value={a.texto}
                         className="min-w-[12rem] flex-1"
                         onChange={(e) => trocarAcao(i, { acao: 'comentar', texto: e.target.value })} />
                )}

                {a.acao === 'cancelar' && (
                  <Input aria-label={`Motivo do cancelamento da ação ${i + 1}`} value={a.motivo}
                         className="min-w-[12rem] flex-1"
                         onChange={(e) => trocarAcao(i, { acao: 'cancelar', motivo: e.target.value })} />
                )}

                {a.acao === 'criar_tarefa' && (
                  <Input aria-label={`Título da tarefa nova da ação ${i + 1}`} value={a.titulo}
                         className="min-w-[12rem] flex-1"
                         onChange={(e) => trocarAcao(i, { ...a, titulo: e.target.value })} />
                )}

                <Button type="button" variant="ghost" size="sm"
                        aria-label={`Tirar a ação ${i + 1}`}
                        onClick={() => setAcoes((atual) => atual.filter((_, j) => j !== i))}>
                  Tirar
                </Button>
              </div>
            ))}

            {acoes.length < MAX_ACOES && (
              <div className="flex flex-wrap items-center gap-2">
                {ACOES_ROBO.map((tipo) => {
                  // "avisar" sem nenhum modelo aprovado monta uma ação que a RPC recusa.
                  const semModelo = tipo === 'avisar' && modelos.length === 0;
                  return (
                    <Button key={tipo} type="button" variant="outline" size="sm" disabled={semModelo}
                            title={semModelo ? 'Nenhum modelo de aviso aprovado ainda' : undefined}
                            onClick={() => setAcoes((atual) => [
                              ...atual,
                              acaoVazia(tipo, colunas[0]?.id ?? '', modelos[0]?.id ?? ''),
                            ])}>
                      + {ROTULO_ACAO[tipo]}
                    </Button>
                  );
                })}
              </div>
            )}
          </fieldset>

          <label className="flex items-center gap-2 text-sm">
            <Switch checked={ativo} onCheckedChange={setAtivo} aria-label="Robô ligado" />
            Ligado
          </label>

          {(impedimento || erro) && (
            <p role="alert" className="text-sm text-destructive">{impedimento ?? erro}</p>
          )}
        </div>

        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onFechar}>Cancelar</Button>
          <Button type="button" onClick={enviar} disabled={!!impedimento || salvando}>
            {salvando ? 'Salvando…' : robo ? 'Salvar alterações' : 'Criar robô'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
