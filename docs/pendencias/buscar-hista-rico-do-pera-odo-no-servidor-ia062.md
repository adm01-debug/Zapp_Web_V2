# IA-062 — Buscar histórico do período no servidor
- **Estado**: ENTREGUE (verificado no código em 13/12/2026)
  - A edge `ai-conversation-analysis` busca no banco as mensagens do contato no período (cliente do usuário, RLS), em páginas de 100 até 200, sem apagadas, com os tetos de contexto (5000 por mensagem, 120000 no total, descartando as mais antigas) e CPF/CNPJ/cartão mascarados (`loadPeriodMessages` em `_shared/ai-conversation-pipeline.ts`).
  - O front, com período em dias (Hoje…90 dias) e contato, manda só `periodDays` + `periodStart` (meia-noite local, mesmo corte da tela); o botão não trava mais em "mínimo de 5" pelo que está carregado. Menos de 5 no período → 422 com mensagem em PT-BR.
  - Fora: "Qualquer data", "Última interação" e "Personalizado" continuam usando as mensagens carregadas na tela (o servidor não resolve esses recortes). Sem ensaio real em produção nesta entrega.
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes
## Descrição e origem
Buscar histórico do período no servidor.
> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).
## Estado real conferido
- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Mensagens do período resolvidas no servidor com paginação
- **Existe hoje** (evidência da auditoria): AIConversationAssistant filtra o array já carregado no chat; schema recebe mensagens do cliente (_shared/schemas.ts:121)
- **Falta**: (revisto 10/12/2026) As duas primeiras lentes resistiram (depois de corrigir um falso negativo por clone shallow): PR #3493 merged_at=2026-12-01T06:17:13Z, base=main, merge_commit 676f3154bf... — `git merge-base --is-ancestor` confirma SIM contra origin/main (HEAD atual dee4d1fe92, após `git fetch…
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Camadas afetadas
banco
## Regras de negócio aplicáveis
Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
## Raio de impacto
Análise "dos últimos 30 dias" só vê o que está na tela
## Dependências
Nenhuma registrada.
## Critério de aceite
- Mensagens do período resolvidas no servidor com paginação
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
<!-- origem 3942 --> - **Estado**: PARCIAL (revisto em 10/12/2026)
<!-- origem 3942 --> - **Falta**: (revisto 10/12/2026) As duas primeiras lentes resistiram (depois de corrigir um falso negativo por clone shallow): PR #3493 merged_at=2026-12-01T06:17:13Z, base=main, merge_commit 676f3154bf... — `git merge-base --is-ancestor` confirma SIM contra origin/main (HEAD atual dee4d1fe92, após `git fetch…
## Fechamento (13/12/2026)
Confirmado no código atual: `_shared/ai-conversation-pipeline.ts:82-89` (`resolvePeriodSince`,
marcado IA-062) e `loadPeriodMessages` paginado por RLS; `ai-conversation-analysis/index.ts:49`
usa o recorte do servidor; `AIConversationAssistant.tsx:123` envia só `periodStart`/`periodDays`.
Nada pendente neste item.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL (revisto em 10/12/2026)
<!-- origem 3853 --> - **Estado**: ENTREGUE (revisto em 10/12/2026)
<!-- origem 3853 --> - **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
<!-- origem 3853 --> - **Nota**: PR #3493 mergeada (`676f3154bfdd`, `merged=true`), commit ancestral de `origin/main`.
<!-- origem 3853 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
<!-- origem 3970 --> - **Em andamento**: PR #3848 + PR #3853 + PR #3902 (trata deste item; conferir o estado antes de refazer)
<!-- origem main --> - **Estado**: IMPLEMENTADO (conferido em 15/12/2026)
<!-- origem main --> - **Falta**: — (conferido em 15/12/2026; nada pendente — ver "Conferência de 15/12/2026")
<!-- origem main --> ## Conferência de 15/12/2026
<!-- origem main --> - PR #3493 mergeou em main (`merge_commit 676f3154bf`, `git merge-base --is-ancestor` = true).
<!-- origem main --> - Substância: `src/components/inbox/ai-tools/periodCutoff.ts`, `src/components/inbox/AIConversationAssistant.tsx:72` (o servidor é quem lê o histórico do período).
<!-- origem main --> - `npx vitest run src/components/inbox/__tests__/AIConversationAssistant.ia048.test.tsx` → 8/8 pass, incluindo o `describe` "histórico do período no servidor (IA-062)" (15/12/2026).
<main perdedor> - **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
<main perdedor> - **Nota**: PR #3493 mergeada (`676f3154bfdd`, `merged=true`), commit ancestral de `origin/main`.
<main perdedor> - **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
## Conferência de 15/12/2026
- PR #3493 mergeou em main (`merge_commit 676f3154bf`, `git merge-base --is-ancestor` = true).
- Substância: `src/components/inbox/ai-tools/periodCutoff.ts`, `src/components/inbox/AIConversationAssistant.tsx:72` (o servidor é quem lê o histórico do período).
- `npx vitest run src/components/inbox/__tests__/AIConversationAssistant.ia048.test.tsx` → 8/8 pass, incluindo o `describe` "histórico do período no servidor (IA-062)" (15/12/2026).
- **Nota**: PR #3493 mergeada (`676f3154bfdd`, `merged=true`), commit ancestral de `origin/main`.
<!-- origem 3963 --> - **Estado**: PARCIAL (revisto em 10/12/2026)
<!-- origem 3963 --> - **Falta**: (revisto 10/12/2026) As duas primeiras lentes resistiram (depois de corrigir um falso negativo por clone shallow): PR #3493 merged_at=2026-12-01T06:17:13Z, base=main, merge_commit 676f3154bf... — `git merge-base --is-ancestor` confirma SIM contra origin/main (HEAD atual dee4d1fe92, após `git fetch…
<!-- origem 4013 --> - **Estado**: ENTREGUE (verificado no código em 13/12/2026)
<!-- origem 4013 --> - **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
<!-- origem 4013 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
