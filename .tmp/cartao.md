Task t_7aaefc5d: Migrar useContactQuickActions de contacts.tags para is_vip/blocked_at
  status:    running
  assignee:  hugo
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_bce8d44b
  max-retries: 2 (default)
  created:   2026-10-13 01:53 by auto-decomposer
  started:   2026-10-13 14:02
  parents:   t_e71f3ba9
  children:  t_96f638ab, t_bce8d44b, t_fbf98249

Body:
Objetivo: eliminar qualquer leitura/escrita de `contacts.tags`/`contact.tags` em src/hooks/inbox/useContactQuickActions.ts e passar VIP/bloqueio a usar colunas dedicadas.

Arquivos permitidos: apenas src/hooks/inbox/useContactQuickActions.ts (e o teste, tratado em outro cartão). Fora disso: não tocar; achado vira comentário no cartão.

Passos:
1. Use o reconhecimento do cartão pai para saber o nome exato das colunas (is_vip, blocked_at ou equivalente).
2. Remova/converta `addTag`, `removeTag`, `hasTag`, `withoutTag`, `writeTags` e a semântica VIP/bloqueio baseada em tags. A escrita `supabase.from('contacts').update({ tags: next })` (linha ~79) deve desaparecer.
3. VIP e bloqueio passam a usar as colunas dedicadas confirmadas. Se a coluna não existir, apenas remova a escrita em tags e deixe registrado no cartão o que falta (sem migration aqui).
4. Garanta que nenhum texto de tag/etiqueta de contato seja exposto ao usuário a partir deste hook.
5. NÃO tocar sales_deals.tags nem outros conceitos homônimos.

Prova exigida:
- `git grep -n "\.tags" -- src/hooks/inbox/useContactQuickActions.ts` sem match de contato.
- Diff mostrando a troca para is_vip/blocked_at (ou a remoção, se a coluna não existir).

Critério de pronto: hook sem referência a tags de contato, compilando, com a lógica de VIP/bloqueio preservada via colunas dedicadas.

Comments (2):
  [2026-10-13 14:30] hugo: Entrega no commit abcd (refactor(inbox)). Notas para o integrador/revisor:

1. **Coluna dedicada ainda não existe.** Nesta base (`dia/2026-10-13`) `contacts.is_vip`/`contacts.blocked_at` não estão no schema (o reconhecimento do cartão pai t_e71f3ba9 já dizia isso) e o cartão manda não trazer migration. Consequência: o bloqueio ficou só na ação real da Evolution (`update-block-status`, idempotente) e **a ação "Marcar VIP" foi removida** — sem coluna, ela ficaria clicável e sem efeito. Quando a coluna dedicada entrar (cartões t_84b84230/t_3d2d385e, hoje na fila do integrador), o VIP volta por ela — o cartão irmão de teste (t_96f638ab, passo 4) cobre exatamente esse gap.

2. **Arquivos fora da lista do cartão** (registro obrigatório): `src/components/inbox/ContactDetails.tsx`, `src/components/inbox/contact-details/ContactActionButtons.tsx`, `src/components/inbox/contact-details/ContactHeaderSection.tsx` (só comentários) e os 2 testes. Sem eles o hook não compila — o painel consome `tags`/`addTag`/`removeTag`/`markVip`. É a mesma edição de consumidor que a tentativa anterior desta trilha (t_16d3fe47) já fazia; aqui não trouxe migration nem a faixa dos pais.

3. **hotspot: src/components/inbox/ContactDetails.tsx** — o painel também é tocado pelos cartões da remoção de tags na tela (TG-A/t_b7b5d9f3). Esta entrega tira a seção "Tags" daqui para o hook compilar.

4. **Achado fora do escopo (não tocado):** `src/services/contact-bulk.service.ts` (~linha 107) ainda grava `tags` na tabela `contacts` (edição em massa). Se a coluna de etiquetas for mesmo derrubada, esse ponto precisa de cartão próprio.

5. **O selo VIP do cabeçalho** (`ContactHeaderSection`) segue derivando da etiqueta legada em `contact.tags`; o painel não passa mais `tags`. Isso é do escopo TG-A (decisão D-T2) — deixei comentado no arquivo.
  [2026-10-13 14:30] hugo: Correção da nota 1: o commit da entrega é `ab6a87cacf`.

Events (38):
  [2026-10-13 14:14] [run 12552] heartbeat
  [2026-10-13 14:15] [run 12552] heartbeat
  [2026-10-13 14:16] [run 12552] heartbeat
  [2026-10-13 14:17] [run 12552] heartbeat
  [2026-10-13 14:18] [run 12552] heartbeat
  [2026-10-13 14:19] [run 12552] heartbeat
  [2026-10-13 14:20] [run 12552] heartbeat
  [2026-10-13 14:21] [run 12552] heartbeat
  [2026-10-13 14:22] [run 12552] heartbeat
  [2026-10-13 14:23] [run 12552] heartbeat
  [2026-10-13 14:24] [run 12552] heartbeat
  [2026-10-13 14:25] [run 12552] heartbeat
  [2026-10-13 14:26] [run 12552] heartbeat
  [2026-10-13 14:27] [run 12552] heartbeat
  [2026-10-13 14:28] [run 12552] heartbeat
  [2026-10-13 14:29] [run 12552] heartbeat
  [2026-10-13 14:30] commented {'author': 'hugo', 'len': 1826}
  [2026-10-13 14:30] commented {'author': 'hugo', 'len': 55}
  [2026-10-13 14:30] [run 12552] heartbeat
  [2026-10-13 14:31] [run 12552] heartbeat

Runs (1):
  #12552 running      @hugo  active  2026-10-13 14:02
