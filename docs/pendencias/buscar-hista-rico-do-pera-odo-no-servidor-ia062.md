# IA-062 — Buscar histórico do período no servidor

- **Estado**: IMPLEMENTADO (fechado em 12/12/2026)
  - A edge `ai-conversation-analysis` busca no banco as mensagens do contato no período (cliente do usuário, RLS), em páginas de 100 até 200, sem apagadas, com os tetos de contexto (5000 por mensagem, 120000 no total, descartando as mais antigas) e CPF/CNPJ/cartão mascarados (`loadPeriodMessages` em `_shared/ai-conversation-pipeline.ts`).
  - O front, com período em dias (Hoje…90 dias) e contato, manda só `periodDays` + `periodStart` (meia-noite local, mesmo corte da tela); o botão não trava mais em "mínimo de 5" pelo que está carregado. Menos de 5 no período → 422 com mensagem em PT-BR.
  - **Fechado (12/12/2026)**: os três recortes que faltavam passaram a ser resolvidos no servidor. O front manda `periodMode` (`all` | `last_interaction` | `custom`, além de `days`) e, no personalizado, `periodStart`/`periodEnd` com o mesmo corte da tela (`buildServerPeriodPayload` em `src/components/inbox/ai-tools/periodCutoff.ts`); o servidor traduz com `resolveMessageWindow` e lê com `loadWindowMessages` (`_shared/ai-conversation-pipeline.ts`), que aceita `since`, `until` e o modo de última interação (para no primeiro intervalo maior que 4h — o mesmo gap da tela). `periodMode` também dispensa o corpo `messages` no schema.
  - **Sem perda do IA-139**: quando o histórico passa a vir do banco, o enriquecimento de mídia (transcrição de áudio, nome/legenda de documento, legenda de imagem) roda no servidor via `enrichTurnContent`, antes da máscara de PII — antes, "qualquer data" mandava as mensagens da tela e o áudio transcrito entrava na análise; agora o servidor faz o mesmo.
  - Evidência: `deno test supabase/functions/_shared/periodo-recorte.test.ts` → 11/11; `deno check` do `ai-conversation-analysis/index.ts` limpo; `vitest src/components/inbox` → 2920 passando; `tsc --noEmit` limpo; `lint-ratchet` novas=0.
  - Fora desta entrega: ensaio real em produção (exige deploy da edge + front).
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