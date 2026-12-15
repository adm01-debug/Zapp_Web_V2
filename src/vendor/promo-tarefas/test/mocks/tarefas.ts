/**
 * Harness compartilhado dos testes do domínio de Tarefas.
 *
 * Os dois arquivos de teste (o hook `useMyWorkItems` e o `TasksModule`) precisam
 * exatamente do mesmo mock do cliente Supabase. Ficando em um lugar só, não há
 * duplicação de código novo (o gate do SonarCloud limita a 3% no código novo).
 *
 * O builder encadeável reaproveita `createQueryBuilder` de `./supabase` em vez de
 * reimplementá-lo: um builder para leitura (`select`) e outro para escrita
 * (`insert`/`update`/`upsert`), o que permite testar rollback de mutation.
 *
 * IMPORTANTE: importe este módulo ANTES do módulo sob teste. Os `vi.mock` abaixo
 * são registrados no momento do import.
 */
import { vi } from 'vitest';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createQueryBuilder } from './supabase';
import { registrarAdaptadorTarefas } from '../../adapter';
import { criarFonteConversationTasks, criarNotificacoesSupabase } from '../../adapters/supabaseConversationTasks';

/** Espiões compartilhados: substituem o Supabase/sonner/undoToast/useAuth.
 *
 *  Não usa `vi.hoisted`: este módulo é avaliado antes do módulo sob teste (o
 *  import vem primeiro no arquivo de teste), então os `vi.mock` abaixo já
 *  encontram os espiões prontos quando o Vitest chama os factories. */
export const supabaseMock = {
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
  undoToast: vi.fn(),
  auth: vi.fn(),
  from: vi.fn(),
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  upsert: vi.fn(),
  channel: vi.fn(),
  removeChannel: vi.fn(),
};

vi.mock('sonner', () => ({ toast: supabaseMock.toast }));
vi.mock('../../lib/undoToast', () => ({ undoToast: supabaseMock.undoToast }));
// promo-tarefas: o banco entra pelo adaptador. O harness registra o adaptador
// de referência (`conversation_tasks`) sobre o MESMO cliente falso que o Zapp
// mockava em `@/integrations/supabase/client`, e o usuário vem do mesmo espião
// que fazia o papel de `useAuth` — as asserções dos testes não mudam.
const clienteFalso = {
  from: (table: string) => supabaseMock.from(table),
  channel: (name: string) => supabaseMock.channel(name),
  removeChannel: (ch: unknown) => supabaseMock.removeChannel(ch),
};
registrarAdaptadorTarefas({
  fonte: criarFonteConversationTasks(clienteFalso),
  notificacoes: criarNotificacoesSupabase(clienteFalso),
  useUsuarioId: () => (supabaseMock.auth() as { profile?: { id?: string } } | undefined)?.profile?.id ?? '',
});

/** O que o cliente falso devolve numa consulta. */
export type MockResult = { data?: unknown; error?: unknown };

let selectResult: MockResult = { data: [], error: null };
let writeResult: MockResult = { error: null };

/** O que a próxima leitura (`select`) devolve. */
export function setSelectResult(result: MockResult) { selectResult = result; }
/** O que a próxima escrita (`insert`/`update`/`upsert`) devolve. */
export function setWriteResult(result: MockResult) { writeResult = result; }

/** Último builder de LEITURA criado pelo cliente falso.
 *
 *  Permite ao teste conferir os filtros que o hook mandou para o PostgREST
 *  (`.or(...)`, `.not(...)`, `.order(...)`), que é onde moram as regras de
 *  negócio da query — sem isso só o `select` ficava observável. */
let ultimaLeitura: Record<string, ReturnType<typeof vi.fn>> | null = null;
export function getUltimaLeitura() { return ultimaLeitura; }

/** Zera os espiões e reinstala o cliente falso. Chamar em `beforeEach`. */
export function resetSupabaseMock() {
  vi.clearAllMocks();
  ultimaLeitura = null;
  selectResult = { data: [], error: null };
  writeResult = { error: null };
  supabaseMock.auth.mockReturnValue({ profile: { id: 'u1' } });
  supabaseMock.channel.mockReturnValue({
    on: vi.fn().mockReturnThis(),
    subscribe: vi.fn().mockReturnValue({ unsubscribe: vi.fn() }),
  });
  supabaseMock.from.mockImplementation(() => {
    const leitura = createQueryBuilder(selectResult.data ?? null, selectResult.error ?? null);
    ultimaLeitura = leitura;
    // `data` na escrita é o que um `.update(...).select()` devolve (linhas
    // afetadas) — é o que permite testar que uma reversão de 0 linhas não passa
    // como sucesso (R2-MOD-053). Sem `.data` o padrão continua `null`.
    const escrita = createQueryBuilder(writeResult.data ?? null, writeResult.error ?? null);
    return {
      select: (cols: string) => { supabaseMock.select(cols); return leitura; },
      insert: (row: unknown) => { supabaseMock.insert(row); return escrita; },
      update: (patch: unknown) => { supabaseMock.update(patch); return escrita; },
      upsert: (rows: unknown, opts: unknown) => {
        supabaseMock.upsert(rows, opts);
        return escrita;
      },
    };
  });
}

/** `QueryClient` de teste (sem retry, sem cache entre casos). */
export function makeQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
}

/** Wrapper de `renderHook` com o `QueryClientProvider`. */
export function makeWrapper(qc: QueryClient) {
  return ({ children }: { children: React.ReactNode }) =>
    React.createElement(QueryClientProvider, { client: qc }, children);
}

/** Linha de `conversation_tasks` como o banco devolve (contato embutido incluso). */
export function makeTaskRow(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 't1',
    title: 'Ligar para o cliente',
    description: null,
    status: 'todo',
    priority: 'medium',
    due_date: null,
    remind_at: null,
    notified_at: null,
    waiting_reason: null,
    position: 0,
    started_at: null,
    status_changed_at: '2026-09-29T10:00:00.000Z',
    completed_at: null,
    contact_id: null,
    created_by: 'u1',
    assigned_to: 'u1',
    created_at: '2026-09-29T10:00:00.000Z',
    updated_at: '2026-09-29T10:00:00.000Z',
    contact: null,
    ...over,
  };
}
