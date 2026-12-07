// TalkXOptoutKeywordsCard.tsx — painel "Palavras de saída" das Configurações do Talk X.
//
// Liga a tabela `talkx_optout_keywords` à tela: antes dela o dono só via a CONTAGEM no
// checklist do Talk X ("10 palavras-chave") e não tinha como saber quais eram, corrigir
// uma errada nem desligar outra. Quem compara a mensagem recebida é o webhook do WhatsApp
// (regra autoritativa em `public.talkx_match_optout`).
//
// Leitura: admin/supervisor. Escrita: só admin (policy `talkx_optout_keywords_admin_write`).
// Supervisor que tentar salvar recebe a recusa do banco traduzida pelo helper de RLS.
// A regra dos estados fica em ./talkxOptoutKeywords.ts (o lint só admite componente em .tsx).

import { useState } from 'react';
import { LogOut, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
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
import { AlertCard, KpiCardSkeleton, RailCard } from '../talkxShared';
import { TalkXQueryBoundary } from '../kit/states';
import { describeAccessError, isAccessDeniedError } from '@/lib/rlsError';
import {
  useTalkXOptoutKeywords,
  useTalkXOptoutKeywordMutations,
  normalizarPalavra,
  type TalkXOptoutKeyword,
  type TalkXOptoutMatchMode,
} from '@/hooks/integrations/useTalkXOptoutKeywords';
import { ROTULO_MODO, resumirPalavrasSaida } from './talkxOptoutKeywords';

/**
 * Mensagem de erro da tela. Recusa de acesso vira o texto fixo do helper (sem nome de
 * tabela nem de policy); o resto vira um texto genérico — o erro cru do PostgREST não vai
 * para a tela.
 */
function mensagemDeErro(error: unknown): string {
  if (isAccessDeniedError(error)) return describeAccessError(error);
  if (error instanceof Error && error.message === 'palavra_vazia') return 'Escreva a palavra antes de adicionar.';
  if (error instanceof Error && error.message.includes('duplicate key')) return 'Essa palavra já está na lista.';
  return 'Não foi possível salvar a palavra de saída. Tente novamente.';
}

export function TalkXOptoutKeywordsCard() {
  const { data, isLoading, error, refetch } = useTalkXOptoutKeywords();
  const { adicionar, alterar, excluir } = useTalkXOptoutKeywordMutations();
  const [nova, setNova] = useState('');
  const [modoNovo, setModoNovo] = useState<TalkXOptoutMatchMode>('contains');
  const [paraExcluir, setParaExcluir] = useState<TalkXOptoutKeyword | null>(null);

  const palavras = data ?? [];
  const resumo = resumirPalavrasSaida(palavras);
  const salvando = adicionar.isPending || alterar.isPending || excluir.isPending;

  const falhar = (erro: unknown) => toast.error(mensagemDeErro(erro));

  function enviarNova() {
    const palavra = normalizarPalavra(nova);
    if (palavra === '') {
      toast.error('Escreva a palavra antes de adicionar.');
      return;
    }
    adicionar.mutate(
      { keyword: palavra, matchMode: modoNovo },
      {
        onSuccess: () => {
          setNova('');
          toast.success(`"${palavra}" passa a encerrar o envio para quem escrever.`);
        },
        onError: falhar,
      },
    );
  }

  return (
    <RailCard
      icon={LogOut}
      color="red"
      title="Palavras de saída"
      subtitle="O que o contato escreve para parar de receber campanhas. O WhatsApp compara a mensagem recebida com esta lista."
    >
      <TalkXQueryBoundary
        query={{ isLoading, isError: !!error, error: (error as Error) ?? null }}
        entity="as palavras de saída"
        onRetry={() => refetch()}
        skeleton={<div className="space-y-2"><KpiCardSkeleton /><KpiCardSkeleton /></div>}
        /* `isEmpty` é sempre falso: lista vazia NÃO é "nada a mostrar", é o diagnóstico de
           que ninguém consegue sair por mensagem — e quem diz isso é o aviso abaixo. */
        isEmpty={false}
        empty={<></>}
      >
        <div className="space-y-3" data-talkx-optout={resumo.nenhumaAtiva ? 'nenhuma' : resumo.todasExatas ? 'todas-exatas' : 'ok'}>
          {resumo.nenhumaAtiva && (
            <AlertCard tone="danger">
              Nenhuma palavra ativa: hoje o contato não consegue sair escrevendo. Só a saída pelo
              botão da campanha funciona.
            </AlertCard>
          )}

          {resumo.todasExatas && (
            <AlertCard tone="warning">
              As {resumo.exatasAtivas} palavras ativas exigem a <strong>mensagem exata</strong>: quem
              escreve "quero parar" ou "não quero mais" continua recebendo. Troque para "Palavra na
              frase" as que devem valer dentro de uma frase.
            </AlertCard>
          )}

          <div className="divide-y rounded-lg border">
            {palavras.map((palavra) => (
              <div key={palavra.keyword} className="flex items-center gap-3 px-3 py-2">
                <code className="flex-1 min-w-0 break-words text-xs font-mono text-foreground">
                  {palavra.keyword}
                </code>

                <Select
                  value={palavra.matchMode}
                  disabled={salvando}
                  onValueChange={(valor) =>
                    alterar.mutate(
                      { keyword: palavra.keyword, campos: { match_mode: valor as TalkXOptoutMatchMode } },
                      { onError: falhar },
                    )
                  }
                >
                  <SelectTrigger className="h-7 w-[9.5rem] text-xs" aria-label={`Como comparar "${palavra.keyword}"`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="exact">{ROTULO_MODO.exact}</SelectItem>
                    <SelectItem value="contains">{ROTULO_MODO.contains}</SelectItem>
                  </SelectContent>
                </Select>

                <Switch
                  checked={palavra.active}
                  disabled={salvando}
                  aria-label={palavra.active ? `Desativar "${palavra.keyword}"` : `Ativar "${palavra.keyword}"`}
                  onCheckedChange={(ativo) =>
                    alterar.mutate({ keyword: palavra.keyword, campos: { active: ativo } }, { onError: falhar })
                  }
                />

                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  disabled={salvando}
                  aria-label={`Excluir "${palavra.keyword}"`}
                  onClick={() => setParaExcluir(palavra)}
                >
                  <Trash2 className="w-3 h-3" />
                </Button>
              </div>
            ))}
          </div>

          <div className="flex items-end gap-2">
            <Input
              value={nova}
              disabled={salvando}
              aria-label="Nova palavra de saída"
              placeholder="ex.: quero sair"
              className="h-8 flex-1 text-xs"
              onChange={(e) => setNova(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  enviarNova();
                }
              }}
            />
            <Select value={modoNovo} disabled={salvando} onValueChange={(v) => setModoNovo(v as TalkXOptoutMatchMode)}>
              <SelectTrigger className="h-8 w-[9.5rem] text-xs" aria-label="Como comparar a nova palavra">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="exact">{ROTULO_MODO.exact}</SelectItem>
                <SelectItem value="contains">{ROTULO_MODO.contains}</SelectItem>
              </SelectContent>
            </Select>
            <Button size="sm" className="h-8" disabled={salvando} onClick={enviarNova}>
              <Plus className="w-3 h-3 mr-1" aria-hidden="true" /> Adicionar
            </Button>
          </div>

          <p className="text-2xs text-muted-foreground">
            A comparação ignora maiúsculas e acentos. "Mensagem exata" vale quando a mensagem é só
            aquela palavra; "Palavra na frase" vale quando ela aparece isolada no meio da frase.
          </p>
        </div>
      </TalkXQueryBoundary>

      <AlertDialog open={paraExcluir !== null} onOpenChange={(aberto) => { if (!aberto) setParaExcluir(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir palavra de saída</AlertDialogTitle>
            <AlertDialogDescription>
              {`Quem escrever "${paraExcluir?.keyword ?? ''}" deixa de ser retirado das campanhas. Quem já saiu continua fora.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const alvo = paraExcluir;
                setParaExcluir(null);
                if (!alvo) return;
                excluir.mutate(alvo.keyword, {
                  onSuccess: () => toast.success(`"${alvo.keyword}" removida da lista.`),
                  onError: falhar,
                });
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </RailCard>
  );
}
