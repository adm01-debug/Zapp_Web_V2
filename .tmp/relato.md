Especialista: worker (sql) (area-sql-banco)

Cartão de RECON (sem edição de arquivos, entrega = comentário no cartão). Levantei a verdade do código para o t_bce8d44b.

FATOS MEDIDOS (comandos no workspace v2/recon-vip-blocked-tags-261013134157ab, base dia/2026-10-13):

1) `git grep -n "tags" -- src/hooks/inbox/useContactQuickActions.ts`: hoje VIP e Bloqueio são TAG em contacts.tags. Constantes L9 `VIP_TAG='VIP'`, L10 `BLOCKED_TAG='Bloqueado'`. Única escrita no banco: L77 `supabase.from('contacts').update({ tags: next }).eq('id', contactId)` na função writeTags. toggleVip L123-132 e toggleBlock L138-171 adicionam/desfazem a tag nesse array.

2) `zapp-esquema contacts` (catálogo 2026-10-04): contacts tem `tags text[]` mas NÃO tem `is_vip` nem `blocked_at`. `zapp-esquema vip` → "nada casa com 'vip'"; `zapp-esquema bloque` → "nada casa com 'bloque'". O `blocked_at` do schema é de OUTRA tabela (`blocked_ips.blocked_at timestamptz not-null`, migration 20251231115910). `is_vip` não é coluna em lugar nenhum — só alias calculado em docs/SLA-ESCALATION-CRON.md lendo `ct.tags->>'vip'`.

3) `git grep -n "is_vip\|blocked_at" -- src`: só o bloqueio de IP (BlockedIPsPanel.tsx, types.ts). Não há leitura de VIP/bloqueio de contato por coluna — o app usa contacts.tags.

4) NÃO tocar homônimos: `sales_deals.tags text[]` (tags de negócio), `blocked_ips`, `campaign_contacts`, `favorite_contacts`.

CONCLUSÃO: como is_vip/blocked_at NÃO existem no schema, a implementação (t_bce8d44b) deve apenas remover a escrita em tags no hook e relatar o que falta, SEM criar migration neste cartão. Persistir VIP/bloqueio em coluna dedicada seria cartão de banco separado (DDL nova).

Ressalva (esperada no modo V2): este cartão é RECON, entrega em comentário, sem DDL/migration e sem commit — a linha "sem DDL/migration" do template e a ausência de diff são o esperado aqui, não contradição.
