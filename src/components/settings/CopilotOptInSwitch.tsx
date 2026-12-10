import { AlertCircle, Radar } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useCopilotSellerSettings } from '@/hooks/copilot/useCopilotSellerSettings';

/**
 * CV-116 — Opt-in pessoal ao Copiloto RADAR. Aplica na hora (não depende do botão
 * "Salvar perfil"): desligado, o motor deixa de analisar os contatos do vendedor e a
 * Inbox esconde o painel RADAR.
 */
export function CopilotOptInSwitch() {
  const { optedIn, isLoading, isError, isSaving, setOptedIn } = useCopilotSellerSettings();

  return (
    <div className="space-y-2" data-testid="copilot-optin">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <Label htmlFor="copilot-optin-switch" className="flex items-center gap-2">
            <Radar className="w-4 h-4 text-primary" />
            Usar o copiloto RADAR
          </Label>
          <p className="text-sm text-muted-foreground">
            Análise em tempo real das conversas dos seus contatos, com sugestões de resposta e próximo passo.
            Desligado, nenhuma análise é gerada para os seus contatos e o painel some da Inbox.
          </p>
        </div>
        <Switch
          id="copilot-optin-switch"
          checked={optedIn}
          disabled={isLoading || isSaving || isError}
          onCheckedChange={(valor) => setOptedIn(valor)}
          aria-label="Usar o copiloto RADAR"
        />
      </div>
      {isError && (
        <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
          <AlertCircle className="w-4 h-4" /> Não foi possível carregar sua preferência do copiloto.
        </p>
      )}
    </div>
  );
}
