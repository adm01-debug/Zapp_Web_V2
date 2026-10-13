Especialista: workertestes

Título: Provar, por papel (agent, special_agent, supervisor, admin), o que cada um lê em profiles, nos contatos atribuídos e nas métricas da Sala de Crise.

O que fiz
- Novo teste de enforcement supabase/tests/special_agent_visibility.sql. Roda no banco LOCAL como `postgres`, mas assume o papel REAL `authenticated` via `SET LOCAL ROLE authenticated` + claims de JWT (`request.jwt.claims`), então toda leitura passa pela RLS de verdade (não pelo BYPASSRLS). Fixtures de admin/supervisor/agent_a/agent_b/special_agent, 1 grant de carteira (special vê o agent_a), 3 contatos (cA do agent_a, cB do agent_b, cU sem dono/fila), mensagens e SLA, tudo em UMA transação com ROLLBACK ao fim.
- Novo teste de hook src/hooks/crm/__tests__/useVisibleAgents.test.tsx (a fronteira mockada é o cliente Supabase / a RPC get_visible_agent_ids).

O que mudou
- 2 arquivos NOVOS, ambos de teste. Nenhuma linha de produção: `git diff --stat -- src/hooks/crm/useVisibleAgents.ts` sai vazio. `git diff --stat` (commit a82205675b): 2 files changed.

Prova — banco local por papel (VERDE)
- comando: `zapp-db-local psql . v2-2610131137038a < supabase/tests/special_agent_visibility.sql`
- saída (tabela papel × métrica) e linha final: "OK: prova por papel passou" seguida de "ROLLBACK".
- o que cada papel lê (fixtures isoladas; consultas idênticas às do front):
    agent         -> profiles 1, contacts 1, msgs_in_1h 1, sla_estourado 1
    special_agent -> profiles 1, contacts 1, msgs_in_1h 1, sla_estourado 1
    supervisor    -> profiles 5, contacts 3, msgs_in_1h 2, sla_estourado 2
    admin         -> profiles 5, contacts 3, msgs_in_1h 2, sla_estourado 2
  (msgs_out_1h = 0 para todos os papéis)

Prova por mutação — banco (VERMELHO antes, VERDE depois)
- mutação: `ALTER POLICY "contacts_select_policy" ON public.contacts USING (true);`
- teste: "ERROR:  FALHA: alguma metrica nao bateu com a regra." com `special_agent.contacts = 3` (esperado 1) — o teste pega a atenuação quebrada.
- restaurei a expressão original (a de 20260929780000) e o teste voltou a imprimir "OK: prova por papel passou".

Prova por mutação — hook (VERMELHO antes, VERDE depois)
- `npx vitest run src/hooks/crm/__tests__/useVisibleAgents.test.tsx` -> "Test Files 1 passed (1) / Tests 4 passed (4)".
- mutação `_user_id: ''` no hook -> "Tests 2 failed | 2 passed (4)"; revertida -> "Tests 4 passed (4)".

Achado 1 — profiles NÃO é ampla (sem vazamento para o special_agent)
- as policies SELECT ativas em `profiles` são "Users can view own profile" (own OR admin/supervisor) e "Admin supervisor can view all profiles"; a antiga "Agents can view active team members" foi derrubada em 20260401001655. Logo, quem não é admin/supervisor lê SÓ o próprio perfil.
- consulta exata (papel authenticated): `select count(*) from public.profiles where is_active and role in ('agent','admin','supervisor') and id in (<fixtures de perfil>)` -> agent 1, special_agent 1, supervisor 5, admin 5. Ou seja: a RLS de profiles já limita; não há exposição a mais.

Achado 2 — RPC/hook sem consumidor
- `get_visible_agent_ids` no front só existe em `useVisibleAgents` e no barrel `src/hooks/crm/index.ts`; nenhuma tela consome a lista de atendentes concedidos. Como a RLS de `profiles` devolve apenas o próprio perfil para não-admin, a lista de agentes concedidos SÓ pode sair por essa RPC — que hoje ninguém chama. Registrado para uso/remoção junto do PF-08.

Nota de infraestrutura
- O primeiro `zapp-db-local up` foi interrompido pelo teto de 420s e deixou o esquema parcial (faltava `conversation_sla_select_policy`, e a Sala de Crise dava sla=0 para o special_agent). Refiz o `up` até "Stack is ready" e só então rodei o teste; todos os números acima são da base completa.
