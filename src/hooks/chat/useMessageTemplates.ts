import { useState, useCallback, useRef } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/ui/use-toast';
import { useAuth } from '@/hooks/auth/useAuth';
import { log } from '@/lib/logger';

export interface Template {
  id: string;
  title: string;
  content: string;
  shortcut: string | null;
  category: string;
  use_count: number;
}

export function useMessageTemplates() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  // Espelho sincrono: o catch so avisa quando a lista ficou vazia na tela.
  const templatesRef = useRef<Template[]>([]);
  const { toast } = useToast();
  const { user } = useAuth();

  const fetchTemplates = useCallback(async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('message_templates')
        .select('*')
        .order('use_count', { ascending: false });
      if (error) throw error;
      const fetchedTemplates = (data || []) as Template[];
      templatesRef.current = fetchedTemplates;
      setTemplates(fetchedTemplates);
    } catch (err) {
      log.error('Error fetching templates:', err);
      if (templatesRef.current.length === 0) {
        toast({ title: 'Não foi possível carregar os templates', description: 'A lista ficou vazia. Tente novamente.', variant: 'destructive' });
      }
    } finally {
      setIsLoading(false);
    }
  }, [user, toast]);

  const addTemplate = useCallback(async (template: { title: string; content: string; shortcut: string; category: string }) => {
    if (!user || !template.title || !template.content) {
      toast({ title: "Campos obrigatórios", description: "Preencha título e conteúdo do template.", variant: "destructive" });
      return false;
    }
    try {
      const { error } = await supabase.from('message_templates').insert({
        user_id: user.id, title: template.title, content: template.content,
        shortcut: template.shortcut || null, category: template.category,
      });
      if (error) throw error;
      toast({ title: "Template criado!", description: "Seu template foi salvo com sucesso." });
      await fetchTemplates();
      return true;
    } catch (err) {
      toast({ title: "Erro ao criar template", description: err instanceof Error ? err.message : 'Erro', variant: "destructive" });
      return false;
    }
  }, [user, toast, fetchTemplates]);

  const updateTemplate = useCallback(async (template: Template) => {
    try {
      const { data, error } = await supabase.from('message_templates')
        .update({ title: template.title, content: template.content, shortcut: template.shortcut, category: template.category })
        .eq('id', template.id)
        .select('id');
      if (error) throw error;
      // RLS filtra a linha alheia sem erro: 0 linhas = nada foi salvo
      if (!data?.length) {
        toast({ title: "Erro ao atualizar", description: "Só quem criou o template pode editá-lo (ou ele já foi removido).", variant: "destructive" });
        return false;
      }
      toast({ title: "Template atualizado!", description: "As alterações foram salvas." });
      await fetchTemplates();
      return true;
    } catch {
      toast({ title: "Erro ao atualizar", variant: "destructive" });
      return false;
    }
  }, [toast, fetchTemplates]);

  const deleteTemplate = useCallback(async (id: string) => {
    try {
      const { data, error } = await supabase.from('message_templates').delete().eq('id', id).select('id');
      if (error) throw error;
      if (!data?.length) {
        toast({ title: "Erro ao excluir", description: "Só quem criou o template pode excluí-lo (ou ele já foi removido).", variant: "destructive" });
        return false;
      }
      toast({ title: "Template excluído", description: "O template foi removido." });
      await fetchTemplates();
      return true;
    } catch {
      toast({ title: "Erro ao excluir", variant: "destructive" });
      return false;
    }
  }, [toast, fetchTemplates]);

  const incrementUseCount = useCallback(async (template: Template) => {
    await supabase.from('message_templates').update({ use_count: template.use_count + 1 }).eq('id', template.id);
  }, []);

  return { templates, isLoading, fetchTemplates, addTemplate, updateTemplate, deleteTemplate, incrementUseCount };
}
