import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { supabase } from '@/integrations/supabase/client';
import { AgentMention, mentionLabel, mentionHaystack } from './mentions';

interface MentionAutocompleteProps {
  inputValue: string;
  cursorPosition: number;
  onSelect: (agent: AgentMention, startPos: number) => void;
  onClose: () => void;
  isOpen: boolean;
  /**
   * F-86/TC-79: quando informado, sugere apenas quem participa da conversa. Listar todos os
   * perfis do time oferecia gente que nem veria a mensagem e que, por isso, nunca seria notificada.
   */
  conversationId?: string;
}

export function MentionAutocomplete({ inputValue, cursorPosition, onSelect, onClose, isOpen, conversationId }: MentionAutocompleteProps) {
  const [agents, setAgents] = useState<AgentMention[]>([]);
  const [filtered, setFiltered] = useState<AgentMention[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [mentionQuery, setMentionQuery] = useState('');
  const [mentionStart, setMentionStart] = useState(-1);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  // Fetch agents once (membros da conversa no Team Chat; todos os perfis do time fora dele)
  // Só depois do primeiro "@": antes disso a lista não aparece e cada conversa aberta a relia.
  const [jaAbriu, setJaAbriu] = useState(isOpen);
  if (isOpen && !jaAbriu) setJaAbriu(true);
  useEffect(() => {
    if (!jaAbriu) return;
    const fetchAgents = async () => {
      if (conversationId) {
        const { data: membros } = await supabase
          .from('team_conversation_members')
          .select('profile_id')
          .eq('conversation_id', conversationId);
        const ids = ((membros ?? []) as Array<{ profile_id: string | null }>)
          .map((m) => m.profile_id)
          .filter((id): id is string => Boolean(id));
        if (!isMountedRef.current) return;
        if (ids.length > 0) {
          const { data: perfis } = await supabase
            .from('profiles')
            .select('id, name, email, avatar_url')
            .in('id', ids)
            .limit(50);
          if (!isMountedRef.current) return;
          if (perfis) {
            setAgents(perfis as AgentMention[]);
            return;
          }
        }
      }
      const { data } = await supabase
        .rpc('get_team_profiles')
        .select('id, name, email, avatar_url')
        .limit(50);
      if (!isMountedRef.current) return;
      if (data) setAgents(data as AgentMention[]);
    };
    void fetchAgents();
  }, [conversationId, jaAbriu]);

  // Detect @ mention
  useEffect(() => {
    if (!isOpen) return;
    
    const textBeforeCursor = inputValue.substring(0, cursorPosition);
    const atIndex = textBeforeCursor.lastIndexOf('@');
    
    if (atIndex === -1 || (atIndex > 0 && textBeforeCursor[atIndex - 1] !== ' ' && textBeforeCursor[atIndex - 1] !== '\n')) {
      onClose();
      return;
    }
    
    const query = textBeforeCursor.substring(atIndex + 1).toLowerCase();
    setMentionQuery(query);
    setMentionStart(atIndex);
    
    const results = agents.filter(a =>
      mentionHaystack(a)?.includes(query)
    ).slice(0, 5);
    
    setFiltered(results);
    setSelectedIndex(0);
    
    if (results.length === 0 && query.length > 3) {
      onClose();
    }
  }, [inputValue, cursorPosition, isOpen, agents, onClose]);

  const handleSelect = useCallback((agent: AgentMention) => {
    onSelect(agent, mentionStart);
  }, [onSelect, mentionStart]);

  if (!isOpen || filtered.length === 0) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        className="absolute bottom-full left-0 mb-1 w-64 bg-popover border border-border rounded-lg shadow-lg overflow-hidden z-50"
      >
        <div className="p-2 border-b border-border/50">
          <span className="text-xs text-muted-foreground">Mencionar agente</span>
        </div>
        <div className="max-h-48 overflow-y-auto p-1">
          {filtered.map((agent, i) => {
            const label = mentionLabel(agent) ?? '';
            const showEmail = Boolean(agent.name?.trim() && agent.email?.trim());
            return (
            <button
              key={agent.id}
              onClick={() => handleSelect(agent)}
              className={cn(
                "w-full flex items-center gap-2 px-3 py-2 rounded-md text-left transition-colors text-sm",
                i === selectedIndex ? "bg-primary/10 text-primary" : "hover:bg-muted"
              )}
            >
              {agent.avatar_url ? (
                <img src={agent.avatar_url} alt="" className="w-6 h-6 rounded-full object-cover"  loading="lazy" decoding="async"/>
              ) : (
                <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center text-xs font-medium text-primary">
                  {label.charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <span className="font-medium text-foreground block truncate">{label}</span>
                {showEmail && (
                  <span className="text-xs text-muted-foreground truncate block">{agent.email}</span>
                )}
              </div>
            </button>
            );
          })}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
