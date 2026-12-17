import { useState, useCallback } from 'react';
import { supabase, SUPABASE_URL } from '@/integrations/supabase/client';
import { toast } from '@/hooks/ui/use-toast';
import { queryClient } from '@/lib/queryClient';

export interface Article {
  id: string;
  title: string;
  content: string;
  category: string;
  tags: string[];
  is_published: boolean;
  embedding_status: string;
  created_at: string;
  updated_at: string;
}

export interface KBFile {
  id: string;
  article_id: string | null;
  file_name: string;
  file_url: string;
  file_type: string | null;
  file_size: number | null;
  processing_status: string;
  created_at: string;
}

export const CATEGORIES = ['general', 'product', 'support', 'sales', 'onboarding', 'technical', 'faq'];

export const CATEGORY_LABELS: Record<string, string> = {
  general: 'Geral', product: 'Produto', support: 'Suporte', sales: 'Vendas',
  onboarding: 'Onboarding', technical: 'Técnico', faq: 'FAQ'
};

/** Bucket dos arquivos da Base de Conhecimento. */
export const KB_STORAGE_BUCKET = 'whatsapp-media';

/**
 * IA-090: a busca da base (`useKnowledgeBaseSearch`) fica em cache por termo.
 * Excluir, despublicar ou editar um artigo invalida esse cache para que o
 * conteúdo revogado não reapareça na tela. Singleton do app (o mesmo do
 * provider), sem `useQueryClient` — o hook também roda fora de provider.
 */
function invalidarBuscaDaBase() {
  void queryClient.invalidateQueries({ queryKey: ['knowledge-base-search'] });
}

/** Validade da URL assinada gravada no upload (1 dia). */
const KB_SIGNED_URL_TTL_SECONDS = 60 * 60 * 24;

export function useKnowledgeBase() {
  const [articles, setArticles] = useState<Article[]>([]);
  const [files, setFiles] = useState<KBFile[]>([]);
  const [loading, setLoading] = useState(true);
  // t_1944d290: erro de leitura (rede/RLS) nao pode virar "base vazia" - a tela
  // anunciava "Nenhum arquivo enviado" com a leitura quebrada. O erro sobe para
  // o consumidor em vez de ser descartado.
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [articlesRes, filesRes] = await Promise.all([
        // Audit ZAPP-16: artigo/arquivo excluído vira arquivado (`deleted_at`);
        // as listas só mostram o que está ativo.
        supabase.from('knowledge_base_articles').select('*').is('deleted_at', null).order('updated_at', { ascending: false }),
        supabase.from('knowledge_base_files').select('*').is('deleted_at', null).order('created_at', { ascending: false }),
      ]);
      if (articlesRes.data) setArticles(articlesRes.data.map((a) => ({ ...a, tags: a.tags || [] })) as Article[]);
      if (filesRes.data) setFiles(filesRes.data as KBFile[]);
      setError(articlesRes.error?.message ?? filesRes.error?.message ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao carregar a base de conhecimento');
    } finally {
      setLoading(false);
    }
  }, []);

  const saveArticle = useCallback(async (payload: { title: string; content: string; category: string; tags: string[]; is_published: boolean }, editingId?: string) => {
    if (editingId) {
      const { error } = await supabase.from('knowledge_base_articles').update(payload).eq('id', editingId);
      if (error) { toast({ title: 'Erro', description: error.message, variant: 'destructive' }); return false; }
      toast({ title: 'Artigo atualizado!' });
    } else {
      const { error } = await supabase.from('knowledge_base_articles').insert(payload);
      if (error) { toast({ title: 'Erro', description: error.message, variant: 'destructive' }); return false; }
      toast({ title: 'Artigo criado!' });
    }
    invalidarBuscaDaBase();
    fetchData();
    return true;
  }, [fetchData]);

  const deleteArticle = useCallback(async (id: string) => {
    // R2-API-053: o DELETE era descartado e a remoção era anunciada mesmo com error.
    // O sucesso só sai depois do aceite da persistência.
    // Audit ZAPP-16: nada é apagado. O artigo é arquivado (`deleted_at` +
    // `deleted_by`) e sai das listas e da busca da IA; o conteúdo fica para
    // auditoria. `.select('id')` confere as linhas atingidas: RLS/trigger que
    // barrem o UPDATE devolvem zero linhas, que não é sucesso.
    const { data: arquivadas, error } = await supabase
      .from('knowledge_base_articles')
      .update({ deleted_at: new Date().toISOString(), deleted_by: (await supabase.auth.getUser()).data.user?.id ?? null })
      .eq('id', id)
      .is('deleted_at', null)
      .select('id');
    if (error || !arquivadas || arquivadas.length === 0) {
      toast({ title: 'Erro ao remover artigo', description: error?.message ?? 'A exclusão foi barrada: o artigo pode já estar arquivado.', variant: 'destructive' });
      return false;
    }
    toast({ title: 'Artigo removido' });
    invalidarBuscaDaBase();
    fetchData();
    return true;
  }, [fetchData]);

  const uploadFile = useCallback(async (file: File) => {
    const fileName = `kb/${Date.now()}_${file.name}`;
    const { error: uploadError } = await supabase.storage.from(KB_STORAGE_BUCKET).upload(fileName, file);
    if (uploadError) { toast({ title: 'Erro no upload', description: uploadError.message, variant: 'destructive' }); return; }
    // Bucket privado: `getPublicUrl` devolvia um locator que NÃO abre. A URL
    // assinada é a referência que abre o objeto. O pipeline (`ai-kb-ingest`)
    // reextrai bucket+caminho da referência e baixa com a chave de serviço, então
    // o processamento não depende da validade do token gravado.
    const { data: signed, error: signError } = await supabase.storage
      .from(KB_STORAGE_BUCKET)
      .createSignedUrl(fileName, KB_SIGNED_URL_TTL_SECONDS);
    const signedUrl = signed?.signedUrl;
    if (signError || !signedUrl) {
      await supabase.storage.from(KB_STORAGE_BUCKET).remove([fileName]);
      toast({ title: 'Erro', description: signError?.message ?? 'Não foi possível criar a URL assinada do arquivo.', variant: 'destructive' });
      return;
    }
    const { data: inserted, error: insertError } = await supabase.from('knowledge_base_files')
      .insert({ file_name: file.name, file_url: signedUrl, file_type: file.type, file_size: file.size })
      .select('id')
      .single();
    if (insertError || !inserted?.id) {
      await supabase.storage.from(KB_STORAGE_BUCKET).remove([fileName]);
      toast({ title: 'Erro', description: insertError?.message ?? 'Não foi possível registrar o arquivo.', variant: 'destructive' });
      return;
    }
    // R2-API-054: o arquivo só vira conhecimento DEPOIS do processamento
    // (extração → artigo publicado → recuperável pela IA). Sem o pipeline o
    // documento ficava só armazenado e a tela prometia treino da IA à toa.
    const { data: ingest, error: ingestError } = await supabase.functions.invoke('ai-kb-ingest', { body: { fileId: inserted.id } });
    if (ingestError || !ingest || ingest.status === 'failed') {
      toast({ title: 'Falha no processamento', description: 'O arquivo foi armazenado, mas não entrou no contexto da IA.', variant: 'destructive' });
    } else if (ingest.status === 'unsupported') {
      toast({ title: 'Arquivo armazenado', description: 'Sem texto extraível neste formato: não entra no contexto da IA.' });
    } else {
      toast({ title: 'Documento processado', description: `${file.name} disponível para a IA` });
    }
    fetchData();
  }, [fetchData]);

  const deleteFile = useCallback(async (id: string): Promise<boolean> => {
    // Audit ZAPP-16: excluir é ARQUIVAR. A linha vira `deleted_at`/`deleted_by`
    // e sai das listas; o objeto no Storage fica (nada é removido do bucket).
    // IA-090 preservado: revogar a FONTE revoga o artigo que o `ai-kb-ingest`
    // publicou a partir dela — aqui o artigo é arquivado, não apagado, então a
    // FK em cascade nunca chega a agir.
    const { data: row, error: readError } = await supabase
      .from('knowledge_base_files')
      .select('id, article_id')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();
    if (readError || !row) {
      toast({ title: 'Erro ao excluir arquivo', description: readError?.message ?? 'Arquivo não encontrado.', variant: 'destructive' });
      return false;
    }

    const carimbo = { deleted_at: new Date().toISOString(), deleted_by: (await supabase.auth.getUser()).data.user?.id ?? null };
    const { data: arquivados, error: deleteError } = await supabase
      .from('knowledge_base_files')
      .update(carimbo)
      .eq('id', id)
      .is('deleted_at', null)
      .select('id');
    if (deleteError || !arquivados || arquivados.length === 0) {
      toast({ title: 'Erro ao excluir arquivo', description: deleteError?.message ?? 'Nada foi excluído — verifique a permissão.', variant: 'destructive' });
      return false;
    }
    if (row.article_id) {
      // O artigo gerado pelo documento acompanha o arquivo; falha aqui não desfaz
      // o arquivamento do arquivo, mas é anunciada em vez de escondida.
      // `.select('id')` confere as linhas atingidas: trigger/RLS que barre o UPDATE
      // devolve `error` nulo com zero linhas — sem a conferência a falha passava
      // como sucesso.
      const { data: artigosArquivados, error: artigoError } = await supabase
        .from('knowledge_base_articles')
        .update(carimbo)
        .eq('id', row.article_id)
        .is('deleted_at', null)
        .select('id');
      if (artigoError || !artigosArquivados || artigosArquivados.length === 0) {
        toast({
          title: 'Arquivo excluído, mas o artigo vinculado não foi arquivado',
          description: artigoError?.message ?? 'Nenhum artigo foi arquivado: verifique a permissão.',
          variant: 'destructive',
        });
      }
    }
    invalidarBuscaDaBase();
    fetchData();
    toast({ title: 'Arquivo removido', description: 'O documento fica guardado no Storage para auditoria.' });
    return true;
  }, [fetchData]);

  const reprocessFile = useCallback(async (id: string): Promise<boolean> => {
    // A idempotência é do `ai-kb-ingest`: ele reivindica o arquivo com UPDATE
    // condicional e, quando já concluiu, devolve `idempotent` em vez de criar um
    // segundo artigo para o mesmo documento.
    const { data, error } = await supabase.functions.invoke('ai-kb-ingest', { body: { fileId: id } });
    if (error) {
      const httpStatus = (error as { context?: { status?: number } }).context?.status;
      fetchData();
      if (httpStatus === 409) {
        toast({ title: 'Documento em processamento', description: 'Aguarde a conclusão atual antes de reprocessar.' });
        return false;
      }
      toast({ title: 'Falha ao reprocessar', description: error.message, variant: 'destructive' });
      return false;
    }

    const outcome = data as { status?: string; idempotent?: boolean } | null;
    fetchData();
    if (outcome?.status === 'completed') {
      toast({
        title: outcome.idempotent ? 'Documento já processado' : 'Documento processado',
        description: outcome.idempotent ? 'Nada a refazer: o documento já está no contexto da IA.' : 'Disponível para a IA.',
      });
      return true;
    }
    if (outcome?.status === 'unsupported') {
      toast({ title: 'Sem texto extraível', description: 'Este formato não entra no contexto da IA.', variant: 'destructive' });
      return false;
    }
    toast({ title: 'Falha ao reprocessar', description: 'O documento não entrou no contexto da IA.', variant: 'destructive' });
    return false;
  }, [fetchData]);

  return { articles, files, loading, error, fetchData, saveArticle, deleteArticle, uploadFile, deleteFile, reprocessFile };
}
