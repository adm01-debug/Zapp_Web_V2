# Auditoria das 292 branches remotas — 21/12/2026

Medição para responder: **existe trabalho de algum agente parado numa branch remota que não está na
`main` nem em PR aberta?** Resposta curta: não. Este documento registra os números e o veredito, para a
próxima sessão não refazer a medição. A auditoria das 4.455 branches locais de outubro/novembro está em
`AUDITORIA-BRANCHES-261209.md` e continua válida.

## O que foi medido (head `main` = `ee14dea66e1`)

| Passo | Número |
|---|---|
| heads remotos `origin/*` (fora `main`) | **292** |
| PRs abertas no momento da medição | **140** (todas com head remoto; 0 branch apagada) |
| branches remotas **sem PR aberta** | **152** |
| dessas, com ≥ 1 arquivo novo que a `main` não tem (`git diff --diff-filter=A` + `git cat-file -e`) | **63** |
| pares branch × arquivo novo nas 63 | **189** |
| cobertos por alguma árvore de PR aberta (140 cabeças) | **151** |
| **fora de qualquer árvore de PR aberta** | **38** |
| fora das PRs abertas **e** fora de `_arquivo-agentes/` | **12** |

## Os 12 arquivos fora de qualquer árvore de PR aberta

Nenhum é trabalho perdido: cada um é uma versão intermediária de algo que já está na `main` ou numa
PR aberta mais completa.

| Arquivo(s) na branch sem PR | Branch | Onde vive o equivalente |
|---|---|---|
| `src/components/dashboard/sla/SLAQueueTable.tsx` (4 cabeças) | `claude/feat-dash022-sla-por-fila-261212-0340`, `copilot/feat-sla-por-fila-261214-2241`, `copilot/feat-dash022-sla-por-fila-261215-0020`, `copilot/feat-sla-por-fila-dashboard-261219-0430` | PR **#4139** entrega o mesmo eixo fila em `src/components/queues/SLAQueueTable.tsx`, `src/components/dashboard/sla/SLAByQueueTable.tsx`, `useSLAByQueue.ts` e migration `20261213150000_dash022_eixo_fila_por_fila.sql` |
| `supabase/migrations/20261214121000_external_send_cadastro_e_chaves.sql` | `claude/fix-porta-mensagens-261215-1259` (PR #4148, fechada) | absorvido pela #4164; `main` tem `external_projetos_ecossistema`, `external_projects_cadastro` e `external_project_keys` (17–18/12) |
| `docs/integracoes/barramento-eventos.md`, `20261219160000_promo_eventos_barramento.sql`, `20261219170000_integ_zapp_publica_cliente_respondeu.sql`, `20261219180000_integ_cron_eventos_despachante.sql`, `20261219190000_integ_zapp_publica_sinalizou_fechamento.sql` | `copilot/feat-barramento-eventos-261219-1200` (PR #4133, fechada) | kit `promo-tarefas` 0.19.8 em `_shared/promo-tarefas/*` (#4165) e `20261219160000_promo_eventos.sql` … `20261219196000_integ_zapp_destinos_barramento.sql` na `main` |
| `20261218090000_promo_eventos_inbox.sql`, `20261218091000_promo_eventos_outbox.sql`, `eventos-inbox/caixa.ts`, `eventos-inbox/index.test.ts` | `copilot/feat-eventos-inbox-kit-261218-0300` (PR #4067, fechada) | mesma malha 0.19.8 da #4165; a edge real é `tarefas-inbox` + `eventos-inbox` na `main` |

## Os 26 arquivos em `_arquivo-agentes/2026-12-15/` (backup de arquivamento)

| Pasta | Arquivos | Situação |
|---|---|---|
| `zapp-deep-link-colab` | 11 | implementado na PR **#4344** (`deepLinkZapp.ts`, `rascunhoDeepLink.ts`, `broadcastPendente.ts`, `EntradaDeepLinkZapp.tsx` + testes) |
| `zapp-integration-gateway` | 8 | portado íntegro para a PR **#4237** (`_shared/integration-auth.ts`, `integration-contract.ts`, `integration-keys.ts`, `20261216090000_integration_gateway_v1.sql`) |
| `zapp-zappsend` | 4 | portado para a **#4237** (`zapp-send`, `zapp-notify`, `webhook-dispatch`) |
| `f78-autosave-copilot` | 3 | coberto por **#4250** / **#4119** (autosave F78 na tela do Multiplix) |

São cópias de segurança de trabalho já preservado nas PRs acima; o restante das 63 branches sem PR tem
todos os arquivos dentro das árvores das 140 PRs abertas (151 dos 189 pares).

## Método (para reproduzir sem gastar horas)

1. Listar heads remotos: `git for-each-ref --format='%(refname:short)' refs/remotes/origin`.
2. Cruzar com `headRefName` das PRs abertas (`gh pr list --state open --limit 300`).
3. Para cada branch sem PR aberta, achar arquivo novo por **caminho**, não por linha:
   `git diff --diff-filter=A origin/main...origin/<b>` e descartar o que `git cat-file -e origin/main:<path>` já tem.
4. Para os que sobram, conferir se o caminho existe em **qualquer** árvore de PR aberta
   (`git ls-tree -r --name-only origin/<b>`); se não existir, comparar por basename/conceito e pelo
   comentário de fechamento da PR antiga (quase sempre aponta a PR que a superou).

`git cherry`, cobertura linha-a-linha e número de commits não medem perda: dão falso positivo em massa
quando a `main` é rebaseada ou o arquivo foi renomeado. O sinal decisivo é **arquivo novo por caminho**.

## Conclusão

As 292 branches remotas estão integralmente cobertas: 140 são cabeças de PRs abertas; das 152 sem PR,
151 pares arquivo-novo estão em árvores de PRs abertas e os 38 restantes são backup de arquivamento ou
versões superadas de algo que já está na `main`. **Nenhuma branch ou PR precisa ser preservada antes de
arquivar — a condição é o merge das PRs abertas que as carregam.**
