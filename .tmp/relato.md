Especialista: iris

## O que mudou e por quê
- src/components/catalog/WhatsAppTemplatesManager.tsx: o componente passou a ler `useUserRole()` e só renderiza os controles de escrita (botão "Novo Template", "Criar primeiro template" no estado vazio, e as ações Editar/Duplicar/Excluir de cada linha) quando `isAdmin` é true. Para quem não é admin fica uma linha de explicação ("Somente administradores podem criar, editar, duplicar ou excluir modelos.") e o botão Visualizar continua, porque a leitura é liberada ao staff. Motivo: a rota `wa-templates` é STAFF (admin + supervisor, `src/services/navigation.service.ts`), mas as políticas de escrita de `whatsapp_templates` são admin-only.
- Testes: novo `src/components/catalog/__tests__/WhatsAppTemplatesManager.adminGate.test.tsx` prova o gate pelo DOM do componente real; `WhatsAppTemplatesManager.a11y.test.tsx` e `CT70_reducedMotion.test.tsx` ganharam o mock de `useUserRole` (admin) que eles passaram a precisar ao montar o componente.

## Políticas efetivas (conferidas antes de editar)
- `supabase/migrations/20260315123034_*.sql`: `CREATE POLICY "Admins can manage templates"` (ALL, admin) e o insert em `"Authenticated can insert templates"`.
- `supabase/migrations/20260317222534_*.sql`: `DROP POLICY "Authenticated can insert templates"` + `CREATE POLICY "Admins can insert templates"`.
- Ou seja: SELECT para qualquer authenticated; INSERT/UPDATE/DELETE só admin. Era exatamente o clique que o supervisor dava e a RLS recusava no toast.
- Não consegui abrir o banco local para reler `pg_policies`: nenhum container do Supabase desta tarefa estava no ar (`docker ps` sem `modelos-whatsapp-*`, e `127.0.0.1:54322` recusou conexão). A evidência acima é das migrations que definem a política — a mesma fonte que o guard `check-migration-drift` usa.

## Prova
- vermelho antes: `npx vitest run src/components/catalog/__tests__/WhatsAppTemplatesManager.adminGate.test.tsx` (sem a mudança no componente) → `Tests 2 failed | 1 passed (3)`, com o DOM mostrando `Criar primeiro template`/`Novo Template` na tela de quem não é admin.
- verde depois: `npx vitest run src/components/catalog/__tests__/WhatsAppTemplatesManager.adminGate.test.tsx` → `Test Files 1 passed (1); Tests 3 passed (3)`.
- companheiros que montam o mesmo componente: `npx vitest run .../WhatsAppTemplatesManager.a11y.test.tsx .../CT70_reducedMotion.test.tsx` → `Test Files 3 passed (3); Tests 13 passed (13)`.
- verificação do cartão: `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO` (tipos/lint/db_guard/migrations OK).

## O que NÃO fiz e por quê
- Não mexi no hook, nas RLS nem em migration: o problema está no render da tela, e o cartão limita os arquivos ao componente e aos testes.
- Não desabilitei os controles: escondi, com a explicação em texto — a opção que o cartão dá.
