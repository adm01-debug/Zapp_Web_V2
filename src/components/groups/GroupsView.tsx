import { useEffect, useRef, useState } from 'react';
import { motion, MotionConfig, useReducedMotion } from 'framer-motion';
import { FloatingParticles } from '@/components/dashboard/FloatingParticles';
import { AuroraBorealis } from '@/components/effects/AuroraBorealis';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Search, Plus, Users, MessageSquare, MoreVertical, Trash2,
  RefreshCw, Shield, Link as LinkIcon, Loader2, Send, Timer, LogIn,
} from 'lucide-react';
import { toast } from 'sonner';
import { Textarea } from '@/components/ui/textarea';
import { useGroupsManager, GROUP_CATEGORIES } from '@/hooks/chat/useGroupsManager';
import { GroupEphemeralDialog, JoinGroupByInviteDialog } from './GroupEvolutionDialogs';
import { useIsUnsupported } from '@/hooks/evolution/useUnsupportedActions';
import { consumirBroadcastPendente, lerBroadcastPendente } from '@/lib/broadcastPendente';
import { useUserRole } from '@/hooks/system/useUserRole';
import { HistoricoSemContatoDialog } from './HistoricoSemContatoDialog';
import type { ListaDoHistorico } from '@/hooks/groups/useHistoricoSemContato';

export function GroupsView() {
  // Lido do link externo antes dos outros estados: define a seleção inicial dos
  // grupos e o texto do broadcast.
  const [pedidoDoLink] = useState(() => lerBroadcastPendente());
  const {
    groups, connections, search, setSearch, categoryFilter, setCategoryFilter,
    isLoading, isSyncing, selectedGroups, filteredGroups,
    handleAutoSync, handleAddGroup, handleDeleteGroup, handleBroadcast,
    toggleGroupSelection, selectGroup, selectAllGroups, handleCategoryChange, getConnectionName,
  } = useGroupsManager(pedidoDoLink?.grupos);

  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isBroadcastOpen, setIsBroadcastOpen] = useState(() => Boolean(pedidoDoLink));
  const [broadcastMessage, setBroadcastMessage] = useState(() => pedidoDoLink?.texto ?? '');
  const [isSending, setIsSending] = useState(false);
  const [isJoinOpen, setIsJoinOpen] = useState(false);
  const [historicoAberto, setHistoricoAberto] = useState<ListaDoHistorico | null>(null);
  const { isAdmin, isSupervisor } = useUserRole();
  const [ephemeralGroup, setEphemeralGroup] = useState<{ instanceName: string; groupJid: string; groupName: string } | null>(null);
  // A Evolution GO não tem mensagens temporárias: depois do primeiro aviso o item some.
  const temporariasIndisponivel = useIsUnsupported('toggle-ephemeral');
  const [newGroup, setNewGroup] = useState({
    name: '', group_id: '', description: '', whatsapp_connection_id: '', category: '',
  });

  // Pedido vindo de link externo (`?view=groups&grupos=&texto=`): a seleção dos
  // grupos entra como estado inicial do hook; o diálogo de broadcast já nasce
  // aberto com o texto do emissor. Se os grupos sumiram, avisa em vez de abrir
  // um broadcast para ninguém.
  // O pedido do link vale para esta montagem: consumido aqui, sair e voltar para
  // a tela de grupos nao reaplica a selecao nem o texto de um broadcast ja enviado.
  useEffect(() => {
    consumirBroadcastPendente();
  }, []);

  const avisoGruposRef = useRef(false);
  useEffect(() => {
    if (avisoGruposRef.current || !pedidoDoLink) return;
    if (isLoading || groups.length === 0) return;
    avisoGruposRef.current = true;
    if (!groups.some((g) => pedidoDoLink.grupos.includes(g.id))) {
      toast.error('Os grupos do link nao estao mais disponiveis.');
      return;
    }
    // Diz de onde veio o pedido: o atendente confere antes de enviar em massa.
    const meta = pedidoDoLink.meta;
    if (meta?.origem) {
      toast.info(`Broadcast solicitado por ${meta.origem}${meta.ref ? ` (${meta.ref})` : ''}`, {
        description: 'Confira os grupos e o texto antes de enviar.',
      });
    }
  }, [groups, isLoading, pedidoDoLink]);

  const onAddGroup = async () => {
    const success = await handleAddGroup(newGroup);
    if (success) {
      setNewGroup({ name: '', group_id: '', description: '', whatsapp_connection_id: '', category: '' });
      setIsAddDialogOpen(false);
    }
  };

  const onBroadcast = async () => {
    setIsSending(true);
    const resultado = await handleBroadcast(broadcastMessage);
    setIsSending(false);
    // R2-API-062 (#234): texto e diálogo só permanecem quando NADA foi enviado
    // (resultado nulo ou sent === 0). Com qualquer envio bem-sucedido — inclusive em
    // falha parcial — a tentativa termina: o diálogo fecha, o texto é limpo e a
    // seleção (limpa em handleBroadcast) recomeça, sem reenviar a quem já recebeu.
    if (!resultado || resultado.sent === 0) return;
    setIsBroadcastOpen(false);
    setBroadcastMessage('');
  };

  // Movimento reduzido (preferência do sistema): os fundos decorativos (aurora e partículas)
  // têm laço infinito de opacidade — o `reducedMotion` do framer-motion não os corta, então
  // eles só entram quando não há preferência. O `MotionConfig` cobre as demais animações.
  const reduzido = useReducedMotion() ?? false;

  return (
    <MotionConfig reducedMotion="user">
    {historicoAberto && <HistoricoSemContatoDialog open lista={historicoAberto} onOpenChange={() => setHistoricoAberto(null)} />}
    <div className="space-y-4 sm:space-y-6 relative bg-background w-full min-w-0">
      {!reduzido && <AuroraBorealis />}
      {!reduzido && <FloatingParticles />}
      <PageHeader
        title="Grupos WhatsApp"
        subtitle={`Gerencie seus grupos (${groups.length} grupos)`}
        breadcrumbs={[{ label: 'Gestão' }, { label: 'Grupos' }]}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {selectedGroups.size > 0 && (
              <Button variant="default" onClick={() => setIsBroadcastOpen(true)} className="gap-2">
                <Send className="w-4 h-4" />
                Enviar para {selectedGroups.size} grupo(s)
              </Button>
            )}
            {(isAdmin || isSupervisor) && (
              <Button variant="outline" onClick={() => setHistoricoAberto('outro-numero')}>Histórico de outro WhatsApp</Button>
            )}
            {(isAdmin || isSupervisor) && (
              <Button variant="outline" onClick={() => setHistoricoAberto('sem-contato')}>Histórico do WhaTicket</Button>
            )}
            <Button variant="outline" onClick={() => setIsJoinOpen(true)}>
              <LogIn className="w-4 h-4 mr-2" />Entrar por convite
            </Button>
            <Button variant="outline" onClick={handleAutoSync} disabled={isSyncing}>
              <RefreshCw className={`w-4 h-4 mr-2 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing ? 'Sincronizando...' : 'Sincronizar'}
            </Button>
            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
              <DialogTrigger asChild>
                <Button className="bg-primary hover:bg-primary/90 text-primary-foreground">
                  <Plus className="w-4 h-4 mr-2" />
                  Adicionar Grupo
                </Button>
              </DialogTrigger>
              <DialogContent aria-describedby={undefined}>
                <DialogHeader>
                  <DialogTitle>Adicionar Grupo</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 pt-4">
                  <div className="space-y-2">
                    <Label htmlFor="group_name">Nome do Grupo *</Label>
                    <Input id="group_name" placeholder="Nome do grupo" value={newGroup.name} onChange={(e) => setNewGroup({ ...newGroup, name: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="group_id">ID do Grupo *</Label>
                    <Input id="group_id" placeholder="Ex: 5511999999999-1234567890@g.us" value={newGroup.group_id} onChange={(e) => setNewGroup({ ...newGroup, group_id: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="description">Descrição</Label>
                    <Input id="description" placeholder="Descrição do grupo" value={newGroup.description} onChange={(e) => setNewGroup({ ...newGroup, description: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="connection">Conexão WhatsApp</Label>
                    <Select value={newGroup.whatsapp_connection_id} onValueChange={(value) => setNewGroup({ ...newGroup, whatsapp_connection_id: value })}>
                      <SelectTrigger aria-label="Conexão WhatsApp"><SelectValue placeholder="Selecione uma conexão" /></SelectTrigger>
                      <SelectContent>
                        {connections.map((conn) => (
                          <SelectItem key={conn.id} value={conn.id}>{conn.name} ({conn.phone_number})</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Categoria</Label>
                    <Select value={newGroup.category} onValueChange={(value) => setNewGroup({ ...newGroup, category: value })}>
                      <SelectTrigger aria-label="Categoria do grupo"><SelectValue placeholder="Selecione uma categoria (opcional)" /></SelectTrigger>
                      <SelectContent>
                        {GROUP_CATEGORIES.map((cat) => (
                          <SelectItem key={cat.value} value={cat.value}>
                            <span className="flex items-center gap-2"><span>{cat.icon}</span>{cat.label}</span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex justify-end gap-2 pt-4">
                    <Button variant="outline" onClick={() => setIsAddDialogOpen(false)}>Cancelar</Button>
                    <Button onClick={onAddGroup} className="bg-primary hover:bg-primary/90">Adicionar</Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        }
      />

      {/* Search + Filter + Select All */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Buscar por nome ou ID do grupo..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select value={categoryFilter || 'all'} onValueChange={(v) => setCategoryFilter(v === 'all' ? null : v)}>
          <SelectTrigger aria-label="Filtrar por categoria" className="w-full sm:w-[220px]"><SelectValue placeholder="Todas as categorias" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas as categorias</SelectItem>
            {GROUP_CATEGORIES.map(cat => (
              <SelectItem key={cat.value} value={cat.value}>
                <span className="flex items-center gap-2"><span>{cat.icon}</span>{cat.label}</span>
              </SelectItem>
            ))}
            <SelectItem value="sem_categoria">Sem categoria</SelectItem>
          </SelectContent>
        </Select>
        {filteredGroups.length > 0 && (
          <Button variant="outline" size="sm" onClick={selectAllGroups}>
            {selectedGroups.size === filteredGroups.length ? 'Desselecionar todos' : 'Selecionar todos'}
          </Button>
        )}
      </motion.div>

      {/* Groups Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {isLoading ? (
          <>
            {Array.from({ length: 6 }).map((_, i) => (
              <motion.div key={i} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.05 }}>
                <Card className="border border-border/20 bg-card animate-pulse">
                  <CardHeader className="pb-3">
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-full bg-muted/40" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 bg-muted/40 rounded w-3/4" />
                        <div className="h-3 bg-muted/30 rounded w-1/3" />
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="h-3 bg-muted/30 rounded w-full" />
                    <div className="h-3 bg-muted/30 rounded w-2/3" />
                    <div className="flex gap-2">
                      <div className="h-5 bg-muted/30 rounded-full w-20" />
                      <div className="h-5 bg-muted/30 rounded-full w-16" />
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </>
        ) : filteredGroups.length === 0 ? (
          <div className="col-span-full">
            <EmptyState
              icon={Users}
              title={search ? 'Nenhum grupo encontrado' : 'Nenhum grupo cadastrado'}
              description={search ? 'Tente ajustar o termo de busca' : 'Clique em "Sincronizar" para importar grupos automaticamente ou adicione manualmente'}
              illustration="contacts"
              actionLabel={!search ? 'Sincronizar Grupos' : undefined}
              onAction={!search ? handleAutoSync : undefined}
              secondaryActionLabel={search ? 'Limpar busca' : undefined}
              onSecondaryAction={search ? () => setSearch('') : undefined}
            />
          </div>
        ) : (
          filteredGroups.map((group, index) => {
            const isSelected = selectedGroups.has(group.id);
            return (
              <motion.div key={group.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.05 }}>
                <Card
                  className={`border transition-all cursor-pointer ${isSelected ? 'border-primary bg-primary/5 shadow-glow-primary-md' : 'border-secondary/20 bg-card hover:border-secondary/40 hover:shadow-glow-secondary-sm'}`}
                  onClick={() => toggleGroupSelection(group.id)}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => toggleGroupSelection(group.id)}
                            aria-label={isSelected ? `Desmarcar ${group.name}` : `Selecionar ${group.name}`}
                          />
                        </div>
                        <Avatar className="w-12 h-12">
                          <AvatarImage src={group.avatar_url || undefined} alt={group.name || 'Grupo'} />
                          <AvatarFallback className="bg-whatsapp/10 text-whatsapp"><Users className="w-6 h-6" /></AvatarFallback>
                        </Avatar>
                        <div>
                          <CardTitle className="text-base line-clamp-1">{group.name}</CardTitle>
                          <p className="text-xs text-muted-foreground mt-0.5">{group.participant_count} participantes</p>
                        </div>
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="w-8 h-8" aria-label={`Ações do grupo ${group.name}`} onClick={(e) => e.stopPropagation()}>
                            <MoreVertical className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={(e) => { e.stopPropagation(); selectGroup(group.id); setIsBroadcastOpen(true); }}>
                            <MessageSquare className="w-4 h-4 mr-2" />Enviar mensagem
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={(e) => { e.stopPropagation(); void navigator.clipboard.writeText(group.group_id); toast.success('ID copiado!'); }}>
                            <LinkIcon className="w-4 h-4 mr-2" />Copiar ID
                          </DropdownMenuItem>
                          {group.is_admin && !temporariasIndisponivel && (
                            <DropdownMenuItem onClick={(e) => {
                              e.stopPropagation();
                              setEphemeralGroup({
                                instanceName: connections.find((c) => c.id === group.whatsapp_connection_id)?.instance_id ?? '',
                                groupJid: group.group_id,
                                groupName: group.name,
                              });
                            }}>
                              <Timer className="w-4 h-4 mr-2" />Mensagens temporárias
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem className="text-destructive" onClick={(e) => { e.stopPropagation(); handleDeleteGroup(group.id); }}>
                            <Trash2 className="w-4 h-4 mr-2" />Excluir
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {group.description && <p className="text-sm text-muted-foreground line-clamp-2">{group.description}</p>}
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className="text-xs"><LinkIcon className="w-3 h-3 mr-1" />{getConnectionName(group.whatsapp_connection_id)}</Badge>
                      {group.is_admin && <Badge className="bg-whatsapp/10 text-whatsapp border-whatsapp/20 text-xs"><Shield className="w-3 h-3 mr-1" />Admin</Badge>}
                    </div>
                    <div onClick={(e) => e.stopPropagation()}>
                      <Select value={group.category || 'none'} onValueChange={(v) => handleCategoryChange(group.id, v === 'none' ? null : v)}>
                        <SelectTrigger aria-label={`Categoria de ${group.name}`} className="h-7 text-xs"><SelectValue placeholder="Sem categoria" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Sem categoria</SelectItem>
                          {GROUP_CATEGORIES.map(cat => (
                            <SelectItem key={cat.value} value={cat.value}>
                              <span className="flex items-center gap-1.5"><span>{cat.icon}</span>{cat.label}</span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <p className="text-xs text-muted-foreground truncate" title={group.group_id}>ID: {group.group_id}</p>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })
        )}
      </div>

      <JoinGroupByInviteDialog open={isJoinOpen} onOpenChange={setIsJoinOpen} connections={connections} onJoined={handleAutoSync} />
      {ephemeralGroup && (
        <GroupEphemeralDialog open onOpenChange={(aberto) => { if (!aberto) setEphemeralGroup(null); }}
          instanceName={ephemeralGroup.instanceName} groupJid={ephemeralGroup.groupJid} groupName={ephemeralGroup.groupName} />
      )}

      {/* Broadcast Dialog */}
      <Dialog open={isBroadcastOpen} onOpenChange={setIsBroadcastOpen}>
        <DialogContent aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Send className="w-5 h-5 text-primary" />
              Enviar Mensagem em Massa
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="p-3 rounded-lg bg-muted/50 text-sm">
              <strong>{selectedGroups.size}</strong> grupo(s) selecionado(s)
              <div className="mt-1 text-xs text-muted-foreground">
                {groups.filter(g => selectedGroups.has(g.id)).map(g => g.name).slice(0, 5).join(', ')}
                {selectedGroups.size > 5 && ` e mais ${selectedGroups.size - 5}...`}
              </div>
            </div>
            <div className="space-y-2">
              <Label>Mensagem</Label>
              <Textarea placeholder="Digite a mensagem para enviar a todos os grupos selecionados..." value={broadcastMessage} onChange={(e) => setBroadcastMessage(e.target.value)} rows={5} />
            </div>
            <div className="p-3 rounded-lg bg-warning/10 border border-warning/20 text-sm text-[hsl(var(--warning-text))]">
              ⚠️ Intervalo de 2 segundos entre envios para evitar bloqueios.
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setIsBroadcastOpen(false)}>Cancelar</Button>
              <Button onClick={onBroadcast} disabled={isSending || !broadcastMessage.trim()} className="bg-whatsapp hover:bg-whatsapp-dark gap-2">
                {isSending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                {isSending ? 'Enviando...' : 'Enviar'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
    </MotionConfig>
  );
}
