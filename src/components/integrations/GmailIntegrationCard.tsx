import { Mail, KeyRound, Loader2, RefreshCw } from 'lucide-react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useGmail, type GmailAccount } from '@/hooks/integrations/useGmail';
import { useUserRole } from '@/hooks/system/useUserRole';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

/**
 * PM-48 / ZAPP-05 ? bloco das contas DESCONECTADAS, so para admin.
 *
 * Antes daqui havia "Apagar dados de e-mail": o RPC `purge_gmail_account_data`
 * apagava conversas, mensagens e anexos de vez (auditoria ZAPP-05). A regra do
 * produto e "nenhuma interacao some", entao o bloco passou a INFORMAR: a conta
 * desconectada fica arquivada e o conteudo continua no banco, sem botao de
 * apagar. O papel e lido AQUI (e nao no cartao) porque este bloco so existe
 * quando ha conta desconectada: assim o cartao continua renderizavel sem os
 * provedores de sessao/permissao (telas de teste que so olham o estado vazio).
 */
function GmailArchivedAccountsSection({ accounts }: { accounts: GmailAccount[] }) {
  const { isAdmin } = useUserRole();

  if (!isAdmin) return null;

  return (
    <div className="border-t border-border/60 px-6 py-3 space-y-2">
      <p className="text-xs text-muted-foreground">
        Contas desconectadas ficam arquivadas: os e-mails ja baixados continuam guardados para consulta e auditoria.
      </p>
      {accounts.map((account) => (
        <div key={account.id} className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium break-all">{account.email_address ?? 'Conta sem endereco'}</span>
          <Badge variant="outline" className="border-status-offline text-status-offline shrink-0">
            Arquivada
          </Badge>
        </div>
      ))}
    </div>
  );
}

export function GmailIntegrationCard() {
  const { accounts = [], activeAccount, accountsLoading, accountsError, refetchAccounts, disconnectGmail, syncInbox, connectGmail, needsReconnect } = useGmail();

  // R2-API-059: a lista de contas vazia so significa "desconectado" quando a
  // consulta terminou bem. Enquanto carrega (ou quando falha) o cartao nao pode
  // afirmar desconexao — o operador reconectaria uma conta que continua viva.
  const checking = Boolean(accountsLoading) && !activeAccount;
  const unavailable = Boolean(accountsError) && !activeAccount;
  const stateLabel = activeAccount ? 'Conectado' : checking ? 'Verificando' : unavailable ? 'Indisponível' : 'Desconectado';
  const description = activeAccount?.email_address
    || (checking ? 'Verificando conta...' : unavailable ? 'Não foi possível verificar a conexão' : 'Não conectado');
  // "Não conectado" fala a mesma língua nas 3 telas (Conexões/Integrações/Omnichannel):
  // badge outline com o par status-offline. `destructive` fica reservado à falha real
  // (consulta indisponível).
  const offline = !activeAccount && !checking && !unavailable;
  const badgeVariant = activeAccount ? 'default' : unavailable ? 'destructive' : offline ? 'outline' : 'secondary';

  // PM-48/ZAPP-05: conta desconectada ainda guarda os e-mails ja baixados.
  // Listamos as contas sem `is_active` para o admin ver que seguem arquivadas.
  const disconnectedAccounts = accounts.filter((account) => !account.is_active);

  return (
    <Card className="border-secondary/30">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-muted">
              <Mail className="w-5 h-5 text-muted-foreground" />
            </div>
            <div>
              <CardTitle className="text-base">Gmail</CardTitle>
              <CardDescription className="text-xs">
                {description}
              </CardDescription>
            </div>
          </div>
          <Badge
            variant={badgeVariant}
            className={offline ? 'border-status-offline text-status-offline' : undefined}
          >
            {stateLabel}
          </Badge>
        </div>
      </CardHeader>
      {activeAccount && (
        <CardContent className="space-y-1 text-xs text-muted-foreground pb-2">
          {/* E46: exibir sync_status e last_error */}
          <div>Status: <span className="font-medium">{activeAccount.sync_status}</span></div>
          <div>Último sync: {activeAccount.last_sync_at ? format(new Date(activeAccount.last_sync_at), 'dd/MM HH:mm', { locale: ptBR }) : '—'}</div>
          {activeAccount.last_error && (
            <div className="text-destructive mt-1 p-2 bg-destructive/10 rounded text-xs">
              Erro: {activeAccount.last_error}
            </div>
          )}
        </CardContent>
      )}
      {!activeAccount && unavailable && (
        <CardContent className="pb-2 text-xs text-destructive">
          A consulta das contas falhou. A conta pode continuar conectada — tente verificar de novo antes de reconectar.
        </CardContent>
      )}
      <CardFooter className="gap-2 pt-0">
        {activeAccount ? (
          <>
            {needsReconnect ? (
              // Conta em reauth_required: sincronizar só devolveria 409 de novo.
              <Button size="sm" variant="outline" disabled={connectGmail.isPending} onClick={() => connectGmail.mutate()}>
                {connectGmail.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <KeyRound className="w-3 h-3 mr-1" />}
                Reconectar
              </Button>
            ) : (
              <Button size="sm" variant="outline" disabled={syncInbox.isPending} onClick={() => syncInbox.mutate({})}>
                {/* E47: spinner durante sync */}
                {syncInbox.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <RefreshCw className="w-3 h-3 mr-1" />}
                Sincronizar
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => disconnectGmail.mutate(activeAccount.id)}>
              Desconectar
            </Button>
          </>
        ) : checking ? (
          <Button size="sm" variant="outline" disabled>
            <Loader2 className="w-3 h-3 animate-spin mr-1" />
            Verificando
          </Button>
        ) : unavailable ? (
          <Button size="sm" variant="outline" onClick={() => { void refetchAccounts?.(); }}>
            <RefreshCw className="w-3 h-3 mr-1" />
            Tentar de novo
          </Button>
        ) : (
          <Button size="sm" onClick={() => connectGmail.mutate()} disabled={connectGmail.isPending}>
            {connectGmail.isPending && <Loader2 className="w-3 h-3 animate-spin mr-1" />}
            Conectar Gmail
          </Button>
        )}
      </CardFooter>
      {/* PM-48/ZAPP-05: conta desconectada fica ARQUIVADA (nada e apagado). */}
      {disconnectedAccounts.length > 0 && <GmailArchivedAccountsSection accounts={disconnectedAccounts} />}
    </Card>
  );
}
