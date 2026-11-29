Task t_ea61fa94: chore(tags): remove a função de tags da tela de contatos
  status:    running
  assignee:  iris
  workspace: scratch @ C:\Users\Joaquim Ataides\AppData\Local\hermes\kanban\boards\zapp-web-v2\workspaces\t_ea61fa94
  max-retries: 2 (default)
  created:   2026-10-12 09:02 by claude
  started:   2026-10-12 21:59
  children:  t_8bc7aee7, t_b7b5d9f3

Body:
ESPECIALISTA DA ÁREA: iris (telas e componentes). Abra a skill de área do seu perfil antes de editar. A PRIMEIRA LINHA do `.tmp/relato.md` deve ser EXATAMENTE `Especialista: iris`; o relato lista arquivos tocados, testes e o que ficou por ser outro conceito.
ORDEM DO JOAQUIM (12/10/2026): a FUNÇÃO DE TAGS não deve existir. Este cartão REMOVE do sistema tags/etiquetas de CONTATO e de CONVERSA, etiquetas automáticas de IA e o que depende delas. FICAM (outros conceitos com o mesmo nome; NÃO toque): tags de e-mail/Gmail (`email_threads.tags`, `thread.tags`), tags de artigos da base de conhecimento (`knowledge_base_articles.tags`), tags dos MODELOS do Talk X (`talkx_templates.tags`, editor de modelo), `sales_deals.tags`, tags de produto do catálogo externo, etiquetas da instância do WhatsApp (Evolution) na tela de conexões, selos visuais chamados "tag" na interface (ex.: tag "Atrasada" do Quadro de Tarefas) e o contrato com CRM externo (`crm-integration-contract`). Se um arquivo misturar os dois, remova só a parte de contato/conversa e liste no relato o que deixou e por quê. Selo VIP derivado da tag `vip` SOME junto (decisão D-T2). Plano completo: `docs/plans/PLANO_REMOCAO_TAGS_2026-10-12.md` (enquanto não integrado, `~/hermes-workspaces/.assets/remover-tags/PLANO_REMOCAO_TAGS_2026-10-12.md`).
Regras: o cartão PRECISA compilar e passar sozinho (`zapp-verify . --rapido` verde): não remova um membro exportado que ainda tenha consumidor fora dos seus arquivos; atualize ou apague os testes dos arquivos que tocar (liste no relato); nenhum texto de tag/etiqueta de contato fica visível ao usuário; sem dependência nova; sem migration (salvo o cartão de banco); nada sai do sistema. Antes de apagar, confirme no código ATUAL (a branch do dia mudou desde o plano). Se algo já estiver removido, prove no relato.

PROBLEMA
A tela de contatos tem coluna "Etiquetas" na tabela, chips no cartão e na lista, filtro avançado "Etiqueta", tags no painel de detalhe, no kanban, na comparação, na mescla, no painel de análise e na barra de ações em massa (que também grava tags).

O QUE FAZER
1. Remova de `src/components/contacts/`: `ContactsTable.tsx` (coluna Etiquetas), `ContactListItem.tsx` e `CRMContactCard.tsx` (chips), `ContactAdvancedFilters.tsx` (filtro Etiqueta e seu contador), `ContactDetailPanel.tsx`, `ContactKanbanView.tsx`, `ContactCompareDialog.tsx` (linha de tags), `ContactMergeDialog.tsx` (campo tags da mescla), `ContactAnalyticsDashboard.tsx` (tags) e `BulkActionsBar.tsx` (qualquer ação que leia ou grave `tags`; mantenha as demais ações), além do campo em `types.ts`.
2. `ContactsView.tsx` e o hook de busca (`useContactsSearch`, `tag_filter`) pertencem ao TG-E: aqui você só para de passar o filtro por tag. Não mude a assinatura de RPC.
3. Atualize/apague os testes e acrescente teste de ausência (nenhuma coluna, chip ou filtro de etiqueta). Busca final no seu escopo (`grep -rniE "\btags?\b|etiqueta"` nos arquivos que tocou) sem acerto de contato/conversa: o que sobrar é de outro conceito e está justificado no relato.

ARQUIVOS QUE PODE TOCAR
- src/components/contacts/ContactsTable.tsx, ContactListItem.tsx, CRMContactCard.tsx, ContactAdvancedFilters.tsx, ContactDetailPanel.tsx, ContactKanbanView.tsx, ContactCompareDialog.tsx, ContactMergeDialog.tsx, ContactAnalyticsDashboard.tsx, BulkActionsBar.tsx, types.ts
- src/components/contacts/ContactsView.tsx (somente deixar de passar o filtro por tag)
- testes desses arquivos

CRITÉRIO DE PRONTO
1. Nenhuma tela de contatos mostra, filtra, compara, mescla ou grava tags.
2. Testes atualizados e teste de ausência.
3. zapp-verify . --rapido verde.


Events (31):
  [2026-10-12 22:06] [run 11544] heartbeat
  [2026-10-12 22:07] [run 11544] heartbeat
  [2026-10-12 22:08] [run 11544] heartbeat
  [2026-10-12 22:09] [run 11544] heartbeat
  [2026-10-12 22:10] [run 11544] heartbeat
  [2026-10-12 22:11] [run 11544] heartbeat
  [2026-10-12 22:12] [run 11544] heartbeat
  [2026-10-12 22:13] [run 11544] heartbeat
  [2026-10-12 22:14] [run 11544] heartbeat
  [2026-10-12 22:15] [run 11544] heartbeat
  [2026-10-12 22:16] [run 11544] heartbeat
  [2026-10-12 22:17] [run 11544] heartbeat
  [2026-10-12 22:18] [run 11544] heartbeat
  [2026-10-12 22:19] [run 11544] heartbeat
  [2026-10-12 22:20] [run 11544] heartbeat
  [2026-10-12 22:21] [run 11544] heartbeat
  [2026-10-12 22:22] [run 11544] heartbeat
  [2026-10-12 22:23] [run 11544] heartbeat
  [2026-10-12 22:24] [run 11544] heartbeat
  [2026-10-12 22:25] [run 11544] heartbeat

Runs (1):
  #11544 running      @iris  active  2026-10-12 21:59
