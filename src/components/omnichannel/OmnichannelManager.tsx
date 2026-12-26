import { useState, lazy, Suspense } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { motion } from 'framer-motion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { 
  MessageSquare, Plus, Settings, Trash2, CheckCircle, XCircle, 
  Globe, Send, Instagram, MessagesSquare, AlertTriangle
} from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import {
  descreverCadastroDeCanais,
  descreverCaminhoDoCanal,
} from '@/lib/omnichannel/execucaoDeCanais';
const ChannelRoutingRules = lazy(() => import('./ChannelRoutingRules').then(m => ({ default: m.ChannelRoutingRules })));

const channelConfig = {
  // Tonalidades distintas por canal: sem três ícones caindo na mesma matiz azulada.
  whatsapp: { label: 'WhatsApp', icon: MessageSquare, color: 'text-success', bg: 'bg-success/10' },
  instagram: { label: 'Instagram', icon: Instagram, color: 'text-[hsl(var(--violeta-text))]', bg: 'bg-violeta/10' },
  telegram: { label: 'Telegram', icon: Send, color: 'text-info', bg: 'bg-info/10' },
  messenger: { label: 'Messenger', icon: MessagesSquare, color: 'text-streak', bg: 'bg-streak/10' },
  webchat: { label: 'Web Chat', icon: Globe, color: 'text-warning', bg: 'bg-warning/10' },
  email: { label: 'Gmail', icon: MessageSquare, color: 'text-muted-foreground', bg: 'bg-muted' },
};

type ChannelType = keyof typeof channelConfig;

interface ChannelConnection {
  id: string;
  channel_type: ChannelType;
  name: string;
  status: string;
  is_active: boolean;
  external_account_id: string | null;
  created_at: string;
}

export function OmnichannelManager() {
  const queryClient = useQueryClient();
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [newChannel, setNewChannel] = useState({ name: '', channel_type: 'instagram' as ChannelType });

  const { data: channels = [], isLoading } = useQuery({
    queryKey: ['channel-connections'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('channel_connections_safe')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as ChannelConnection[];
    },
  });

  // R2-API-063: a contagem WhatsApp era a constante 1. Agora vem da fonte
  // autorizada (`whatsapp_connections_safe`), que distingue conexão operacional
  // ('connected') de cadastro, com estado de carregamento/erro explícito.
  const whatsappQuery = useQuery({
    queryKey: ['whatsapp-connections-status'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('whatsapp_connections_safe')
        .select('id, status');
      if (error) throw error;
      return (data ?? []) as { id: string | null; status: string | null }[];
    },
  });

  const whatsappConnections = whatsappQuery.data ?? [];
  const whatsappConnectedCount = whatsappConnections.filter((c) => c.status === 'connected').length;

  const whatsappStatValue = (() => {
    if (whatsappQuery.isLoading) return '…';
    if (whatsappQuery.isError) return '—';
    return String(whatsappConnectedCount);
  })();

  const whatsappSummary = (() => {
    if (whatsappQuery.isLoading) return 'Verificando as conexões WhatsApp…';
    if (whatsappQuery.isError) return 'Não foi possível verificar as conexões WhatsApp.';
    if (whatsappConnectedCount === 1) return '1 conexão WhatsApp conectada.';
    if (whatsappConnectedCount > 1) return `${whatsappConnectedCount} conexões WhatsApp conectadas.`;
    return 'Nenhuma conexão WhatsApp conectada.';
  })();

  const statValue = (key: string) =>
    key === 'whatsapp' ? whatsappStatValue : String(channels.filter((c) => c.channel_type === key).length);

  const addChannel = useMutation({
    mutationFn: async (channel: { name: string; channel_type: string }) => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data: profile } = await supabase
        .from('profiles')
        .select('id')
        .eq('user_id', user.id)
        .maybeSingle();

      const { error } = await supabase.from('channel_connections').insert([{
        name: channel.name,
        channel_type: channel.channel_type as Database["public"]["Enums"]["channel_type"],
        created_by: profile?.id,
        status: 'pending_setup',
      }]);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['channel-connections'] });
      toast.success('Canal registrado como pendente. Ainda não há executor versionado para ativá-lo.');
      setShowAddDialog(false);
      setNewChannel({ name: '', channel_type: 'instagram' });
    },
    onError: () => toast.error('Erro ao adicionar canal'),
  });

  const deleteChannel = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('channel_connections').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['channel-connections'] });
      toast.success('Canal removido');
    },
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'connected': return <Badge className="bg-success/10 text-success border-success/30">Conectado</Badge>;
      case 'pending_setup': return <Badge variant="secondary">Pendente</Badge>;
      // "Não conectado" igual nas 3 telas: mesmo par status-offline de ConnectionCard/GmailIntegrationCard.
      default: return <Badge variant="outline" className="border-status-offline text-status-offline">Desconectado</Badge>;
    }
  };

  return (
    <div className="space-y-6 w-full min-w-0">
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10">
                <Globe className="w-5 h-5 text-primary" />
              </div>
              <div>
                <CardTitle className="text-base md:text-lg">Canais Omnichannel</CardTitle>
                <CardDescription className="text-xs md:text-sm">Gerencie todos os canais de comunicação em um só lugar</CardDescription>
              </div>
            </div>
            <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
              <DialogTrigger asChild>
                <Button className="w-full sm:w-auto"><Plus className="w-4 h-4 mr-2" />Adicionar Canal</Button>
              </DialogTrigger>
              <DialogContent aria-describedby={undefined}>
                <DialogHeader>
                  <DialogTitle>Adicionar Novo Canal</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label>Nome do Canal</Label>
                    <Input aria-label="Nome do Canal"
                      value={newChannel.name}
                      onChange={(e) => setNewChannel(prev => ({ ...prev, name: e.target.value }))}
                      placeholder="Ex: Instagram Principal"
                    />
                  </div>
                  <div>
                    <Label>Tipo de Canal</Label>
                    <Select
                      value={newChannel.channel_type}
                      onValueChange={(v) => setNewChannel(prev => ({ ...prev, channel_type: v as ChannelType }))}
                    >
                      <SelectTrigger aria-label="Tipo de canal"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Object.entries(channelConfig).filter(([k]) => k !== 'whatsapp').map(([key, cfg]) => (
                          <SelectItem key={key} value={key}>
                            <div className="flex items-center gap-2">
                              <cfg.icon className={`w-4 h-4 ${cfg.color}`} />
                              {cfg.label}
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button 
                    className="w-full" 
                    onClick={() => addChannel.mutate(newChannel)}
                    disabled={!newChannel.name || addChannel.isPending}
                  >
                    {addChannel.isPending ? 'Adicionando...' : 'Adicionar Canal'}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* R2-API-065: cadastro de canais adicionais sem executor versionado.
              O aviso é estático e independe do carregamento da lista. */}
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Cadastro sem executor</AlertTitle>
            <AlertDescription>{descreverCadastroDeCanais()}</AlertDescription>
          </Alert>

          {isLoading ? (
            <div className="text-center py-8 text-muted-foreground">Carregando canais...</div>
          ) : channels.length === 0 ? (
            <div className="text-center py-12">
              <Globe className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">Nenhum canal adicional configurado</p>
              <p className="text-sm text-muted-foreground mt-1">
                {whatsappSummary} Adicione Instagram, Telegram, Messenger, Web Chat ou Gmail — o cadastro fica pendente até existir um executor.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {channels.map((channel, index) => {
                const cfg = channelConfig[channel.channel_type] || channelConfig.webchat;
                return (
                  <motion.div
                    key={channel.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                    className="flex items-center gap-4 p-4 rounded-lg border border-border/50 hover:bg-muted/30 transition-colors"
                  >
                    <div className={`p-2 rounded-lg ${cfg.bg}`}>
                      <cfg.icon className={`w-5 h-5 ${cfg.color}`} />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium">{channel.name}</p>
                      <p className="text-sm text-muted-foreground">{cfg.label}</p>
                      <p className="text-xs text-muted-foreground">{descreverCaminhoDoCanal(channel.channel_type)}</p>
                    </div>
                    {getStatusBadge(channel.status)}
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remover canal ${channel.name}`}
                        >
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Remover canal</AlertDialogTitle>
                          <AlertDialogDescription>Tem certeza que deseja remover o canal <strong>"{channel.name}"</strong>? Esta ação não pode ser desfeita.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction onClick={() => deleteChannel.mutate(channel.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Remover</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </motion.div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Channel Stats Overview */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {Object.entries(channelConfig).map(([key, cfg]) => (
          <Card key={key} className="border-border/50">
            <CardContent className="p-4 text-center">
              <cfg.icon className={`w-6 h-6 ${cfg.color} mx-auto mb-2`} />
              <p className="text-xs text-muted-foreground">{cfg.label}</p>
              <p
                className="text-lg font-bold"
                data-testid={`channel-count-${key}`}
                title={key === 'whatsapp' && whatsappQuery.isError ? 'Não foi possível consultar as conexões WhatsApp' : undefined}
              >
                {statValue(key)}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Channel Routing Rules */}
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <ChannelRoutingRules />
      </Suspense>
    </div>
  );
}
