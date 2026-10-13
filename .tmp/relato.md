Especialista: Íris (area-front-componentes)

Tarefa: t_b35c23b0 — visão rápida da saúde das conexões do WhatsApp na tela de Atendentes.

Nota de vocabulário: neste relato "inscrição de realtime" é o canal de tempo real do
Supabase (`client.channel(...).subscribe()`), nada de criptografia ou assinatura digital.

## O que mudou e por quê
- `src/components/agents/ConnectionsHeader.tsx` (novo): cabeçalho compacto de saúde das
  conexões do WhatsApp na tela de Atendentes — um chip por instância com o estado em texto
  (Conectado / Instável / Desconectado) e um resumo "N de M conectadas — K com problema".
  Espelha o `ConnectionsHeader` da V3 (`features/inbox/components/agents-ops`) e usa só
  tokens do sistema (`text-success/warning/destructive`, `Badge` success/warning/destructive).
  Tem estado próprio de carregando, de erro e de vazio.
- `src/components/agents/AgentsView.tsx`: passa a consumir a MESMA fonte de conexões da V2 —
  `useConnectionsHealth` (o store global que já lê `whatsapp_connections` com uma única
  inscrição de realtime compartilhada) — e renderiza o cabeçalho logo abaixo do PageHeader.
  O botão "Atualizar" também atualiza as conexões. Nenhuma consulta nova é aberta: o
  cabeçalho reusa a fonte existente, como o cartão pede.
- 3 testes da tela (`AgentsView.actions`, `AgentsView.capacidade`, `AgentsView.pendencias`):
  acrescentei apenas o mock neutro do hook de conexões, porque a tela passou a consumi-lo —
  o contrato que cada teste prova continua o mesmo.
- 1 teste novo: `src/components/agents/__tests__/AgentsView.conexoes.test.tsx` renderiza a
  TELA real (`AgentsView`) e mocka só a fonte (`useConnectionsHealth`), cobrindo os três
  estados de saúde, o resumo com problema, a conexão padrão (sem inventar estado),
  carregando, erro e vazio.

## Prova
- vermelho antes: `npx vitest run src/components/agents/__tests__/AgentsView.conexoes.test.tsx`
  → `Test Files 1 failed (1)` / `Tests 7 failed (7)` (a tela ainda não renderizava o cabeçalho:
  `Unable to find role="region"` com name "Saúde das conexões do WhatsApp").
- verde depois: `npx vitest run src/components/agents/__tests__/`
  → `Test Files 5 passed (5)` / `Tests 24 passed (24)`.
- tipos: `npx tsc -b --force` → sem saída (0 erros).
- lint: `npx eslint src/components/agents/ConnectionsHeader.tsx src/components/agents/AgentsView.tsx
  src/components/agents/__tests__/AgentsView.conexoes.test.tsx` → 0 problemas.
- guarda de cores cruas: `npx vitest run src/components/__tests__/coresCruasInboxCrm.test.tsx`
  → `Tests 16 passed (16)`.

## O que NÃO fiz e por quê
- Não exibo `health_response_ms` (que a V3 mostra): a fonte V2 que o cartão manda reusar
  (`useConnectionsHealth`) não traz esse campo, e criar consulta nova é o que o cartão pede
  para NÃO fazer. O "estado de saúde" (conectado/instável/desconectado) é o que o cabeçalho
  entrega. Trazer o ms exige mexer em `src/hooks/connections/useConnectionsHealth.ts`
  (worker (hooks)), fora dos arquivos que este cartão permite — registro aqui em vez de fazer.
- Sem imagem de navegador: a prova da área (skill `afinar-telas`) é o teste da tela
  renderizada, que está acima; não subi dev server para não abrir servidor de desenvolvimento.
- Não mexi em `src/hooks/**`, no banco nem em Edge Function (fora da minha área).
