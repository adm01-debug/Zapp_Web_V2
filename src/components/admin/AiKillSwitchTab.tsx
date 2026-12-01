import { useState, type ReactNode } from 'react';
import { AlertCircle, Loader2, Power, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useAiKillSwitch, PREFIXO_CAPACIDADE, PREFIXO_PROVEDOR, type ChaveIa } from '@/hooks/admin/useAiKillSwitch';

const formatadorDataHora = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

// Nomes legíveis das chaves do servidor (`_shared/ai-feature-flags.ts`). Chave fora
// da lista aparece pelo próprio nome técnico — nenhuma linha some da tela.
const NOME_CAPACIDADE: Record<string, string> = {
  suggest_reply: 'Sugestão de resposta',
  enhance_message: 'Melhorar mensagem',
  summary: 'Resumo de conversa',
  conversation_analysis: 'Análise de conversa',
  auto_tag: 'Etiquetas automáticas',
  churn: 'Risco de cancelamento (churn)',
  classify_tickets: 'Classificação de tickets',
  transcribe_audio: 'Transcrição de áudio',
  voice: 'Voz e áudio (ElevenLabs)',
  chatbot_l1: 'Robô de atendimento (nível 1)',
  copilot_live: 'Copiloto de vendas ao vivo',
};

const NOME_PROVEDOR: Record<string, string> = {
  openai: 'OpenAI e compatíveis (DeepSeek)',
  gemini: 'Google Gemini',
  lovable_ai: 'Lovable AI',
  custom_webhook: 'Webhook próprio',
  custom_agent: 'Agente próprio',
  elevenlabs: 'ElevenLabs',
};

interface Alvo {
  key: string;
  nome: string;
  /** Estado atual (true = ligado/ativo). */
  ligado: boolean;
}

interface Usuario {
  user_id: string;
  name: string;
}

function autoria(chave: ChaveIa | null, usuarios: ReadonlyArray<Usuario>, semLinha: string): string {
  if (!chave) return semLinha;
  if (!chave.updated_by) return 'Valor padrão (sem alteração registrada)';
  const nome = usuarios.find((u) => u.user_id === chave.updated_by)?.name ?? 'usuário não encontrado';
  const data = chave.updated_at ? new Date(chave.updated_at) : null;
  const quando = data && !Number.isNaN(data.getTime()) ? ` em ${formatadorDataHora.format(data)}` : '';
  return `Alterado por ${nome}${quando}`;
}

function LinhaChave({
  alvo, detalhe, autoriaTexto, desabilitado, emAlteracao, rotulos, onAlternar,
}: {
  alvo: Alvo;
  detalhe?: string | null;
  autoriaTexto: string;
  desabilitado: boolean;
  emAlteracao: boolean;
  rotulos: { ligado: string; desligado: string };
  onAlternar: (alvo: Alvo) => void;
}) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="font-medium break-words">{alvo.nome}</p>
        {detalhe && <p className="text-xs text-muted-foreground break-words">{detalhe}</p>}
        <p className="text-xs text-muted-foreground">{autoriaTexto}</p>
      </div>
      <div className="flex items-center gap-3">
        <Badge variant={alvo.ligado ? 'success' : 'warning'}>{alvo.ligado ? rotulos.ligado : rotulos.desligado}</Badge>
        <Switch
          checked={alvo.ligado}
          disabled={desabilitado}
          aria-label={alvo.ligado ? `Desligar ${alvo.nome}` : `Ligar ${alvo.nome}`}
          onCheckedChange={() => onAlternar(alvo)}
        />
        {emAlteracao && <span className="sr-only" role="status">Alterando {alvo.nome}…</span>}
      </div>
    </li>
  );
}

function Secao({ titulo, descricao, vazio, children }: { titulo: string; descricao: string; vazio: string | null; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="space-y-1">
      <h3 className="text-sm font-semibold">{titulo}</h3>
      <p className="text-xs text-muted-foreground">{descricao}</p>
      {vazio ? <p className="py-4 text-sm text-muted-foreground">{vazio}</p> : <ul className="divide-y divide-border">{children}</ul>}
    </section>
  );
}

export function AiKillSwitchTab({ users }: { users: ReadonlyArray<Usuario> }) {
  const { capacidades, provedores, conexoes, carregando, erro, alterando, recarregar, alternar } = useAiKillSwitch();
  const [confirmacao, setConfirmacao] = useState<Alvo | null>(null);

  const confirmar = async () => {
    const alvo = confirmacao;
    if (!alvo) return;
    setConfirmacao(null);
    await alternar(alvo.key, !alvo.ligado);
  };

  if (carregando) {
    return (
      <div role="status" aria-live="polite" className="flex flex-col items-center justify-center gap-3 py-12 text-muted-foreground">
        <Loader2 className="w-8 h-8 animate-spin" aria-hidden="true" />
        <p>Carregando chaves de IA…</p>
      </div>
    );
  }

  if (erro) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
          <AlertCircle className="w-8 h-8 text-destructive" aria-hidden="true" />
          <p role="alert" className="text-foreground">{erro}</p>
          <Button variant="outline" onClick={() => void recarregar()}>
            <RefreshCw className="w-4 h-4 mr-2" aria-hidden="true" /> Tentar de novo
          </Button>
        </CardContent>
      </Card>
    );
  }

  const ocupado = alterando !== null;
  const linhaFlag = (chave: ChaveIa, prefixo: string, nomes: Record<string, string>) => {
    const { key: nomeChave } = chave;
    const sufixo = nomeChave.slice(prefixo.length);
    const alvo: Alvo = { key: nomeChave, nome: nomes[sufixo] ?? sufixo, ligado: chave.enabled };
    return (
      <LinhaChave
        key={chave.key}
        alvo={alvo}
        detalhe={chave.key}
        autoriaTexto={autoria(chave, users, '')}
        desabilitado={ocupado}
        emAlteracao={alterando === nomeChave}
        rotulos={{ ligado: 'Ligada', desligado: 'Desligada' }}
        onAlternar={setConfirmacao}
      />
    );
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <div className="min-w-0">
          <CardTitle className="flex items-center gap-2 text-base">
            <Power className="w-5 h-5 text-primary" aria-hidden="true" /> Desligar IA
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Chaves lidas pelo servidor a cada requisição: desligar aqui para a IA na hora, sem deploy, inclusive para quem chama as funções direto.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void recarregar()} disabled={ocupado}>
          <RefreshCw className="w-4 h-4 mr-2" aria-hidden="true" /> Atualizar
        </Button>
      </CardHeader>
      <CardContent className="space-y-6">
        <Secao
          titulo="Capacidades"
          descricao="Cada função de IA do produto. Desligada, a função recusa o pedido antes de gastar com o provedor."
          vazio={capacidades.length === 0 ? 'Nenhuma chave de capacidade cadastrada.' : null}
        >
          {capacidades.map((c) => linhaFlag(c, PREFIXO_CAPACIDADE, NOME_CAPACIDADE))}
        </Secao>
        <Secao
          titulo="Provedores"
          descricao="Infraestrutura paga. Desligar um provedor não desliga as capacidades que usam outro."
          vazio={provedores.length === 0 ? 'Nenhuma chave de provedor cadastrada.' : null}
        >
          {provedores.map((p) => linhaFlag(p, PREFIXO_PROVEDOR, NOME_PROVEDOR))}
        </Secao>
        <Secao
          titulo="Robô por conexão"
          descricao="Pausa o robô automático de uma conexão sem afetar as outras. Só tem efeito quando a capacidade do robô de atendimento está ligada."
          vazio={conexoes.length === 0 ? 'Nenhuma conexão de WhatsApp cadastrada.' : null}
        >
          {conexoes.map(({ id, name, key: nomeChave, ativo, chave }) => (
            <LinhaChave
              key={id}
              alvo={{ key: nomeChave, nome: name, ligado: ativo }}
              autoriaTexto={autoria(chave, users, 'Sem pausa registrada')}
              desabilitado={ocupado}
              emAlteracao={alterando === nomeChave}
              rotulos={{ ligado: 'Ativo', desligado: 'Pausado' }}
              onAlternar={setConfirmacao}
            />
          ))}
        </Secao>
      </CardContent>

      <AlertDialog open={confirmacao !== null} onOpenChange={(aberto) => { if (!aberto) setConfirmacao(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmacao?.ligado ? `Desligar ${confirmacao?.nome}` : `Ligar ${confirmacao?.nome}`}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmacao?.ligado
                ? 'A IA deixa de responder por esta chave já na próxima requisição, até ser religada.'
                : 'A IA volta a funcionar por esta chave já na próxima requisição, com o custo do provedor.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmar()}>
              {confirmacao?.ligado ? 'Desligar' : 'Ligar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
