import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { parseEdgeError } from '@/lib/invokeEdge';
import { Loader2, RefreshCw, Users, Briefcase, Phone } from 'lucide-react';
import { useBitrixApi } from '@/hooks/integrations/useBitrixApi';

const FALHA_CONEXAO = 'Falha na conexão com Bitrix24';

/**
 * A URL do webhook do Bitrix24 é o segredo `BITRIX_WEBHOOK_URL` da edge
 * `bitrix-api`: a tela não grava configuração. Antes ela pedia URL e domínio que
 * ficavam só no estado local e eram ignorados, e o teste validava o segredo do
 * servidor — o admin achava que tinha configurado e não tinha.
 */
function mensagemDeFalha(message: string): string {
  if (message === 'Forbidden') return 'Apenas administradores ou supervisores podem testar a conexão.';
  if (message === 'Unauthorized') return 'Sessão expirada. Entre de novo para testar a conexão.';
  return message;
}

export function BitrixIntegrationView() {
  const [testing, setTesting] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'connected' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { syncContactsFromBitrix, loading: syncLoading } = useBitrixApi();

  const falhar = (message: string) => {
    const texto = mensagemDeFalha(message);
    setConnectionStatus('error');
    setErrorMessage(texto);
    toast.error(texto);
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setConnectionStatus('idle');
    setErrorMessage(null);

    try {
      const { data, error } = await supabase.functions.invoke('bitrix-api', {
        body: { action: 'list', entityType: 'lead', filters: { LIMIT: 1 } }
      });

      // Com status não-2xx o SDK devolve data=null e uma mensagem genérica: o texto
      // da edge (ex.: segredo não configurado) só vem lendo o corpo do erro.
      if (error) {
        const parsed = await parseEdgeError(error, FALHA_CONEXAO);
        falhar(parsed.message || FALHA_CONEXAO);
      } else if (data?.error) {
        falhar(typeof data.error === 'string' ? data.error : FALHA_CONEXAO);
      } else {
        setConnectionStatus('connected');
        toast.success('Conexão com Bitrix24 estabelecida!');
      }
    } catch {
      falhar('Erro ao testar conexão');
    } finally {
      setTesting(false);
    }
  };

  const handleSyncContacts = async () => {
    const result = await syncContactsFromBitrix();
    if (!result) {
      toast.error('Erro ao sincronizar contatos');
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h2 className="font-display text-xl font-bold text-foreground flex items-center gap-2">
          Bitrix24
          {connectionStatus === 'connected' && <Badge variant="default" className="bg-success">Conectado</Badge>}
          {connectionStatus === 'error' && <Badge variant="destructive">Erro</Badge>}
        </h2>
        <p className="text-muted-foreground text-sm mt-1">
          Integração com CRM Bitrix24 para sincronização de leads, contatos, negócios e telefonia.
        </p>
      </div>

      {/* Configuração */}
      <Card className="border-secondary/30">
        <CardHeader>
          <CardTitle className="text-base">Configuração no servidor</CardTitle>
          <CardDescription className="text-xs">
            A URL do webhook do Bitrix24 fica guardada com segurança no servidor e é cadastrada pelo administrador do sistema. O botão abaixo verifica essa configuração.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button onClick={handleTestConnection} disabled={testing}>
            {testing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
            Testar Conexão
          </Button>
          {errorMessage && (
            <p role="alert" className="text-sm text-destructive">{errorMessage}</p>
          )}
        </CardContent>
      </Card>

      {/* Funcionalidades */}
      <Card className="border-secondary/30">
        <CardHeader>
          <CardTitle className="text-base">Funcionalidades Disponíveis</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/30">
              <Users className="w-5 h-5 text-primary mt-0.5" />
              <div>
                <p className="text-sm font-medium">CRM</p>
                <p className="text-xs text-muted-foreground">Leads, contatos e negócios</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/30">
              <Phone className="w-5 h-5 text-primary mt-0.5" />
              <div>
                <p className="text-sm font-medium">Telefonia</p>
                <p className="text-xs text-muted-foreground">Registro e gravação de chamadas</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 rounded-lg bg-muted/30">
              <Briefcase className="w-5 h-5 text-primary mt-0.5" />
              <div>
                <p className="text-sm font-medium">Importar contatos</p>
                <p className="text-xs text-muted-foreground">Importar contatos do Bitrix24</p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Ações rápidas */}
      <Card className="border-secondary/30">
        <CardHeader>
          <CardTitle className="text-base">Ações Rápidas</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Button variant="outline" className="w-full justify-start" onClick={handleSyncContacts} disabled={syncLoading}>
            {syncLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RefreshCw className="w-4 h-4 mr-2" />}
            Sincronizar Contatos do Bitrix24
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
