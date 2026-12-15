# F69 — Busca no servidor

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Busca no servidor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`PARCIAL`) vinha da auditoria de 12/10/2026 e **não foi
reverificado desde então**. A entrega foi feita depois, por outra sessão, e o documento
ficou para trás.

- **Lacuna que o documento declarava**: Usar RPC (busca só local, no que já carregou — useTeamChatPanel.ts:222-224)
- **Prova de hoje**: RPC viva no banco oficial tnnnlkbymytvtqngbbqh: public.search_team_messages(p_conversation_id uuid, p_query text, p_limit integer) (pg_proc). Chamada em src/components/team-chat/useTeamChatPanel.ts:303 (supabase.rpc('search_team_messages')), com estado separado de erro/resultado por conversa+termo (linhas 276-330). Hook consumido por src/components/team-chat/TeamChatPanel.tsx, renderizado em src/components/team-chat/TeamChatView.tsx:137, rota 'team-chat' em src/pages/ViewRouter.tsx:87. Testes: src/components/team-chat/__tests__/useTeamChatPanel.search.test.tsx:99 e useTeamChatPanel.search-antigas.test.tsx:143. Migration supabase/migrations/20260929290000_team_chat_e40_search_team_messages_rpc.sql.

Conferido com refutação adversarial: a afirmação "já está pronto" foi submetida a lentes
independentes (ligação ponta a ponta e cobertura do critério de aceite) e **nenhuma
conseguiu derrubá-la** (? voto(s), 0 refutação(ões)). Um item cujo componente
existisse sem estar ligado, ou cuja entrega cobrisse só parte do critério, teria voltado
para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: search_team_messages, achar fora das 50 primeiras
- **Existe hoje** (evidência da auditoria): Busca local com debounce 400 ms só no que já carregou (useTeamChatPanel.ts:222-224)
- **Falta**: Usar RPC
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Mensagem antiga não é encontrada

## Dependências

F42

## Critério de aceite

- search_team_messages, achar fora das 50 primeiras
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- [r4062] conseguiu derrubá-la** (é voto(s), 0 refutação(ões)). Um item cujo componente
