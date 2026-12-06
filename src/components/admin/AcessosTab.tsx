/**
 * Aba "Acessos" do Admin — tentativas de login e desbloqueio.
 *
 * Fecha a lacuna de UI de `public.login_attempts` + `public.admin_unlock_login`: existiam no
 * banco e nenhuma tela as usava, então liberar um atendente travado dependia de SQL.
 *
 * O botão só aparece para admin, porque só admin passa pela RPC (`admin_required`, 42501) — e
 * ele APAGA o registro de tentativas daquele e-mail, por isso a confirmação diz isso com todas
 * as letras antes de agir.
 */
import { useState } from 'react';
import { AlertCircle, KeyRound, Loader2, RefreshCw, ShieldCheck, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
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
import { estaBloqueado, useBloqueiosDeLogin, type TentativaDeLogin } from './useBloqueiosDeLogin';

// `pt-BR` com formatador único: o banco grava em ISO/UTC e o navegador converte para o fuso
// de quem está olhando.
const formatadorDataHora = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function formatarQuando(iso: string | null): string {
  if (!iso) return '—';
  const data = new Date(iso);
  return Number.isNaN(data.getTime()) ? 'Data indisponível' : formatadorDataHora.format(data);
}

export interface AcessosTabProps {
  /** Só admin vê o botão: a RPC recusa quem não é (42501). */
  isAdmin: boolean;
}

export function AcessosTab({ isAdmin }: AcessosTabProps) {
  const { tentativas, carregando, erro, desbloqueando, recarregar, desbloquear } = useBloqueiosDeLogin();
  const [aConfirmar, setAConfirmar] = useState<TentativaDeLogin | null>(null);

  const bloqueados = tentativas.filter((t) => estaBloqueado(t)).length;

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="text-lg">Tentativas de login e bloqueios</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            {bloqueados > 0
              ? `${bloqueados} acesso(s) bloqueado(s) agora.`
              : 'Nenhum acesso bloqueado agora.'}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void recarregar()} disabled={carregando}>
          <RefreshCw className={carregando ? 'mr-2 h-4 w-4 motion-safe:animate-spin' : 'mr-2 h-4 w-4'} />
          Atualizar
        </Button>
      </CardHeader>
      <CardContent>
        {erro ? (
          <div className="flex flex-col items-center gap-3 py-10 text-center" data-testid="acessos-erro">
            <AlertCircle aria-hidden="true" className="h-8 w-8 text-destructive" />
            <p role="alert" className="text-muted-foreground">{erro}</p>
            <Button variant="outline" onClick={() => void recarregar()}>Tentar novamente</Button>
          </div>
        ) : carregando ? (
          <div className="flex justify-center py-10" data-testid="acessos-carregando">
            <Loader2 aria-hidden="true" className="h-8 w-8 text-muted-foreground motion-safe:animate-spin" />
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>E-mail</TableHead>
                <TableHead>Tentativas</TableHead>
                <TableHead>Última tentativa</TableHead>
                <TableHead>Origem (IP)</TableHead>
                <TableHead>Situação</TableHead>
                {isAdmin && <TableHead className="text-right">Ação</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {tentativas.length === 0 && (
                <TableRow>
                  <TableCell colSpan={isAdmin ? 6 : 5} className="py-8 text-center text-muted-foreground">
                    Nenhuma tentativa de login registrada.
                  </TableCell>
                </TableRow>
              )}
              {tentativas.map((tentativa) => {
                const bloqueado = estaBloqueado(tentativa);
                return (
                  <TableRow key={tentativa.id}>
                    <TableCell className="font-medium break-all">{tentativa.email}</TableCell>
                    <TableCell>{tentativa.attempt_count}</TableCell>
                    <TableCell>{formatarQuando(tentativa.last_attempt_at)}</TableCell>
                    <TableCell className="break-all">{tentativa.ip_address ?? '—'}</TableCell>
                    <TableCell>
                      {bloqueado ? (
                        <Badge variant="destructive" className="gap-1">
                          <ShieldAlert aria-hidden="true" className="h-3 w-3" />
                          Bloqueado até {formatarQuando(tentativa.locked_until)}
                        </Badge>
                      ) : (
                        <Badge variant="subtle" className="gap-1">
                          <ShieldCheck aria-hidden="true" className="h-3 w-3" />
                          Livre
                        </Badge>
                      )}
                    </TableCell>
                    {isAdmin && (
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={desbloqueando === tentativa.email}
                          onClick={() => setAConfirmar(tentativa)}
                          aria-label={`Desbloquear acesso de ${tentativa.email}`}
                        >
                          {desbloqueando === tentativa.email ? (
                            <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 motion-safe:animate-spin" />
                          ) : (
                            <KeyRound aria-hidden="true" className="mr-2 h-4 w-4" />
                          )}
                          Desbloquear
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <AlertDialog open={aConfirmar !== null} onOpenChange={(aberto) => !aberto && setAConfirmar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desbloquear este acesso?</AlertDialogTitle>
            <AlertDialogDescription>
              {aConfirmar
                ? `O contador de tentativas de ${aConfirmar.email} será apagado e a pessoa poderá entrar na hora. A ação fica registrada na auditoria.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const alvo = aConfirmar;
                setAConfirmar(null);
                if (alvo) void desbloquear(alvo.email);
              }}
            >
              Desbloquear
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
