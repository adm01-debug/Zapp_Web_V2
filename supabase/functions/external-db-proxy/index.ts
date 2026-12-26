import { createClient } from "npm:@supabase/supabase-js@2.87.1"
import { getCorsHeaders, handleCors, internalErrorResponse } from '../_shared/validation.ts'
import { parseOrReject } from '../_shared/contract-kit.ts'
import { ExternalDbReadSchema, ExternalDbUpdateSchema, readJsonBody } from '../_shared/request-contracts.ts'

function json(body: unknown, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  })
}

// PostgREST/Postgres error codes that signal "external DB not properly wired"
// rather than a real query problem. When these appear, callers should stop
// polling silently instead of showing a red network error in DevTools.
function isInfraError(err: { code?: string; message?: string }) {
  const code = err.code ?? ''
  const msg = (err.message ?? '').toLowerCase()
  return (
    code === 'PGRST116' ||       // PostgREST: relation not found in schema cache
    code === '42P01' ||          // PostgreSQL: undefined table
    code === '42501' ||          // PostgreSQL: permission denied (misconfigured key)
    msg.includes('schema cache') ||
    msg.includes('does not exist') ||
    msg.includes('permission denied')
  )
}

export async function handleExternalDbProxy(req: Request): Promise<Response> {
  const cors = handleCors(req)
  if (cors) return cors

  const corsHeaders = getCorsHeaders(req)

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return json({ error: 'Unauthorized' }, 401, corsHeaders)
    }

    const canonicalUrl = Deno.env.get('SUPABASE_URL')
    const canonicalAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
    if (!canonicalUrl || !canonicalAnonKey) {
      return json({ error: 'Canonical auth is not configured' }, 503, corsHeaders)
    }
    const canonical = createClient(canonicalUrl, canonicalAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authHeader } },
    })
    const { data: userData, error: userError } = await canonical.auth.getUser()
    if (userError || !userData.user) {
      return json({ error: 'Unauthorized' }, 401, corsHeaders)
    }

    // Dedicated secret names (not EXTERNAL_SUPABASE_*): that prefix is
    // owned by crm-integration's deploy-functions.yml preflight, which
    // overwrites EXTERNAL_SUPABASE_URL on every crm-integration/full deploy.
    // Sharing it here silently pointed this proxy at the CRM project while
    // still using the self-hosted (Evolution VPS) anon key, producing 502s.
    const url = Deno.env.get('EVOLUTION_VPS_SUPABASE_URL')
    const key = Deno.env.get('EVOLUTION_VPS_SUPABASE_ANON_KEY')

    // If external DB is not configured, return empty result gracefully
    // (avoids 503 errors that break the UI when the integration is optional)
    if (!url || !key || url.includes('PLACEHOLDER') || !url.startsWith('https://')) {
      return json({ data: [], count: 0, notConfigured: true }, 200, corsHeaders)
    }

    const ext = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false }
    })

    // O payload inteiro é validado antes do papel: nada inválido chega ao banco externo.
    const body = await readJsonBody(req)
    const isUpdate = (body as { action?: unknown } | null | undefined)?.action === 'update'
    const update = isUpdate ? parseOrReject(req, body, ExternalDbUpdateSchema) : null
    if (update?.ok === false) return update.response
    const read = isUpdate ? null : parseOrReject(req, body, ExternalDbReadSchema)
    if (read?.ok === false) return read.response

    // SEC-EDGE_FUNCTIONS-02 (P0): a credencial externa é do SERVIDOR (anon key
    // da VPS Evolution, fora da RLS local), então TODA operação — leitura
    // inclusive — exige papel. A checagem saiu de dentro do `if (action ===
    // 'update')` e passou a valer nas duas pontas. Nenhum consumidor legítimo
    // não-admin foi confirmado (ver relato); o único caminho de `evolution_*`
    // é um hook legado desligado. Falha no RPC nega (fecha).
    const { data: isAdminOrSupervisor, error: roleError } = await canonical.rpc('is_admin_or_supervisor', {
      _user_id: userData.user.id,
    })
    const canManageExternalDb = !roleError && isAdminOrSupervisor === true

    // Mesmo papel exigido para LEITURA e escrita: sem ele, nada é montado nem consultado.
    if (!canManageExternalDb) return json({ error: 'Forbidden' }, 403, corsHeaders)

    // Mutation: update
    if (update) {
      const { table, data, match } = update.data
      const { data: result, error } = await ext.from(table).update(data).eq('id', match.id).select()
      // Z018: não expor código interno de erro PostgREST/Postgres ao cliente.
      if (error) return json({ error: 'External update failed' }, 502, corsHeaders)
      return json({ data: result }, 200, corsHeaders)
    }

    const { table, select, filters, order, limit, offset, countMode } = read!.data

    let query = ext.from(table).select(select || '*', { count: countMode })

    for (const f of filters ?? []) {
      // PostgREST 'in' requires the value wrapped in parentheses:
      // .filter(col, 'in', '(a,b)'). A raw array serializes to 'a,b' and the
      // upstream DB rejects it with 400 "failed to parse filter (in.a,b)".
      const value = f.operator === 'in' && Array.isArray(f.value)
        ? `(${f.value.join(',')})`
        : f.value
      query = query.filter(f.column, f.operator, value)
    }

    if (order) query = query.order(order.column, { ascending: order.ascending ?? true })

    const effectiveLimit = typeof limit === 'number' && Number.isInteger(limit)
      ? Math.min(Math.max(limit, 1), 500)
      : 50
    const effectiveOffset = typeof offset === 'number' && Number.isInteger(offset)
      ? Math.max(offset, 0)
      : 0
    query = query.range(effectiveOffset, effectiveOffset + effectiveLimit - 1)

    const { data: queryData, error: queryError, count } = await query

    if (queryError) {
      // Infra-level errors (table/schema missing, permission denied on key) →
      // treat as "not configured" so the browser DevTools stay clean and callers
      // disable polling silently.
      if (isInfraError(queryError)) {
        return json({ data: [], count: 0, notConfigured: true }, 200, corsHeaders)
      }
      // Z018: não expor código interno de erro PostgREST/Postgres ao cliente.
      return json({ error: 'External query failed' }, 502, corsHeaders)
    }

    return json({
      data: queryData || [],
      count: count ?? (Array.isArray(queryData) ? queryData.length : 0),
    }, 200, corsHeaders)

  } catch (error) {
    // Z020: usar internalErrorResponse — isola logServerError da construção da
    // Response (CodeQL js/stack-trace-exposure) e alinha ao padrão compartilhado.
    return internalErrorResponse(error, req)
  }
}

if (import.meta.main) Deno.serve(handleExternalDbProxy)
