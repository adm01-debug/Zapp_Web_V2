import { useState, useEffect, useCallback } from 'react';
import { ContactService } from '@/services/contact.service';
import { log } from '@/lib/logger';

export interface CustomField {
  id: string;
  contact_id: string;
  field_name: string;
  field_value: string | null;
  field_type: string;
  created_at: string;
  updated_at: string;
}

export function useContactCustomFields(contactId: string | undefined) {
  const [fields, setFields] = useState<CustomField[]>([]);
  // Começa carregando quando já há contato: sem isso a tela mostra "vazio" no
  // primeiro quadro, antes do efeito disparar a leitura.
  const [isLoading, setIsLoading] = useState(Boolean(contactId));
  // Falha de leitura exposta à tela: antes só ia para o log e a lista ficava
  // vazia, indistinguível de "nenhum campo".
  const [isError, setIsError] = useState(false);

  const fetchFields = useCallback(async () => {
    if (!contactId) return;
    setIsLoading(true);
    setIsError(false);
    try {
      const { data, error } = await ContactService.fetchCustomFields(contactId);
      if (error) throw error;
      setFields((data || []) as CustomField[]);
    } catch (err) {
      log.error('Error fetching custom fields:', err);
      setIsError(true);
    } finally {
      setIsLoading(false);
    }
  }, [contactId]);

  useEffect(() => {
    fetchFields();
  }, [fetchFields]);

  const addField = useCallback(async (fieldName: string, fieldValue: string, fieldType = 'text') => {
    if (!contactId) return;
    try {
      const { error } = await ContactService.upsertCustomField({
        contact_id: contactId,
        field_name: fieldName,
        field_value: fieldValue,
        field_type: fieldType,
      });
      if (error) throw error;
      await fetchFields();
    } catch (err) {
      log.error('Error adding custom field:', err);
      throw err;
    }
  }, [contactId, fetchFields]);

  const removeField = useCallback(async (fieldId: string) => {
    try {
      const { data, error } = await ContactService.deleteCustomField(fieldId);
      if (error) throw error;
      // Com a RLS bloqueando, o delete afeta zero linhas SEM erro: sem esta checagem a
      // tela tirava o campo e dizia "removido" com o registro ainda no banco.
      if (!data || data.length === 0) {
        throw new Error('Nada foi removido: o campo pode ter sido apagado por outra pessoa ou você não tem permissão.');
      }
      setFields(prev => prev.filter(f => f.id !== fieldId));
    } catch (err) {
      log.error('Error removing custom field:', err);
      throw err;
    }
  }, []);

  return { fields, isLoading, isError, addField, removeField, refetch: fetchFields };
}
