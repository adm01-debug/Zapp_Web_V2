// TalkXHelpContactsCard.tsx — cadastro dos contatos da Ajuda nas Configurações do Talk X (X191).
//
// Grava `support_contact` e `specialist_contact` em `talkx_settings`. A policy de escrita é
// UPDATE de admin/supervisor, então as linhas precisam existir: sem elas o UPDATE não atinge
// nada e a tela diria "salvo" sem salvar. Por isso, sem a linha, o formulário fica desabilitado.

import { useState } from 'react';
import { Headset } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useTalkXSettingUpdate, type SettingRow } from '@/hooks/integrations/useTalkXSettings';
import { describeAccessError, isAccessDeniedError } from '@/lib/rlsError';
import { AlertCard, RailCard } from '../talkxShared';
import {
  HELP_CONTACT_CHANNELS,
  HELP_CONTACT_CHANNEL_LABEL,
  HELP_CONTACT_KEYS,
  hasHelpContactRow,
  helpContactProblem,
  readHelpContact,
  type HelpContactChannel,
  type HelpContactKey,
} from '../help/talkxHelpContacts';

const PLACEHOLDER: Record<HelpContactChannel, string> = {
  whatsapp: '55 11 91234-5678',
  chat_interno: 'Nome da pessoa ou do grupo',
  email: 'suporte@empresa.com.br',
};

function ContactForm({ contactKey, title, settings }: { contactKey: HelpContactKey; title: string; settings: SettingRow[] }) {
  const update = useTalkXSettingUpdate();
  const saved = readHelpContact(settings, contactKey);
  const available = hasHelpContactRow(settings, contactKey);
  const [canal, setCanal] = useState<HelpContactChannel>(saved?.canal ?? 'whatsapp');
  const [destino, setDestino] = useState(saved?.destino ?? '');
  const [horario, setHorario] = useState(saved?.horario ?? '');
  const blocked = !available || update.isPending;

  function gravar(value: object, mensagem: string) {
    update.mutate(
      { key: contactKey, raw: JSON.stringify(value) },
      {
        onSuccess: () => toast.success(mensagem),
        onError: (error) => toast.error(
          isAccessDeniedError(error) ? describeAccessError(error) : 'Não foi possível salvar o contato. Tente novamente.',
        ),
      },
    );
  }

  return (
    <form
      aria-label={title}
      className="space-y-2 rounded-lg border p-3"
      onSubmit={(event) => {
        event.preventDefault();
        const problem = helpContactProblem(canal, destino);
        if (problem) {
          toast.error(problem);
          return;
        }
        gravar({ canal, destino: destino.trim(), horario: horario.trim() }, `${title}: contato salvo.`);
      }}
    >
      <p className="text-xs font-semibold text-foreground">{title}</p>
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor={`${contactKey}-canal`} className="text-2xs">Canal</Label>
          <Select value={canal} onValueChange={(value) => setCanal(value as HelpContactChannel)} disabled={blocked}>
            <SelectTrigger id={`${contactKey}-canal`} aria-label={`Canal: ${title}`} className="h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {HELP_CONTACT_CHANNELS.map((option) => (
                <SelectItem key={option} value={option}>{HELP_CONTACT_CHANNEL_LABEL[option]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${contactKey}-destino`} className="text-2xs">Destino</Label>
          <Input
            id={`${contactKey}-destino`}
            className="h-8 text-xs"
            value={destino}
            placeholder={PLACEHOLDER[canal]}
            disabled={blocked}
            onChange={(event) => setDestino(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`${contactKey}-horario`} className="text-2xs">Horário de atendimento</Label>
          <Input
            id={`${contactKey}-horario`}
            className="h-8 text-xs"
            value={horario}
            placeholder="Seg a sex, 8h às 18h"
            disabled={blocked}
            onChange={(event) => setHorario(event.target.value)}
          />
        </div>
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={blocked}>Salvar</Button>
        {saved && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={blocked}
            onClick={() => {
              setDestino('');
              setHorario('');
              gravar({}, `${title}: contato removido.`);
            }}
          >
            Remover
          </Button>
        )}
      </div>
    </form>
  );
}

export function TalkXHelpContactsCard({ settings }: { settings: SettingRow[] }) {
  const missing = HELP_CONTACT_KEYS.some((key) => !hasHelpContactRow(settings, key));
  return (
    <RailCard
      icon={Headset}
      color="blue"
      title="Contatos da Ajuda"
      subtitle="Para onde levam os botões “Falar com suporte” e “Falar com especialista”."
    >
      {missing && (
        <AlertCard tone="warning">O cadastro de contatos ainda não foi liberado no banco de dados.</AlertCard>
      )}
      <ContactForm contactKey="support_contact" title="Suporte" settings={settings} />
      <ContactForm contactKey="specialist_contact" title="Especialista" settings={settings} />
    </RailCard>
  );
}
