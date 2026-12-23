/**
 * RG-04 — cadastrar e aprovar os textos que o robô manda.
 *
 * Fica dentro da aba Robôs, não num modo próprio, porque é aqui que a falta
 * aparece: sem modelo aprovado, o formulário do robô desabilita "+ avisar".
 *
 * A tela separa, com todas as letras, as duas permissões das RPCs: escrever o
 * texto é de quem configura robô; APROVAR é do dono. Quem não aprova vê o
 * estado "aguardando aprovação" e não um botão que o banco recusaria.
 */
import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  useAvisosTarefa,
  usePodeAprovarAviso,
  usePodeConfigurarAvisos,
} from '../../../hooks/tasks/useAvisosTarefa';
import {
  CANAIS_AVISO,
  MAX_TEXTO_AVISO,
  type CanalAviso,
  type LinhaModeloAviso,
  type RascunhoModeloAviso,
} from '../../../adapters/supabaseModelosAviso';

export const ROTULO_CANAL: Record<CanalAviso, string> = {
  interno: 'aviso dentro do sistema',
  whatsapp: 'WhatsApp',
  email: 'e-mail',
};

/** Em que pé está o modelo, na voz de quem lê a lista. */
export function situacaoDoModelo(m: LinhaModeloAviso): string {
  if (!m.ativo) return 'desligado';
  return m.aprovado_em ? 'aprovado' : 'aguardando aprovação';
}

export interface ModelosAvisoDialogProps {
  /** Sistema do quadro à vista: vai para `tarefa_modelos_aviso.sistema`. */
  sistema: string;
  aberto: boolean;
  onFechar: () => void;
}

export function ModelosAvisoDialog({ sistema, aberto, onFechar }: ModelosAvisoDialogProps) {
  const { modelos, carregando, erro, salvar, aprovar, ligar, salvando, ultimoErro, aprovacaoCaiu } =
    useAvisosTarefa(sistema || null);
  const podeConfigurar = usePodeConfigurarAvisos();
  const podeAprovar = usePodeAprovarAviso();

  const [editando, setEditando] = useState<LinhaModeloAviso | null>(null);
  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState('');
  const [canal, setCanal] = useState<CanalAviso>('interno');
  const [texto, setTexto] = useState('');

  const noFormulario = criando || !!editando;

  useEffect(() => {
    if (!noFormulario) return;
    setNome(editando?.nome ?? '');
    setCanal(editando?.canal ?? 'interno');
    setTexto(editando?.texto ?? '');
  }, [noFormulario, editando]);

  useEffect(() => {
    if (!aberto) { setCriando(false); setEditando(null); }
  }, [aberto]);

  /** Antecipa, com as mesmas palavras, o que a RPC recusaria. */
  const impedimento = useMemo(() => {
    if (!nome.trim()) return 'Dê um nome ao modelo.';
    if (!texto.trim()) return 'Escreva o texto do aviso.';
    if (texto.length > MAX_TEXTO_AVISO) {
      return `O texto do aviso vai até ${MAX_TEXTO_AVISO} caracteres.`;
    }
    if (!sistema.trim()) return 'Escolha um quadro antes: o modelo é por sistema.';
    return null;
  }, [nome, texto, sistema]);

  /** Mexer no texto ou no canal de modelo aprovado derruba a aprovação. */
  const vaiDerrubarAprovacao =
    !!editando?.aprovado_em && (editando.texto !== texto || editando.canal !== canal);

  async function confirmar() {
    if (impedimento) return;
    const rascunho: RascunhoModeloAviso = {
      ...(editando ? { id: editando.id } : {}),
      sistema,
      nome: nome.trim(),
      canal,
      texto: texto.trim(),
    };
    const r = await salvar(rascunho);
    if (r.ok) { setCriando(false); setEditando(null); }
  }

  return (
    <Dialog open={aberto} onOpenChange={(o) => { if (!o) onFechar(); }}>
      <DialogContent className="max-h-[85vh] overflow-auto sm:max-w-2xl" data-testid="modelos-aviso">
        <DialogTitle>Modelos de aviso</DialogTitle>
        <DialogDescription>
          O robô não escreve o aviso: ele manda um modelo aprovado. Só modelo aprovado e ligado
          pode ser escolhido na ação “avisar”.
        </DialogDescription>

        {ultimoErro && <p role="alert" className="text-sm text-destructive">{ultimoErro}</p>}
        {aprovacaoCaiu && (
          <p role="status" className="text-sm text-amber-600">
            O texto mudou, então a aprovação caiu. Os robôs que usam este modelo param de avisar
            até o dono aprovar de novo.
          </p>
        )}

        {carregando && <p className="text-sm text-muted-foreground">Carregando modelos…</p>}
        {erro && (
          <p role="alert" className="text-sm text-destructive">
            Não foi possível carregar os modelos de aviso.
          </p>
        )}

        {!carregando && !erro && (
          modelos.length === 0 ? (
            <div className="rounded-md border border-dashed p-6 text-center">
              <p className="text-sm font-medium">Nenhum modelo de aviso cadastrado.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Enquanto não houver modelo aprovado, a ação “avisar” do robô fica indisponível:
                o robô move, atribui e comenta, mas não avisa ninguém.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {modelos.map((m) => (
                <li key={m.id} className="flex flex-col gap-1 rounded-md border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-medium">
                        <span className="truncate">{m.nome}</span>
                        <span className="rounded bg-muted px-1.5 py-0.5 text-2xs uppercase text-muted-foreground">
                          {situacaoDoModelo(m)}
                        </span>
                      </p>
                      <p className="text-sm text-muted-foreground">{ROTULO_CANAL[m.canal]}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-1">
                      {podeConfigurar && (
                        <>
                          <Button variant="outline" size="sm"
                                  onClick={() => { setCriando(false); setEditando(m); }}>
                            Alterar
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => void ligar(m.id, !m.ativo)}>
                            {m.ativo ? 'Desligar' : 'Ligar'}
                          </Button>
                        </>
                      )}
                      {podeAprovar && (
                        <Button variant="ghost" size="sm"
                                onClick={() => void aprovar(m.id, !m.aprovado_em)}>
                          {m.aprovado_em ? 'Tirar aprovação' : 'Aprovar'}
                        </Button>
                      )}
                    </div>
                  </div>
                  <p className="whitespace-pre-wrap rounded bg-muted/40 p-2 text-sm">{m.texto}</p>
                  {!m.aprovado_em && !podeAprovar && (
                    <p className="text-xs text-muted-foreground">
                      Quem aprova texto de aviso é o dono: este modelo ainda não pode ser usado.
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )
        )}

        {podeConfigurar && !noFormulario && (
          <Button className="self-start" onClick={() => { setEditando(null); setCriando(true); }}>
            Novo modelo
          </Button>
        )}

        {noFormulario && (
          <div className="flex flex-col gap-3 rounded border p-3" data-testid="modelo-aviso-form">
            <p className="text-sm font-medium">{editando ? 'Alterar modelo' : 'Novo modelo'}</p>

            <div className="flex flex-col gap-1">
              <Label htmlFor="aviso-nome">Nome do modelo</Label>
              <Input id="aviso-nome" value={nome} onChange={(e) => setNome(e.target.value)}
                     placeholder="Cobrança de tarefa parada" />
            </div>

            <div className="flex flex-col gap-1">
              <Label htmlFor="aviso-canal">Por onde vai</Label>
              <select id="aviso-canal" className="rounded border bg-background px-2 py-2"
                      value={canal} onChange={(e) => setCanal(e.target.value as CanalAviso)}>
                {CANAIS_AVISO.map((c) => <option key={c} value={c}>{ROTULO_CANAL[c]}</option>)}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <Label htmlFor="aviso-texto">Texto</Label>
              <Textarea id="aviso-texto" rows={4} value={texto}
                        onChange={(e) => setTexto(e.target.value)}
                        placeholder="A tarefa {titulo} está parada desde {prazo}." />
              <p className="text-xs text-muted-foreground">
                {texto.length}/{MAX_TEXTO_AVISO} · entre chaves, o campo da tarefa entra no lugar:
                {' '}<code>{'{titulo}'}</code>, <code>{'{prazo}'}</code>, <code>{'{status}'}</code>.
              </p>
            </div>

            {vaiDerrubarAprovacao && (
              <p role="status" className="text-sm text-amber-600">
                Este modelo está aprovado. Salvar com o texto ou o canal trocado derruba a
                aprovação, e os robôs que o usam param de avisar até o dono aprovar de novo.
              </p>
            )}

            {impedimento && <p role="alert" className="text-sm text-destructive">{impedimento}</p>}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost"
                      onClick={() => { setCriando(false); setEditando(null); }}>
                Cancelar
              </Button>
              <Button type="button" disabled={!!impedimento || salvando}
                      onClick={() => void confirmar()}>
                {salvando ? 'Salvando…' : editando ? 'Salvar alterações' : 'Criar modelo'}
              </Button>
            </div>
          </div>
        )}

        {!podeConfigurar && !carregando && (
          <p className="text-sm text-muted-foreground">
            Você não configura os modelos de aviso: esta lista é só leitura.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
