# 🛡️ ZAPP-WEB — Política de Retenção de Dados (LGPD)

**Versão:** 1.0  
**Data:** 2026-04-11  
**Autor:** Claude AI — Compliance Agent  
**Status:** Aprovado  
**Base Legal:** Lei 13.709/2018 (LGPD) + GDPR (referência)

---

## 1. OBJETIVO

Estabelecer as diretrizes de retenção, arquivamento e exclusão de dados pessoais no sistema ZAPP-WEB, em conformidade com a Lei Geral de Proteção de Dados (LGPD).

---

## 2. ESCOPO

**Aplica-se a:**
- Todos os dados pessoais tratados pelo sistema
- Usuários internos (atendentes, supervisores, administradores)
- Titulares externos (contatos/clientes via WhatsApp)
- Dados em trânsito, em processamento e em repouso

**Sistemas abrangidos:**
- Supabase `tnnnlkbymytvtqngbbqh` (banco principal)
- Supabase `pgxfvjmuubtbowutlide` (CRM externo)
- Storage buckets (avatars, audio-messages, whatsapp-media)

---

## 3. DEFINIÇÕES

| Termo | Definição |
|-------|------------|
| **Dado Pessoal** | Informação relacionada a pessoa natural identificada ou identificável |
| **Dado Sensível** | Origem racial/étnica, opinião política, dados de saúde, etc. |
| **Titular** | Pessoa natural a quem se referem os dados |
| **Controlador** | Quem decide sobre o tratamento (empresa cliente) |
| **Operador** | Quem trata dados em nome do controlador (ZAPP-WEB) |
| **Retenção** | Período de armazenamento dos dados |
| **Anonimização** | Remoção de atributos identificadores |
| **Exclusão Lógica** | Soft delete (campo deleted_at) |
| **Exclusão Física** | Remoção definitiva do banco |

---

## 4. TABELA DE RETENÇÃO

### 4.1 Dados de Atendimento

| Tabela | Tipo de Dado | Retenção | Base Legal | Ação após Prazo |
|--------|--------------|----------|------------|------------------|
| `contacts` | Pessoal | 2 anos* | Legítimo interesse | Anonimizar |
| `messages` | Pessoal + Comunicação | 2 anos* | Legítimo interesse | Anonimizar |
| `contact_notes` | Pessoal | 2 anos* | Legítimo interesse | Excluir |
| `contact_tags` | Metadata | 2 anos* | Legítimo interesse | Excluir |
| `csat_surveys` | Feedback | 2 anos | Legítimo interesse | Anonimizar |
| `conversation_analyses` | Analítico | 2 anos | Legítimo interesse | Anonimizar |
| `copilot_sessions` | Copiloto RADAR (sessão do atendente) | **Sem prazo próprio** — ver 4.1.1 | Legítimo interesse | Excluir (hard delete) junto com o contato |
| `copilot_insights` | Copiloto RADAR (insight gerado) | **Sem prazo próprio** — ver 4.1.1 | Legítimo interesse | Excluído em cascata via `copilot_sessions` |
| `copilot_feedback` | Copiloto RADAR (feedback do atendente) | **Sem prazo próprio** — ver 4.1.1 | Legítimo interesse | Excluir (hard delete) junto com o contato |
| `copilot_help_requests` | Copiloto RADAR (pedido de ajuda) | **Sem prazo próprio** — ver 4.1.1 | Legítimo interesse | Excluir (hard delete) junto com o contato |
| `copilot_outcomes` | Copiloto RADAR (resultado/venda) | **Sem prazo próprio** — ver 4.1.1 | Legítimo interesse | Excluir (hard delete) junto com o contato |

*Contado a partir do último contato ativo

### 4.1.1 Dados do Copiloto RADAR — sem retenção separada (fecha CV-115 / CV-019)

O Copiloto RADAR (`copilot_sessions`, `copilot_feedback`, `copilot_help_requests`, `copilot_outcomes`
e, em cascata, `copilot_insights`) **não tem prazo de retenção próprio**: esses dados são apagados
(hard delete, não anonimização) no mesmo ato em que o contato é excluído, dentro das funções
`public.delete_contact(uuid)`/`public.delete_contacts(uuid[])` (`SECURITY DEFINER`), na mesma
chamada/transação que marca `contacts.deleted_at`.

- Até 29/11/2026 (item CV-115 do audit `funcionalidades-pendentes-2026-11-28/12-planos-novos-produto.md`,
  P0): `contact_id` dessas 4 tabelas **não tinha FK** para `contacts`, e como a exclusão de contato é
  *sempre* soft-delete (`UPDATE contacts SET deleted_at = now()`, nunca um `DELETE` real), um
  `ON DELETE CASCADE` nunca dispararia de qualquer forma — a lacuna só podia ser fechada dentro das
  próprias RPCs de exclusão.
- Corrigido pela migration `supabase/migrations/20261129200100_cv115_delete_contact_apaga_radar.sql`:
  `delete_contact`/`delete_contacts` passaram a `DELETE FROM` as 4 tabelas pelo(s) `contact_id`
  efetivamente excluído(s), logo após o `UPDATE` que marca `deleted_at`. `copilot_sessions` já leva
  `copilot_insights` pela FK `ON DELETE CASCADE` existente (`copilot_insights.session_id →
  copilot_sessions.id`). A lógica de permissão (quem pode excluir) e o contrato de retorno das duas
  funções não mudaram.
- CV-019 (plano `docs/plans/PLANO_COPILOTO_VENDAS_AO_VIVO_150_ETAPAS_2026-10-16.md`) pedia "job que
  apaga insights e textos de feedback acima do prazo D5": como a exclusão do contato já apaga tudo do
  RADAR daquele contato, não existe janela separada D5 a vencer — o prazo é o mesmo da exclusão do
  contato, não um cron próprio.

### 4.2 Dados de Usuários Internos

| Tabela | Tipo de Dado | Retenção | Base Legal | Ação após Prazo |
|--------|--------------|----------|------------|------------------|
| `profiles` | Pessoal + Profissional | 5 anos* | Contrato | Anonimizar |
| `user_sessions` | Log de acesso | 90 dias | Segurança | Excluir |
| `user_devices` | Fingerprint | 90 dias | Segurança | Excluir |
| `login_attempts` | Log de segurança | 90 dias | Segurança | Excluir |
| `passkey_credentials` | Autenticação | 5 anos* | Contrato | Excluir |
| `mfa_sessions` | Autenticação | 30 dias | Segurança | Excluir |

*Contado a partir da inativação do usuário

### 4.3 Dados de Operação

| Tabela | Tipo de Dado | Retenção | Base Legal | Ação após Prazo |
|--------|--------------|----------|------------|------------------|
| `audit_logs` | Auditoria | 5 anos | Obrigação legal | Arquivar |
| `campaigns` | Operacional | 2 anos | Legítimo interesse | Excluir |
| `campaign_contacts` | Operacional | 2 anos | Legítimo interesse | Excluir |
| `scheduled_messages` | Operacional | 90 dias | Legítimo interesse | Excluir |
| `chatbot_executions` | Operacional | 90 dias | Legítimo interesse | Excluir |
| `voice_command_logs` | Log de comando de voz (transcrição) | 90 dias | Legítimo interesse | Excluir |

### 4.4 Dados de Segurança

| Tabela | Tipo de Dado | Retenção | Base Legal | Ação após Prazo |
|--------|--------------|----------|------------|------------------|
| `blocked_ips` | Segurança | 1 ano | Segurança | Excluir |
| `rate_limit_logs` | Segurança | 30 dias | Segurança | Excluir |
| `security_alerts` | Segurança | 5 anos | Segurança | Arquivar |
| `password_reset_requests` | Segurança | 30 dias | Segurança | Excluir |

### 4.5 Mídias (Storage)

| Bucket | Tipo | Retenção | Ação |
|--------|------|----------|------|
| `avatars` | Imagem perfil | 5 anos* | Excluir |
| `audio-messages` | Áudio WhatsApp | 2 anos | Excluir |
| `whatsapp-media` | Mídia geral | 2 anos | Excluir |

---

## 5. PROCEDIMENTOS DE EXCLUSÃO

### 5.1 Exclusão Lógica (Soft Delete)

Para dados que podem ser recuperados:

```sql
-- Soft delete de contato
UPDATE contacts
SET 
  deleted_at = NOW(),
  status = 'deleted'
WHERE id = '<contact_id>';
```

**Copiloto RADAR:** o soft delete acima não é feito via SQL direto em produção — é feito pelas RPCs
`public.delete_contact`/`public.delete_contacts`, que, na mesma chamada, já fazem o hard delete dos
dados do RADAR daquele contato (`copilot_sessions`, `copilot_feedback`, `copilot_help_requests`,
`copilot_outcomes`, e `copilot_insights` em cascata). Ver 4.1.1.

### 5.2 Anonimização

Para dados que devem perder identificabilidade:

```sql
-- Anonimizar contato (manter para análise)
UPDATE contacts
SET
  name = 'Anonimizado',
  phone = CONCAT('+55', SUBSTRING(phone FROM 4 FOR 2), '*****', RIGHT(phone, 4)),
  email = NULL,
  avatar_url = NULL,
  notes = NULL,
  company = NULL,
  surname = NULL,
  nickname = NULL,
  job_title = NULL,
  anonymized_at = NOW()
WHERE id = '<contact_id>';
```

### 5.3 Exclusão Física (Hard Delete)

Para dados que devem ser removidos completamente:

```sql
-- Excluir permanentemente (cascata configurada)
DELETE FROM contacts WHERE id = '<contact_id>';
```

### 5.4 Purge Automático (Cron Job)

```sql
-- Executar semanalmente via pg_cron ou Edge Function

-- 1. Limpar rate_limit_logs > 30 dias
DELETE FROM rate_limit_logs 
WHERE created_at < NOW() - INTERVAL '30 days';

-- 2. Limpar login_attempts > 90 dias
DELETE FROM login_attempts 
WHERE created_at < NOW() - INTERVAL '90 days';

-- 3. Limpar user_sessions > 90 dias
DELETE FROM user_sessions 
WHERE created_at < NOW() - INTERVAL '90 days';

-- 4. Limpar user_devices > 90 dias (sem login recente)
DELETE FROM user_devices 
WHERE last_used_at < NOW() - INTERVAL '90 days';

-- 5. Limpar mfa_sessions > 30 dias
DELETE FROM mfa_sessions 
WHERE created_at < NOW() - INTERVAL '30 days';

-- 6. Limpar password_reset_requests > 30 dias
DELETE FROM password_reset_requests 
WHERE created_at < NOW() - INTERVAL '30 days';

-- 7. Limpar voice_command_logs > 90 dias (log de comando de voz)
--    Função de expurgo em lote, repetível: cada chamada apaga em lotes de até p_limit
--    linhas vencidas (teto de 100 lotes por chamada); chamar de novo até retornar
--    deleted = 0. Só service_role executa.
--    p_retention_days é opcional (default 90): omitido ou NULL, vale 90.
SELECT public.purge_voice_command_logs(p_retention_days => 90, p_limit => 1000);
```

**Auditoria do item 7 (o que auditar e como demonstrar):**
- O que auditar: (a) transcrição/resposta acima de 2000 caracteres são recusadas;
  (b) o titular apaga SOMENTE os próprios registros (DELETE de outro retorna 0 linhas);
  (c) o expurgo remove só linhas com mais de 90 dias, em lote e de forma repetível;
  (d) só `service_role` executa o expurgo.
- Como demonstrar: rodar `supabase/tests/voice_command_logs_lgpd.sql` no banco local
  descartável da tarefa (`zapp-db-local psql -v ON_ERROR_STOP=1 . <nome-do-banco> < supabase/tests/voice_command_logs_lgpd.sql`);
  a saída termina em `OK — voice_command_logs_lgpd: todas as provas (T1..T13) passaram`.
  A prova roda em transação com ROLLBACK e exercita os papéis reais
  (`authenticated` com `request.jwt.claims`, `anon`, `service_role`).

---

## 6. DIREITOS DOS TITULARES

### 6.1 Direito de Acesso (Art. 18, II)

```sql
-- Exportar todos os dados de um titular
SELECT * FROM contacts WHERE phone = '+5511999999999';
SELECT * FROM messages WHERE contact_id = '<contact_id>';
SELECT * FROM contact_notes WHERE contact_id = '<contact_id>';
SELECT * FROM csat_surveys WHERE contact_id = '<contact_id>';
```

### 6.2 Direito de Correção (Art. 18, III)

Implementado via interface de edição de contatos.

### 6.3 Direito de Exclusão (Art. 18, VI)

```sql
-- Atender solicitação de exclusão
-- 1. Verificar se não há obrigação legal de manter
-- 2. Executar anonimização ou exclusão
-- 3. Registrar em audit_logs

INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details)
VALUES (
  auth.uid(),
  'LGPD_EXCLUSION_REQUEST',
  'contact',
  '<contact_id>',
  '{"reason": "Solicitação do titular", "date": "2026-04-11"}'
);
```

### 6.4 Direito de Portabilidade (Art. 18, V)

Exportar dados em formato estruturado (JSON/CSV):

```typescript
// Edge Function: export-user-data
export async function exportUserData(phone: string) {
  const contacts = await supabase.from('contacts').select('*').eq('phone', phone);
  const messages = await supabase.from('messages').select('*').eq('contact_id', contacts.data[0].id);
  
  return {
    exported_at: new Date().toISOString(),
    format: 'JSON',
    data: { contacts: contacts.data, messages: messages.data }
  };
}
```

---

## 7. AUDITORIA E REGISTRO

### 7.1 Eventos a Registrar

| Evento | Tabela de Log | Retenção |
|--------|---------------|----------|
| Criação de contato | audit_logs | 5 anos |
| Edição de dados pessoais | audit_logs | 5 anos |
| Exclusão de contato | audit_logs | 5 anos |
| Acesso a dados | audit_logs | 5 anos |
| Exportação de dados | audit_logs | 5 anos |
| Solicitação LGPD | audit_logs | 5 anos |
| Purge automático | audit_logs | 5 anos |

### 7.2 Campos Obrigatórios no Log

```typescript
interface AuditLogEntry {
  id: string;
  user_id: string;           // Quem executou
  action: string;            // LGPD_*, CRUD_*
  entity_type: string;       // contact, message, etc.
  entity_id: string;         // ID do registro
  details: {
    reason?: string;         // Motivo da ação
    legal_basis?: string;    // Base legal
    requester?: string;      // Solicitante (se externo)
    previous_values?: any;   // Valores antes da alteração
  };
  ip_address: string;
  user_agent: string;
  created_at: timestamp;
}
```

---

## 8. IMPLEMENTAÇÃO TÉCNICA

### 8.1 Migration: Adicionar Campos LGPD

```sql
-- Migration: add_lgpd_fields
ALTER TABLE contacts 
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS anonymized_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS consent_given_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS consent_revoked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS data_retention_override INTERVAL;

-- Index para queries de purge
CREATE INDEX IF NOT EXISTS idx_contacts_deleted_at 
  ON contacts (deleted_at) WHERE deleted_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_contacts_anonymized_at 
  ON contacts (anonymized_at) WHERE anonymized_at IS NOT NULL;
```

### 8.2 Edge Function: LGPD Purge Scheduler

```typescript
// supabase/functions/lgpd-purge/index.ts
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

Deno.serve(async () => {
  const results = {
    rate_limit_logs: 0,
    login_attempts: 0,
    user_sessions: 0,
    mfa_sessions: 0,
  }
  
  // Purge rate_limit_logs > 30 days
  const { count: rl } = await supabase
    .from('rate_limit_logs')
    .delete()
    .lt('created_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())
  results.rate_limit_logs = rl || 0
  
  // ... outras tabelas
  
  // Log da execução
  await supabase.from('audit_logs').insert({
    action: 'LGPD_AUTOMATIC_PURGE',
    entity_type: 'system',
    details: results
  })
  
  return new Response(JSON.stringify(results), {
    headers: { 'Content-Type': 'application/json' }
  })
})
```

---

## 9. CHECKLIST DE CONFORMIDADE

### Implementação Técnica
- [ ] Campos LGPD adicionados às tabelas
- [ ] Indexes para queries de purge
- [ ] Edge Function de purge automático
- [ ] Cron job configurado (semanal)
- [ ] Função de exportação de dados
- [ ] Função de anonimização

### Processos
- [ ] Procedimento de resposta a solicitações LGPD
- [ ] SLA de atendimento (15 dias úteis)
- [ ] Canal de contato do DPO
- [ ] Treinamento da equipe

### Documentação
- [ ] Política de privacidade atualizada
- [ ] Termos de uso atualizados
- [ ] Registro de atividades de tratamento
- [ ] RIPD (Relatório de Impacto)

---

## 10. CONTATO DPO

| Função | Responsável | Contato |
|--------|-------------|----------|
| DPO (Encarregado) | [A definir] | dpo@empresa.com.br |
| Suporte LGPD | Equipe | lgpd@empresa.com.br |

---

## 11. HISTÓRICO DE REVISÕES

| Versão | Data | Autor | Alterações |
|--------|------|-------|------------|
| 1.0 | 2026-04-11 | Claude AI | Versão inicial |
| 1.1 | 2026-11-30 | Claude AI | CV-115/CV-019: dados do Copiloto RADAR (`copilot_sessions`, `copilot_feedback`, `copilot_help_requests`, `copilot_outcomes`, `copilot_insights`) documentados sem retenção própria — apagados junto com o contato (seção 4.1.1) |

---

**Documento controlado. Revisão anual obrigatória.**
