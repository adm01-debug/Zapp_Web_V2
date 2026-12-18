# Resgate — conferência arquivo a arquivo antes de fechar PR ou branch

Regra do dono: **nada de outro agente se perde**, nem trabalho parcial, e nenhuma PR/branch é fechada sem
certeza de que o conteúdo já está na `main` ou é mesmo obsoleto. Este documento é a prova dessa conferência
para a consolidação do resgate (PR #4257, branch `copilot/resgate-unificado-261218`, 1.038 arquivos).

Método: para cada PR, a lista completa de arquivos (`pulls/{n}/files`, paginada — a API corta em 100 por
página e três lotes vinham truncados) comparada com `git diff --name-only origin/main <consolidação>`. Todo
arquivo ausente da consolidação foi aberto e classificado individualmente.

## Os 10 lotes

| PR | Arquivos | Fora da consolidação | Veredito |
|---|---|---|---|
| #4228 | 400 | 0 | íntegro |
| #4229 | 26 | 0 | íntegro |
| #4230 | 30 | 0 | íntegro |
| #4231 | 21 | 0 | íntegro |
| #4232 | 229 | 4 | **exclusão correta** — ver abaixo |
| #4233 | 36 | 13 | **exclusão correta** — ver abaixo |
| #4234 | 97 | 0 | íntegro |
| #4235 | 10 | 0 | íntegro |
| #4236 | 284 | 0 | íntegro |
| #4237 | 37 | 0 | íntegro |

### #4233 — os 13 arquivos são **deleções** que seriam regressão

A PR não acrescenta esses 13: ela os **apaga**, e eles existem e funcionam na `main`.

| Arquivo | Linhas apagadas |
|---|---|
| `src/components/inbox/chat/ChatMessageInput.tsx` | 230 |
| `src/components/inbox/chat/__tests__/ChatMessageInput.reload-blocker.test.tsx` | 139 |
| `src/components/inbox/chat/__tests__/ChatMessageInput.trava-manutencao.test.tsx` | 94 |
| `src/hooks/copilot/useMinQuantityAlert.ts` | 73 |
| `src/hooks/copilot/useNonAnnoyingFollowUp.ts` | 69 |
| `src/hooks/copilot/useMinQuantityAlternative.ts` | 68 |
| `src/hooks/copilot/useBrandColors.ts` | 52 |
| `src/hooks/copilot/usePostRejection.ts` | 49 |
| `src/hooks/copilot/useTradeOffer.ts` | 40 |
| `src/hooks/copilot/useAiJudge.ts` | 28 |
| `src/hooks/copilot/__tests__/radar-hooks-unificados.test.ts` | 34 |
| `src/hooks/copilot/index.ts` | 9 (7 exports) |

**742 linhas de código vivo.** A consolidação não aplicou nenhuma dessas deleções — correto. **A #4233 não pode
ser mergeada como está**: mergeá-la removeria o campo de digitação do chat e 7 hooks do copiloto da `main`.
O que ela tem de legítimo (`+8` em `useObjectionHandler.test.ts`, `+1/-1` em `useObjectionHandler.ts`) já está
na consolidação.

### #4232 — os 4 docs têm marcador de conflito não resolvido

| Doc | Marcadores (`<<<<<<<` / `main perdedor`) | Cópia na `main` |
|---|---|---|
| `docs/pendencias/cidade-uf-origem-preenchidas-em-contacts-x056.md` | 4 | limpa |
| `docs/pendencias/escalonamento-automa-tico-de-sla-doc-cron-001-slaesc.md` | 5 | limpa |
| `docs/pendencias/estados-contados-unificados-dash025.md` | 9 | limpa |
| `docs/pendencias/origem-zapp-crm-360-resolvida-no-servidor-x125.md` | 7 | limpa |

A versão da `main` é a boa; a do lote carrega o conflito cru. Exclusão correta.

## PRs em conflito com a `main` (`dirty`) — trabalho preservado

Conflito não resolvido é o maior risco de perda silenciosa: a PR apodrece e alguém a fecha. As três foram
conferidas contra a consolidação.

| PR | Assunto | Onde está o trabalho |
|---|---|---|
| #4128 | origem de produção no CORS (`zapp-web-v2-rosy.vercel.app`) | **não está na `main`**, está na consolidação (`_shared/cors-origins.ts`) |
| #4092 | E20 — token da conexão nos call-sites de instância | na consolidação; `resolveInstanceToken` presente em `evolution-sync-actions.ts`, `evolution-sync`, `talkx-send`, `webhook-diagnostic` (a `main` só tinha no último) |
| #4102 | IA-048 e guardas de departamento | na consolidação (37 arquivos, todos cobertos) |

**Perda real encontrada:** no #4092 a consolidação hospedou o `resolveInstanceToken` numa variável em vez de
chamar inline duas vezes (equivalente, e melhor: uma chamada em vez de duas), mas **dois comentários de "por
quê" do E20 se perderam** — em `setupWebhook` e no segundo call-site de `fullSync`. Comentário de motivo é o
que impede um agente futuro de desfazer a correção achando que o token é supérfluo, então foram restaurados.

## Lote #3794–#3812

16 das 19 já mergearam. As 3 abertas estão assim de propósito: **#3794** e **#3799** tocam migration de produção
(regra: PR de DDL espera o dono); **#3807** é feature sem DDL e só estava `BEHIND` — branch atualizada.

## O que fica aberto de propósito

- **#4228–#4237**: fecham quando a #4257 mergear, com esta conferência como prova. **Exceto a #4233**, que deve
  ser fechada **sem** merge (ver acima).
- **5 PRs de DDL** (#4242, #4244, #4246, #4248, #4249): esperam o dono, por `docs/agentes/banco.md`.
- **#4257**: 1.038 arquivos, contém DDL — espera o dono.
