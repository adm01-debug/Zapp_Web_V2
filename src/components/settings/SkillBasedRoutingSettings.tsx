import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { LoadErrorNotice } from '@/components/ui/load-error-notice';
import { toast } from '@/hooks/ui/use-toast';
import { invalidateContactsAggregates } from '@/hooks/crm/contactsAggregates';
import { Plus, X, Brain, Users, Star, Sparkles, Loader2 } from 'lucide-react';
import { Separator } from '@/components/ui/separator';

const SKILL_SUGGESTIONS = [
  'Português', 'Inglês', 'Espanhol', 'Suporte Técnico', 'Vendas',
  'Financeiro', 'Cobrança', 'Onboarding', 'Premium', 'Reclamações'
];

export function SkillBasedRoutingSettings() {
  const queryClient = useQueryClient();
  const [newSkill, setNewSkill] = useState('');
  const [selectedProfile, setSelectedProfile] = useState<string>('');
  const [selectedQueue, setSelectedQueue] = useState<string>('');
  const [newQueueSkill, setNewQueueSkill] = useState('');
  const [newQueueMinLevel, setNewQueueMinLevel] = useState(1);
  const [newSkillLevel, setNewSkillLevel] = useState(3);

  const profilesQuery = useQuery({
    queryKey: ['profiles-for-skills'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('id, name').eq('is_active', true);
      if (error) throw error;
      return data || [];
    },
  });  const profiles = profilesQuery.data ?? [];


  const queuesQuery = useQuery({
    queryKey: ['queues-for-skills'],
    queryFn: async () => {
      const { data, error } = await supabase.from('queues').select('id, name, color').eq('is_active', true);
      if (error) throw error;
      return data || [];
    },
  });  const queues = queuesQuery.data ?? [];


  const agentSkillsQuery = useQuery({
    queryKey: ['agent-skills', selectedProfile],
    queryFn: async () => {
      if (!selectedProfile) return [];
      const { data, error } = await supabase
        .from('agent_skills')
        .select('*')
        .eq('profile_id', selectedProfile);
      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedProfile,
  });  const agentSkills = agentSkillsQuery.data ?? [];


  const queueSkillsQuery = useQuery({
    queryKey: ['queue-skills', selectedQueue],
    queryFn: async () => {
      if (!selectedQueue) return [];
      const { data, error } = await supabase
        .from('queue_skill_requirements')
        .select('*')
        .eq('queue_id', selectedQueue);
      if (error) throw error;
      return data || [];
    },
    enabled: !!selectedQueue,
  });  const queueSkills = queueSkillsQuery.data ?? [];


  const failedQueries = [profilesQuery, queuesQuery, agentSkillsQuery, queueSkillsQuery].filter((q) => q.isError);

  const addSkill = useMutation({
    mutationFn: async ({ profileId, skillName, level }: { profileId: string; skillName: string; level: number }) => {
      const { error } = await supabase.from('agent_skills').insert({
        profile_id: profileId,
        skill_name: skillName,
        skill_level: level,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['agent-skills'] });
      setNewSkill('');
      toast({ title: 'Skill adicionada com sucesso!' });
    },
  });

  const removeSkill = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('agent_skills').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['agent-skills'] }),
  });

  const addQueueRequirement = useMutation({
    mutationFn: async ({ queueId, skillName, minLevel }: { queueId: string; skillName: string; minLevel: number }) => {
      const { error } = await supabase.from('queue_skill_requirements').insert({
        queue_id: queueId,
        skill_name: skillName,
        min_level: minLevel,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['queue-skills'] });
      setNewQueueSkill('');
      toast({ title: 'Requisito de skill adicionado!' });
    },
  });

  const removeQueueRequirement = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('queue_skill_requirements').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['queue-skills'] }),
  });

  /**
   * Usa a estratégia de habilidades de verdade: resolve o agente da fila pelo
   * RPC `skill_based_assign` (skills exigidas; sem candidato qualificado ele
   * cai no membro ativo de menor carga, é o que o RPC faz) e entrega a esse
   * agente o contato que está aguardando há mais tempo na fila.
   * Sem isso o RPC existia, mas nenhuma tela o chamava e nenhum contato era
   * atribuído por habilidade — a estratégia era inalcançável no produto.
   * O filtro do contato que aguarda é o mesmo de QueueService.fetchWaitingCounts.
   */
  const assignBySkill = useMutation({
    mutationFn: async (queueId: string) => {
      const { data: agentId, error: agentError } = await supabase.rpc('skill_based_assign', {
        p_queue_id: queueId,
      });
      if (agentError) throw agentError;
      if (!agentId) return { agentId: null, contactId: null, assigned: false };

      const { data: waiting, error: waitingError } = await supabase
        .from('contacts')
        .select('id')
        .eq('queue_id', queueId)
        .is('assigned_to', null)
        .is('deleted_at', null)
        .not('conversation_status', 'in', '(resolved,archived)')
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();
      if (waitingError) throw waitingError;
      if (!waiting) return { agentId, contactId: null, assigned: false };

      // A guarda de "aguardando" é repetida no UPDATE: entre a leitura acima e
      // esta escrita, outro agente ou fluxo pode atribuir o mesmo contato — sem
      // o filtro, este update sobrescreveria a atribuição dele. O `.select('id')`
      // confirma se a linha foi mesmo alterada (guarda bateu → 1 linha).
      const { data: assignedRows, error: assignError } = await supabase
        .from('contacts')
        .update({ assigned_to: agentId })
        .eq('id', waiting.id)
        .eq('queue_id', queueId)
        .is('assigned_to', null)
        .is('deleted_at', null)
        .not('conversation_status', 'in', '(resolved,archived)')
        .select('id');
      if (assignError) throw assignError;

      return { agentId, contactId: waiting.id as string, assigned: (assignedRows?.length ?? 0) > 0 };
    },
    onSuccess: ({ agentId, contactId, assigned }) => {
      if (!agentId) {
        toast({ title: 'Nenhum agente ativo nesta fila', variant: 'destructive' });
        return;
      }
      if (!contactId) {
        toast({ title: 'Nenhum contato aguardando nesta fila' });
        return;
      }
      if (!assigned) {
        toast({ title: 'Este contato já foi atribuído por outro fluxo' });
        return;
      }
      // O contato mudou de mão (por nós ou por outro fluxo): o helper canônico
      // revalida lista e agregados de Contatos (todas as páginas, por prefixo);
      // a segunda linha revalida a contagem de contatos por fila do dashboard.
      invalidateContactsAggregates(queryClient);
      queryClient.invalidateQueries({ queryKey: ['dashboard-contact-counts'] });
      toast({ title: 'Contato atribuído ao agente da fila' });
    },
    onError: (err: Error) => toast({ title: err.message, variant: 'destructive' }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold flex items-center gap-2">
          <Brain className="w-5 h-5 text-primary" />
          Roteamento por Habilidades
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Configure habilidades dos agentes e requisitos das filas para distribuição inteligente.
        </p>
      </div>

      {failedQueries.length > 0 && (
        <LoadErrorNotice
          message="Parte das habilidades não carregou. As listas abaixo podem estar incompletas."
          onRetry={() => failedQueries.forEach((q) => void q.refetch())}
        />
      )}

      {/* Agent Skills Section */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="w-4 h-4" />
            Habilidades dos Agentes
          </CardTitle>
          <CardDescription>Atribua competências e níveis de proficiência a cada agente.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Select value={selectedProfile} onValueChange={setSelectedProfile}>
            <SelectTrigger aria-label="Agente">
              <SelectValue placeholder="Selecione um agente" />
            </SelectTrigger>
            <SelectContent>
              {profiles.map(p => (
                <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {selectedProfile && (
            <>
              <div className="flex flex-wrap gap-2">
                {agentSkills.map(skill => (
                  <Badge key={skill.id} variant="secondary" className="gap-1 py-1.5 px-3">
                    {skill.skill_name}
                    <span className="flex items-center gap-0.5 ml-1">
                      {Array.from({ length: skill.skill_level || 1 }).map((_, i) => (
                        <Star key={i} className="w-3 h-3 fill-primary text-primary" />
                      ))}
                    </span>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <button className="ml-1 hover:text-destructive" aria-label={`Remover skill ${skill.skill_name}`}>
                          <X className="w-3 h-3" />
                        </button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Remover skill do agente</AlertDialogTitle>
                          <AlertDialogDescription>Tem certeza que deseja remover a skill <strong>"{skill.skill_name}"</strong> deste agente? Esta ação não pode ser desfeita.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction onClick={() => removeSkill.mutate(skill.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Remover</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </Badge>
                ))}
              </div>

              <div className="flex gap-2">
                <Input aria-label="Nome da skill"
                  placeholder="Nome da skill (ex: Inglês)"
                  value={newSkill}
                  onChange={e => setNewSkill(e.target.value)}
                  list="skill-suggestions"
                />
                <datalist id="skill-suggestions">
                  {SKILL_SUGGESTIONS.map(s => <option key={s} value={s} />)}
                </datalist>
                <Select value={String(newSkillLevel)} onValueChange={v => setNewSkillLevel(Number(v))}>
                  <SelectTrigger aria-label="Nível da habilidade" className="w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[1,2,3,4,5].map(l => (
                      <SelectItem key={l} value={String(l)}>Nível {l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  aria-label="Adicionar habilidade ao atendente"
                  size="sm"
                  onClick={() => {
                    if (newSkill.trim()) {
                      addSkill.mutate({ profileId: selectedProfile, skillName: newSkill.trim(), level: newSkillLevel });
                    }
                  }}
                  disabled={!newSkill.trim()}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Queue Requirements Section */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Brain className="w-4 h-4" />
            Requisitos das Filas
          </CardTitle>
          <CardDescription>Defina quais habilidades são necessárias para atender cada fila.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Select value={selectedQueue} onValueChange={setSelectedQueue}>
            <SelectTrigger aria-label="Fila">
              <SelectValue placeholder="Selecione uma fila" />
            </SelectTrigger>
            <SelectContent>
              {queues.map(q => (
                <SelectItem key={q.id} value={q.id}>
                  <span className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: q.color }} />
                    {q.name}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {selectedQueue && (
            <>
              <div className="flex flex-wrap gap-2">
                {queueSkills.map(req => (
                  <Badge key={req.id} variant="outline" className="gap-1 py-1.5 px-3">
                    {req.skill_name} (min: {req.min_level})
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <button className="ml-1 hover:text-destructive" aria-label={`Remover requisito ${req.skill_name}`}>
                          <X className="w-3 h-3" />
                        </button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Remover requisito da fila</AlertDialogTitle>
                          <AlertDialogDescription>Tem certeza que deseja remover o requisito <strong>"{req.skill_name}"</strong> desta fila? Esta ação não pode ser desfeita.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction onClick={() => removeQueueRequirement.mutate(req.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Remover</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </Badge>
                ))}
              </div>

              <div className="flex gap-2">
                <Input aria-label="Skill necessária"
                  placeholder="Skill necessária"
                  value={newQueueSkill}
                  onChange={e => setNewQueueSkill(e.target.value)}
                  list="skill-suggestions"
                />
                <Select defaultValue="1" onValueChange={v => setNewQueueMinLevel(Number(v))}>
                  <SelectTrigger aria-label="Nível mínimo exigido" className="w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[1,2,3,4,5].map(l => (
                      <SelectItem key={l} value={String(l)}>Min: {l}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  aria-label="Adicionar habilidade à fila"
                  size="sm"
                  onClick={() => {
                    if (newQueueSkill.trim()) {
                      addQueueRequirement.mutate({ queueId: selectedQueue, skillName: newQueueSkill.trim(), minLevel: newQueueMinLevel });
                    }
                  }}
                  disabled={!newQueueSkill.trim()}
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>

              <Separator className="my-1" />

              <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  Entrega o contato que aguarda há mais tempo nesta fila ao agente escolhido pelo RPC de habilidades; sem agente com as habilidades, vale o de menor carga.
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-2 shrink-0"
                  disabled={assignBySkill.isPending}
                  onClick={() => assignBySkill.mutate(selectedQueue)}
                >
                  {assignBySkill.isPending ? <Loader2 className="w-4 h-4 motion-safe:animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  Atribuir por habilidade
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
