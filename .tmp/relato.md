Especialista: worker (sql) (area-sql-banco)

Cartão de RECON. Entrega = comentário no cartão (id 12886), sem edição de arquivos de código. Levantei a verdade do schema/código para o t_bce8d44b.

O QUE RESPONDI (4 perguntas do cartão):

1) tags em src/hooks/inbox/useContactQuickActions.ts: VIP e Bloqueio hoje são TAG dentro de contacts.tags.
   `git grep -n "tags" -- src/hooks/inbox/useContactQuickActions.ts` → 12 linhas. Constantes L9 `VIP_TAG='VIP'`, L10 `BLOCKED_TAG='Bloqueado'`; única escrita no banco na L77 `supabase.from('contacts').update({ tags: next }).eq('id', contactId)` (função writeTags); toggleVip L123-132 e toggleBlock L138-171 adicionam/desfazem a tag nesse array.

2) Colunas dedicadas em contacts: NÃO existem.
   `zapp-esquema contacts` → 1 linha de colunas: tem `tags text[] (nullable)`, `conversation_status`, `deleted_at`; NÃO tem is_vip nem blocked_at.
   `zapp-esquema vip` → "nada casa com 'vip'".
   `zapp-esquema bloque` → "nada casa com 'bloque'".
   `git grep -n "blocked_at" -- supabase` → só `blocked_ips.blocked_at` (migration 20251231115910) e a Edge `send-rate-limit-alert`; nada em contacts.
   `git grep -n "is_vip" -- .` → só `docs/SLA-ESCALATION-CRON.md` (alias calculado lendo `ct.tags->>'vip'`), nenhuma coluna real.

3) Convenção do app: VIP/bloqueio de contato é sempre via contacts.tags; não há leitura por coluna.

4) Homônimos a NÃO tocar: `sales_deals.tags text[]` (tags de negócio/CRM), `blocked_ips` (bloqueio de IP), `campaign_contacts`, `favorite_contacts`.

RECOMENDAÇÃO para t_bce8d44b: como is_vip/blocked_at não existem no schema, implementar apenas a remoção da escrita em tags no hook e relatar o que falta. Persistir VIP/bloqueio em coluna dedicada é DDL nova → cartão de banco separado.

Comandos rodados nesta recon (workdir=workspace v2/recon-vip-blocked-tags-261013134157ab, base dia/2026-10-13): `git grep -n "tags" -- src/hooks/inbox/useContactQuickActions.ts`; `zapp-esquema contacts`; `zapp-esquema vip`; `zapp-esquema bloque`; `zapp-esquema sales_deals`; `git grep -n "is_vip\|blocked_at" -- supabase/migrations`; `git grep -n "is_vip" -- .`; `git grep -n "blocked_at" -- supabase`. Todas saíram exit 0; saídas acima.
