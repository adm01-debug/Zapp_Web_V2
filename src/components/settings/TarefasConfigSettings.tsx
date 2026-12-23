/**
 * Painel "Tarefas" em Configurações › Sistema.
 *
 * Problema que ele resolve: o módulo Tarefas nasce fail-closed. Quem pode
 * configurar regra, robô e modelo de aviso é o coordenador do time OU um papel
 * listado em `tarefa_config.papeis_configuram_regra` — e essa lista começa
 * vazia. Sem esta tela, ligar um papel exigia DDL. Aqui o dono liga pela
 * interface, pelas RPCs `tarefas_admin_config_listar` / `..._salvar`.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { ListChecks, Lock, Plus, RefreshCw, Save, ShieldAlert, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  MOTIVOS_CONFIG_TAREFAS,
  useTarefasConfigAdmin,
  type ItemConfigTarefas,
  type MotivoConfigTarefas,
} from '@/hooks/settings/useTarefasConfigAdmin';

/**
 * Espelha a lista branca de `tarefas_admin_config_salvar`. Chave fora daqui o
 * banco recusa com `chave_desconhecida`, então a tela a mostra só para leitura
 * em vez de oferecer um campo que não salvaria.
 */
const CHAVES_EDITAVEIS: Record<string, 'lista' | 'texto' | 'numero'> = {
  papeis_configuram_regra: 'lista',
  papeis_aprovam_aviso: 'lista',
  papel_coordenador: 'texto',
  papel_vago_sla_horas_uteis: 'numero',
  robo_parado_sla_horas_uteis: 'numero',
};

const ROTULOS: Record<string, string> = {
  papeis_configuram_regra: 'Papéis que configuram regras, robôs e avisos',
  papeis_aprovam_aviso: 'Papéis que aprovam modelo de aviso',
  papel_coordenador: 'Papel do coordenador',
  papel_vago_sla_horas_uteis: 'Prazo para cobrir papel vago (horas úteis)',
  robo_parado_sla_horas_uteis: 'Prazo para robô parado (horas úteis)',
};

function traduzir(motivo: string): string {
  return MOTIVOS_CONFIG_TAREFAS[motivo as MotivoConfigTarefas] ?? `O banco recusou: ${motivo}.`;
}

/** Valor do banco → o que o formulário edita (sempre texto ou lista de texto). */
function paraRascunho(item: ItemConfigTarefas): string[] | string {
  const tipo = CHAVES_EDITAVEIS[item.chave];
  if (tipo === 'lista') return Array.isArray(item.valor) ? item.valor.map((v) => String(v)) : [];
  if (item.valor === null || item.valor === undefined) return '';
  return typeof item.valor === 'string' ? item.valor : JSON.stringify(item.valor);
}

/** Rascunho → o jsonb que a RPC valida. `null` = não envia (campo em branco). */
function paraValor(chave: string, rascunho: string[] | string): unknown {
  const tipo = CHAVES_EDITAVEIS[chave];
  if (tipo === 'lista') return Array.isArray(rascunho) ? rascunho : [];
  const texto = typeof rascunho === 'string' ? rascunho.trim() : '';
  if (tipo === 'numero') {
    const numero = Number(texto);
    return texto === '' || !Number.isFinite(numero) ? null : numero;
  }
  return texto === '' ? null : texto;
}

function mesmoValor(a: string[] | string, b: string[] | string): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => v === b[i]);
  return a === b;
}

/** Editor de lista de papéis: chips com remover + campo de adicionar. */
function EditorDeLista({
  chave,
  papeis,
  onChange,
}: {
  chave: string;
  papeis: string[];
  onChange: (papeis: string[]) => void;
}) {
  const [novo, setNovo] = useState('');
  const adicionar = () => {
    const papel = novo.trim();
    if (!papel) return;
    if (papeis.includes(papel)) {
      toast.info(`O papel "${papel}" já está na lista.`);
      setNovo('');
      return;
    }
    onChange([...papeis, papel]);
    setNovo('');
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2" data-testid={`chips-${chave}`}>
        {papeis.length === 0 ? (
          <span className="text-sm text-muted-foreground">
            Lista vazia — hoje só o coordenador do time consegue configurar.
          </span>
        ) : (
          papeis.map((papel) => (
            <Badge key={papel} variant="secondary" className="gap-1 pr-1">
              {papel}
              <button
                type="button"
                aria-label={`Remover ${papel}`}
                className="rounded-sm p-0.5 hover:bg-muted"
                onClick={() => onChange(papeis.filter((p) => p !== papel))}
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </Badge>
          ))
        )}
      </div>
      {/* <form> em vez de onKeyDown: o Enter no campo ja submete, sem tratar
          tecla na mao (e o painel inteiro nao esta dentro de outro form). */}
      <form
        className="flex gap-2"
        onSubmit={(evento) => {
          evento.preventDefault();
          adicionar();
        }}
      >
        <Input
          value={novo}
          onChange={(evento) => setNovo(evento.target.value)}
          placeholder="papel (ex.: coordenador)"
          aria-label={`Novo papel para ${ROTULOS[chave] ?? chave}`}
          className="max-w-xs"
        />
        <Button type="submit" variant="outline" size="sm" className="gap-1">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Adicionar
        </Button>
      </form>
    </div>
  );
}

export function TarefasConfigSettings() {
  const { consulta, salvar } = useTarefasConfigAdmin();
  const itens = useMemo(() => consulta.data?.itens ?? [], [consulta.data]);

  const [rascunho, setRascunho] = useState<Record<string, string[] | string>>({});
  // Sincroniza quando a carga muda de identidade (chaves + carimbos), para um
  // refetch com os mesmos dados não apagar edição ainda não salva.
  const assinatura = itens.map((i) => `${i.chave}:${i.atualizado_em ?? ''}`).join('|');
  const assinaturaRef = useRef<string | null>(null);
  useEffect(() => {
    if (!itens.length || assinaturaRef.current === assinatura) return;
    assinaturaRef.current = assinatura;
    setRascunho(Object.fromEntries(itens.map((item) => [item.chave, paraRascunho(item)])));
  }, [itens, assinatura]);

  const original = useMemo(
    () => Object.fromEntries(itens.map((item) => [item.chave, paraRascunho(item)])),
    [itens],
  );
  const alteradas = Object.keys(CHAVES_EDITAVEIS).filter(
    (chave) => chave in rascunho && chave in original && !mesmoValor(rascunho[chave], original[chave]),
  );

  const enviar = () => {
    const payload = alteradas
      .map((chave) => ({ chave, valor: paraValor(chave, rascunho[chave]) }))
      .filter((item) => item.valor !== null);
    if (payload.length !== alteradas.length) {
      toast.error('Preencha todos os campos alterados antes de salvar.');
      return;
    }
    salvar.mutate(payload, {
      onSuccess: (salvos) => toast.success(`${salvos} ${salvos === 1 ? 'chave salva' : 'chaves salvas'}.`),
      onError: (erro: Error) => toast.error(traduzir(erro.message)),
    });
  };

  if (consulta.isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Módulo Tarefas</CardTitle>
          <CardDescription>Carregando a configuração…</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-2/3" />
        </CardContent>
      </Card>
    );
  }

  if (consulta.isError) {
    return (
      <Alert variant="destructive">
        <ShieldAlert className="h-4 w-4" aria-hidden="true" />
        <AlertTitle>Não deu para ler a configuração</AlertTitle>
        <AlertDescription className="space-y-2">
          <p>{(consulta.error as Error)?.message ?? 'Erro desconhecido.'}</p>
          <Button variant="outline" size="sm" onClick={() => void consulta.refetch()} className="gap-1">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Tentar de novo
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (consulta.data && !consulta.data.ok) {
    return (
      <Alert>
        <Lock className="h-4 w-4" aria-hidden="true" />
        <AlertTitle>Acesso restrito</AlertTitle>
        <AlertDescription>{traduzir(consulta.data.motivo ?? 'sem_permissao')}</AlertDescription>
      </Alert>
    );
  }

  if (itens.length === 0) {
    return (
      <Alert>
        <ListChecks className="h-4 w-4" aria-hidden="true" />
        <AlertTitle>Nenhuma chave de configuração</AlertTitle>
        <AlertDescription>
          A tabela <code>tarefa_config</code> está vazia. Aplique as migrations do módulo Tarefas e recarregue.
        </AlertDescription>
      </Alert>
    );
  }

  const somenteLeitura = itens.filter((item) => !(item.chave in CHAVES_EDITAVEIS));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ListChecks className="h-5 w-5" aria-hidden="true" />
          Módulo Tarefas
        </CardTitle>
        <CardDescription>
          Quem pode criar regra, robô e modelo de aviso, e os prazos que o módulo cobra. Só administrador
          edita; a lista de papéis vazia deixa o poder apenas com o coordenador do time.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {Object.entries(CHAVES_EDITAVEIS).map(([chave, tipo]) => {
          const item = itens.find((i) => i.chave === chave);
          if (!item) return null;
          const valor = rascunho[chave] ?? paraRascunho(item);
          return (
            <div key={chave} className="space-y-2">
              <Label htmlFor={`config-${chave}`}>{ROTULOS[chave] ?? chave}</Label>
              {item.descricao ? (
                <p className="text-xs text-muted-foreground">{item.descricao}</p>
              ) : null}
              {tipo === 'lista' ? (
                <EditorDeLista
                  chave={chave}
                  papeis={Array.isArray(valor) ? valor : []}
                  onChange={(papeis) => setRascunho((atual) => ({ ...atual, [chave]: papeis }))}
                />
              ) : (
                <Input
                  id={`config-${chave}`}
                  type={tipo === 'numero' ? 'number' : 'text'}
                  min={tipo === 'numero' ? 1 : undefined}
                  value={typeof valor === 'string' ? valor : ''}
                  onChange={(evento) => setRascunho((atual) => ({ ...atual, [chave]: evento.target.value }))}
                  className="max-w-xs"
                />
              )}
            </div>
          );
        })}

        {somenteLeitura.length > 0 ? (
          <div className="space-y-2 rounded-md border border-dashed p-3">
            <p className="text-sm font-medium">Outras chaves (só leitura)</p>
            <p className="text-xs text-muted-foreground">
              O banco só aceita editar pela tela as chaves acima; estas exigem migration.
            </p>
            <ul className="space-y-1 text-sm">
              {somenteLeitura.map((item) => (
                <li key={item.chave} className="flex gap-2">
                  <code className="shrink-0">{item.chave}</code>
                  <span className="truncate text-muted-foreground">{JSON.stringify(item.valor)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="flex items-center gap-3">
          <Button onClick={enviar} disabled={alteradas.length === 0 || salvar.isPending} className="gap-1">
            <Save className="h-4 w-4" aria-hidden="true" />
            {salvar.isPending ? 'Salvando…' : 'Salvar alterações'}
          </Button>
          <span className="text-sm text-muted-foreground">
            {alteradas.length === 0
              ? 'Nada alterado.'
              : `${alteradas.length} ${alteradas.length === 1 ? 'chave alterada' : 'chaves alteradas'}.`}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
