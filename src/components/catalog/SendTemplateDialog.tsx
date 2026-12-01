import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useConnectionOptions } from '@/hooks/connections/useConnectionOptions';
import { useEvolutionApi } from '@/hooks/integrations/useEvolutionApi';
import type { WhatsAppTemplate } from '@/hooks/integrations/useWhatsAppTemplates';
import { montarTemplateEvolution } from './sendTemplatePayload';
import { isEvolutionNotSupported, mensagemNaoSuportado } from '@/lib/evolutionNotSupported';
import { markUnsupported } from '@/hooks/evolution/useUnsupportedActions';
import { sortTemplateVariables } from '@/hooks/integrations/useWhatsAppTemplates';

/**
 * Envio de um template pelo `send-template` da Edge (Evolution v2,
 * `/message/sendTemplate`). O wrapper `sendTemplateMessage` existia em
 * `useEvolutionMessaging`, mas nenhuma tela o chamava — e o #2054 apagou a
 * rota por isso. Esta é a porta de entrada que faltava, na lista de templates.
 *
 * Só funciona com template APROVADO pela Meta numa conexão WhatsApp Business
 * (Cloud API). Na Evolution GO a rota não existe: a Edge responde
 * `notSupported` e vira um aviso em português (nunca sucesso); o diálogo
 * fecha e o botão Enviar da lista some (`useUnsupportedActions`). O gate da
 * Edge confere se o número é um contato visível para quem envia.
 */

export function SendTemplateDialog({ template, onOpenChange }: {
  template: WhatsAppTemplate | null;
  onOpenChange: (open: boolean) => void;
}) {
  if (!template) return null;
  // `key`: trocar de template remonta o formulário (estado inicial limpo, sem efeito de reset).
  return <SendTemplateForm key={template.id} template={template} onOpenChange={onOpenChange} />;
}

function SendTemplateForm({ template, onOpenChange }: {
  template: WhatsAppTemplate;
  onOpenChange: (open: boolean) => void;
}) {
  const { sendTemplateMessage } = useEvolutionApi();
  // Só conexões conectadas: enviar por uma desconectada sempre falha.
  const { data: conexoes = [], isError: conexoesFalharam, isLoading: conexoesCarregando } = useConnectionOptions(true, { onlyConnected: true });
  const variaveis = sortTemplateVariables(template.variables ?? []);
  const [conexao, setConexao] = useState(template.whatsapp_connection_id ?? '');
  const conexaoValida = conexoes.some((c) => c.id === conexao) ? conexao : '';
  const [numero, setNumero] = useState('');
  const [valores, setValores] = useState<string[]>(() => variaveis.map(() => ''));
  const [enviando, setEnviando] = useState(false);

  const instancia = conexoes.find((c) => c.id === conexaoValida)?.instance_id ?? '';
  const numeroLimpo = numero.replace(/\D/g, '');

  const enviar = async () => {
    if (!instancia) { toast.error('Escolha a conexão.'); return; }
    if (numeroLimpo.length < 10) { toast.error('Informe o número com DDD (só dígitos).'); return; }
    if (valores.some((v) => !v.trim())) { toast.error('Preencha todas as variáveis do template.'); return; }
    setEnviando(true);
    try {
      await sendTemplateMessage(instancia, numeroLimpo, montarTemplateEvolution(template, valores.map((v) => v.trim())));
      toast.success('Template enviado');
      onOpenChange(false);
    } catch (err) {
      if (isEvolutionNotSupported(err)) {
        markUnsupported('send-template');
        toast.warning(mensagemNaoSuportado('O envio de template'));
        onOpenChange(false);
        return;
      }
      toast.error(err instanceof Error && err.message ? err.message : 'Não foi possível enviar o template');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Enviar template — {template.name}</DialogTitle>
          <DialogDescription>
            Precisa ser um template aprovado pela Meta numa conexão WhatsApp Business. O &quot;Aprovado&quot; desta lista
            é do cadastro local: se a Meta não tiver aprovado, o envio é recusado.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div>
            <Label htmlFor="template-conexao">Conexão</Label>
            <Select value={conexaoValida} onValueChange={setConexao} disabled={conexoesFalharam || conexoes.length === 0}>
              <SelectTrigger id="template-conexao" aria-label="Conexão"><SelectValue placeholder="Escolha a conexão" /></SelectTrigger>
              <SelectContent>
                {conexoes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {conexoesFalharam && (
              <p role="alert" data-testid="template-conexoes-erro" className="mt-1 text-xs text-destructive">
                Não foi possível carregar as conexões. Feche e tente de novo.
              </p>
            )}
            {!conexoesFalharam && !conexoesCarregando && conexoes.length === 0 && (
              <p data-testid="template-conexoes-vazio" className="mt-1 text-xs text-muted-foreground">
                Nenhuma conexão do WhatsApp conectada no momento.
              </p>
            )}
          </div>
          <div>
            <Label htmlFor="template-numero">Número do contato</Label>
            <Input id="template-numero" inputMode="tel" value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="5511999999999" />
          </div>
          {variaveis.map((v, i) => (
            <div key={`${v}-${i}`}>
              <Label htmlFor={`template-var-${i}`}>Variável {v}</Label>
              <Input id={`template-var-${i}`} value={valores[i] ?? ''}
                onChange={(e) => setValores((atual) => atual.map((x, j) => (j === i ? e.target.value : x)))} />
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={() => { void enviar(); }} disabled={enviando}>
            {enviando && <Loader2 className="w-4 h-4 mr-2 motion-safe:animate-spin" />}Enviar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
