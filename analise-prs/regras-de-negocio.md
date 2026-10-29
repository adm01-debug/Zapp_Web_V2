# Regras de Negócio Vigentes — Zapp Web V2

**Gerado em:** 2026-10-29  
**main SHA referência:** `a1b27118dadf6156e6460708270650551fb25124`  
**Fonte principal:** CLAUDE.md, `supabase/migrations/`, `src/types/`, `src/hooks/`

---

## 1. Contatos Visíveis

**Critério canônico** (fonte: CLAUDE.md seção "Contatos — critério de contato visível"):

```sql
deleted_at IS NULL
AND is_lid_legacy = false
AND phone ~ '^[0-9]{10,15}$'
```

- Implementado em `search_contacts(..., include_legacy boolean DEFAULT false)` e `contacts_count_by_type(include_legacy boolean DEFAULT false)` — migration `20260930450000_contacts_include_legacy_filter.sql`
- Frontend: toggle "Mostrar legados" lê `localStorage` key `contact-show-legacy`; quando falso passa `include_legacy: false` (default)
- Hook frontend: `useContactsKpi(includeLegacy)` — `src/hooks/crm/contactsAggregates.ts` (constante `CONTACT_VISIBLE_PHONE_PATTERN`)
- Mudar critério = mudar **três** artefatos juntos: migration + constante + `scripts/db-audit/contacts-legacy-visibility.test.sh`

---

## 2. Autenticação e Roles

### Roles válidos (profiles.role)

Fonte: migration `20260830060000_fix_profiles_role_check_add_special_agent.sql`:

```sql
-- CHECK: profiles_role_check
role IN ('admin', 'supervisor', 'agent', 'special_agent')
```

- `admin` — acesso total, vê PII (email, telefone) em `team_profiles` via `is_admin(auth.uid())`
- `supervisor` — equivalente a admin para maioria das operações (`is_admin_or_supervisor()`)
- `agent` — acesso restrito, vê apenas conversas atribuídas
- `special_agent` — adicionado em F04 (20260830060000); comportamento igual a `agent` por padrão

### Funções de autorização

Fonte: `supabase/migrations/` (múltiplas):
- `public.is_admin(uid)` — verifica role = 'admin'
- `public.is_admin_or_supervisor(uid)` — verifica role IN ('admin','supervisor')
- Usadas em RLS de `talkx_campaigns`, `gamification`, `contact_notes`, `scheduled_report_configs`

### Autenticação web

- Email/senha via Supabase Auth
- WebAuthn (passkey) — edge function `webauthn`; anon proibida de INSERT em `webauthn_credentials` (migration `20261016200000_revoke_passkey_anon_insert.sql`, `20261016230000_revoke_passkey_anon_excessive_grants.sql`)
- MFA — `src/hooks/auth/useMFA.ts`
- Password reset — edge function `approve-password-reset`; detect-new-device — `detect-new-device`

---

## 3. Status de Conversas (FSM)

**Valores canônicos** — fonte: `src/types/chat.ts:10` + migration `20260929560000`:

```typescript
export const CONVERSATION_STATUSES = [
  'open', 'pending', 'waiting', 'resolved', 'closed', 'archived'
] as const;
```

- FSM enforçado pelo trigger `enforce_conversation_status_transition` (migration `20260929560000`)
- Fonte única — espelha `CHECK chk_conversation_status_values` no banco
- **Regra crítica:** PR que adiciona um status fora deste array sem migration correspondente é regressão

---

## 4. TalkX / Campanhas

### Status de campanhas

Fonte: migration `20260929600000_multiplix_send_engine_fixes.sql`:

```sql
CHECK (status IN ('draft','scheduled','sending','paused','completed',
                  'completed_with_failures','failed','cancelled'))
```

- Campanha só pode ser editada quando `status IN ('draft','scheduled')` — enforçado por triggers em `20260930360000`, `20260930420000`, `20261003222707`
- Pausa: `status IN ('draft','scheduled','sending','paused')` para operações de pausa

### Status de templates

Fonte: migration `20260908120000_talkx_segments_templates_events.sql:48`:

```sql
CONSTRAINT talkx_templates_status_check CHECK (status IN ('draft','review','approved'))
```

### Status de segmentos

```sql
CONSTRAINT talkx_segments_status_check CHECK (status IN ('active','inactive'))
```

### Blacklist / Supressão

Fonte: migration `20260908120000_talkx_segments_templates_events.sql:92`:

```sql
CONSTRAINT talkx_blacklist_origin_check CHECK (origin IN ('manual','optout','system','lgpd','list'))
```

- Migrations de supressão adicional: `20261009071216_talkx_suppression_read_rpcs.sql` — status de supressão: `('suprimido','expirado','removido','todos')`
- Migrations pendentes em produção: `20261015172527_security_alerts_self_select.sql`, `20261011003007_talkx_blacklist_audit_trilha_guarda.sql` (registradas no progresso.json como migrations_pendentes)

### Audience source de campanhas

```sql
CHECK (audience_source IN ('contacts','segment','crm360'))
```

### Speed profile de campanhas

```sql
CHECK (speed_profile IN ('slow','moderate','fast'))
```

### RLS de campanhas

- Owner/responsible: admin ou supervisor pode ver todas; agent vê apenas campanhas onde é responsável
- Fonte: migration `20261002421230_talkx_audience_snapshot.sql:298` — `is_admin_or_supervisor(auth.uid())`

---

## 5. Migrations Recentes (últimas 20 — fonte: `supabase/migrations/`)

| Version | Descrição |
|---|---|
| `20261016150000` | connection_alert_preferences: policy DELETE |
| `20261016170000` | fix security definer search_path |
| `20261016180000` | set trusted domains GUC |
| `20261016190000` | fix security definer search_path batch 2 |
| `20261016200000` | revoke passkey anon INSERT |
| `20261016220000` | fix domain case sensitivity |
| `20261016230000` | revoke passkey anon excessive grants |
| `20261016240000` | search_events RLS decision |
| `20261016250000` | revoke anon write grants all tables |
| `20261019000001` | grant multiplix audiences validate shared roles |
| `20261019010001` | grant multiplix audiences validate shared roles (v2) |
| `20261020190001` | talk_me search hardening |
| `20261026090300` | revoke multiplix anon public execute |
| `20261026130300` | copilot_feedback (nova tabela) |
| `20261026140300` | copilot_feedback RLS fix |
| `20261026150300` | copilot_feedback created_by nullable |
| `20261026160000` | restore RLS security_alerts + talkx_blacklist |
| `20261026190300` | saved_filters_inbox limites |
| `20261026200000` | contact_notes.is_pinned (aditiva, sem backfill) |
| `20261026210000` | dashboard_kpi nova assinatura com p_from/p_until |

**Regra:** PR com migration deve ser aditiva (sem DROP, RENAME, ALTER TYPE destrutivo, DELETE/UPDATE em massa). Migrations `20261015172527` e `20261011003007` ainda pendentes de apply em produção.

---

## 6. Edge Functions

Fonte: `supabase/functions/` — 87 funções. Principais por domínio:

| Domínio | Funções |
|---|---|
| WhatsApp/Evolution | `evolution-api`, `evolution-sync`, `evolution-webhook`, `whatsapp-webhook` |
| IA | `ai-auto-tag`, `ai-classify-tickets`, `ai-conversation-analysis`, `ai-conversation-summary`, `ai-enhance-message`, `ai-suggest-reply`, `ai-transcribe-audio`, `ai-proxy`, `ai-kb-ingest` |
| TalkX | `talkx-ai`, `talkx-link`, `talkx-report`, `talkx-scheduler`, `talkx-send`, `talkx-storage-purge` |
| ElevenLabs (voz) | `elevenlabs-agent-token`, `elevenlabs-dialogue`, `elevenlabs-tts`, `elevenlabs-tts-stream`, `elevenlabs-sts`, `elevenlabs-sfx`, `elevenlabs-scribe-token`, `elevenlabs-voice-design` |
| Gmail | `gmail-cron-sync`, `gmail-oauth`, `gmail-send`, `gmail-sync`, `gmail-webhook` |
| Auth | `auth-login`, `create-user`, `invite-user`, `webauthn`, `approve-password-reset`, `detect-new-device`, `revoke-auth-sessions` |
| Multiplix | `multiplix-audience`, `multiplix-dispatch`, `multiplix-send`, `multiplix-voices` |
| Infra/Util | `health`, `status`, `metrics`, `csp-report`, `webhook-diagnostic`, `connection-health-check`, `message-delivery` |

**Regra crítica:** PR que altera edge function deve ter testes passando e não afrouxar autenticação. Deploy automático quando push em `main` altera `supabase/functions/` ou `supabase/config.toml`.

---

## 7. Enums / Tipos TypeScript Relevantes

Fonte: `src/types/chat.ts`, `src/types/auth.ts`, migrations:

| Tipo | Valores | Fonte |
|---|---|---|
| `ConversationStatus` | `open`, `pending`, `waiting`, `resolved`, `closed`, `archived` | `src/types/chat.ts:10` |
| `profiles.role` | `admin`, `supervisor`, `agent`, `special_agent` | migration `20260830060000` |
| Campaign `status` | `draft`, `scheduled`, `sending`, `paused`, `completed`, `completed_with_failures`, `failed`, `cancelled` | migration `20260929600000` |
| Template `status` | `draft`, `review`, `approved` | migration `20260908120000` |
| Segment `status` | `active`, `inactive` | migration `20260908120000` |
| Blacklist `origin` | `manual`, `optout`, `system`, `lgpd`, `list` | migration `20260908120000` |
| Campaign `audience_source` | `contacts`, `segment`, `crm360` | migration `20260908120000` |
| Campaign `speed_profile` | `slow`, `moderate`, `fast` | migration `20260908120000` |

**Regra:** PR que adiciona ou remove valor de enum sem migration correspondente é regressão.

---

## 8. Regras de Merge do Repositório

Fonte: CLAUDE.md seção "Perímetro do GitHub":

| Campo | Valor |
|---|---|
| Required checks (6) | `🔍 Lint & TypeCheck`, `🧪 Unit Tests`, `🏗️ Build`, `🔒 Security Audit`, `Contrato DB offline`, `🎭 E2E Tests (Playwright)` |
| `strict` | `true` (branch deve estar em dia com main) |
| `enforce_admins` | `true` |
| Método de merge | squash only (`allow_squash_merge=true`, outros `false`) |
| `allow_auto_merge` | `true` |
| `delete_branch_on_merge` | `true` |

**Único teste tolerado em falha no main atual:** `src/__tests__/rlsSchemaGuard.test.ts` — aguarda migrations `20261015172527` e `20261011003007` em produção.

---

## 9. Banco de Dados Oficial

| Campo | Valor |
|---|---|
| Projeto Supabase | `tnnnlkbymytvtqngbbqh` |
| PostgreSQL | 17.6 |
| MCP | `SUPABASE - ZAPP WEB V2 - MCP` |

**Bancos proibidos de escrita:** `uqysyzndkfiwfztbqvsl` (Lovable legado), `vpkmqeumtxhrwgawxdrl` (read-only).

---

## 10. Regras de Segurança Recentes

Fonte: migrations `20261016*`:
- **anon não pode escrever** em nenhuma tabela pública (migration `20261016250000_revoke_anon_write_grants_all_tables.sql`)
- **passkey**: anon não pode INSERT em `webauthn_credentials` (`20261016200000`) nem tem grants excessivos (`20261016230000`)
- **security definer**: todas as funções devem ter `SET search_path = public,pg_catalog` (`20261016170000`, `20261016190000`)
- **domínios confiáveis**: case-insensitive, configurados via GUC (`20261016180000`, `20261016220000`)

**Regra crítica:** PR que concede `anon` acesso de escrita a qualquer tabela é regressão de segurança — não mergear.
