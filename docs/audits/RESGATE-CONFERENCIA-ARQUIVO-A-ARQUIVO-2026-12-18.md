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
| #4102 | IA-048 e guardas de departamento | na consolidação — **24 dos 37 arquivos byte-idênticos** (mesmo blob), 13 evoluídos, 0 ausentes |

**Perda real encontrada:** no #4092 a consolidação hospedou o `resolveInstanceToken` numa variável em vez de
chamar inline duas vezes (equivalente, e melhor: uma chamada em vez de duas), mas **dois comentários de "por
quê" do E20 se perderam** — em `setupWebhook` e no segundo call-site de `fullSync`. Comentário de motivo é o
que impede um agente futuro de desfazer a correção achando que o token é supérfluo, então foram restaurados.

### #4102 em detalhe — os 13 que diferem

Diferença de blob não é perda: a consolidação também absorveu o trabalho de outros agentes nos mesmos
arquivos. Para cada um dos 13 medi quantas linhas existem **só** na PR:

| Arquivo | Linhas só na PR | Veredito |
|---|---|---|
| `db-guard.yml`, `AIConversationAssistant.tsx`, `_shared/schemas.ts` | 0 | consolidação é superconjunto |
| `department-whatsapp-mode-*.test.sh`, `transfer-dept-*.test.sh` | 3 cada | só cabeçalho/caminho |
| `QueuesView.filaper.test.tsx` | 5 | renomeação de API |
| `QueuesView.tsx` | 16 | renomeação de API (ver abaixo) |
| `automation.config.json` | 30 | registro gerado, reordenado |
| `useQueueAlertDismissals.test.tsx` | 65 | teste da API antiga |
| `useQueueAlertDismissals.ts` | 109 | **implementação superada** (ver abaixo) |
| `ESTADO.md`, `types.ts`, `deployment-manifest.json` | 30 / 76 / 166 | arquivos gerados; o tipo `queue_alert_dismissals` está presente na consolidação |

O caso que exigiu olhar linha a linha foi o **FILAPER (dispensar alerta de fila)**. A PR tem 142 linhas no
hook; a consolidação tem **236** — é a versão evoluída de um terceiro agente, com os tipos renomeados
(`QueueAlertKind` → `QueueAlertType`) e três funções a mais (`chaveDaDispensa`, `mapDismissalRows`,
`silenciaAlerta`). A funcionalidade está inteira dos dois lados, e melhor na consolidação:

- a PR filtra o alerta dispensado **depois** de montar a lista; a consulta `estaSilenciado` da consolidação
  acontece **na geração de cada alerta** — mesma regra de "alerta que piorou reaparece", um passo antes;
- a consolidação ainda tem estado de erro (`erroDispensa`) e `data-testid="filaper-dispensados"`, que a PR
  não tem;
- a migration `20261212070000_filaper_dispensa_alerta_de_fila.sql` é **byte-idêntica** nos dois, então as
  duas versões falam com a mesma tabela.

Conclusão: a #4102 pode ser fechada quando a #4257 mergear. Nada dela se perde.

## A ordem "proibido exportar" não foi encontrada — decisão registrada

O resgate removeu, em três auditorias próprias (ZAPP-07, ZAPP-23, ZAPP-24), **todo o export do sistema**:
botões CSV e PDF do relatório da campanha, "Exportar CSV" dos relatórios avançados e "Exportar lista" da
supressão — e inverteu 4 arquivos de teste (130 linhas) para exigir a **ausência** dos botões.

Procurei a ordem em `AGENTS.md`, em `docs/` e na fonte gerada de regras: **não existe**. O que está escrito
diz o contrário — `docs/contexto/regras/manual/regras.md:96`: *"exportar/baixar é a flag `can_download` do
agente"* —, e há um sistema inteiro em cima disso (flag por perfil, com os gatilhos
`prevent_privilege_escalation` e `prevent_can_download_escalation`, migration `20261012032331`).

Manter a remoção também deixaria `src/lib/talkxCsv.ts`, `src/lib/talkxReportPdf.ts` e `baixarCsv`
(`src/utils/csvExport.ts`) **sem nenhum chamador**, e `getExportData` preso dentro de `useReportsData`.

**Resolvido pelo lado da `main`: os botões ficam.** Se a ordem existir e não foi encontrada, a remoção dos três
é uma PR só, com os testes no sentido certo. O `csvExport.ts` do resgate vinha ainda com os acentos
corrompidos (`relat?rios`), outro motivo para ficar o da `main`.

## Lote #3794–#3812

16 das 19 já mergearam. As 3 abertas estão assim de propósito: **#3794** e **#3799** tocam migration de produção
(regra: PR de DDL espera o dono); **#3807** é feature sem DDL e só estava `BEHIND` — branch atualizada.

## O que fica aberto de propósito

- **#4228–#4237**: fecham quando a #4257 mergear, com esta conferência como prova. **Exceto a #4233**, que deve
  ser fechada **sem** merge (ver acima).
- **#4241, #4244, #4246, #4248, #4249** (DDL): incorporadas à branch do resgate; o merge em produção continua
  esperando o dono, junto com a #4257.
- **#4257**: contém DDL — espera o dono.

## PRs recentes conferidas em 18/12/2026 (fechar sem merge depois da #4257)

- **#4260** — o `HEAD` do resgate já tem o alias `docker tag` digest→tag e o padrão de falha ampliado
  (unauthorized/denied/PostgREST/pull access denied). Absorvida; nada a fazer.
- **#4264** (branch `claude/chore-resgate-consolidado-261218-1130`) — os dois commits exclusivos (#3851 e
  #3877) já são ancestrais do `HEAD`; o terceiro só renumera migrations (`zapp18`, `tc005_gestor`, `zapp04`)
  e remove cópia idêntica. O `HEAD` já está sem duplicata e com as versões do resgate; o delta restante é
  reversão. Fechar sem merge.
- **#4126** (`58fc1e3d29f`, malha de inbox) — superada pelo `HEAD`. O efeito de colaborador que a PR pôs na
  edge (`caixa.ts` + `comEspelhoDeColaboradores`, chamando `external_sync_colaborador`) já vive no **banco**,
  pela migration `20261219160300_eventos_inbox_colaborador.sql` (`evento_inbox_efeito_colaborador`, gatilho
  `after insert on evento_inbox`, `eventos_aplicar_efeito_colaborador` e `eventos_reaplicar_colaboradores`),
  com mais cobertura (aceita `celular`/`telefone_celular` e completa DDI 55 em 10/11 dígitos). A PR editava
  `supabase/functions/eventos-inbox/index.ts`, pasta do kit que `scripts/check-promo-tarefas.mjs` reprova
  editar (`editado` + `caixa.ts`/`index.test.ts` criados fora do kit) — o `HEAD` mantém a borda idêntica ao
  kit 0.19.21. As migrations antigas (`20261215021000`–`20261215021300` e `20261218092000`) são idênticas, salvo
  comentário, às vigentes (`20261219160000`, `16100`, `16200`, `16300`). O que a PR testa de assinatura,
  envelope e contrato já é coberto pelos testes do kit (`recebedor.dialeto.test.ts`,
  `envelope.test.ts` 25, `assinatura.compativel.test.ts` 11, `contrato.receptor.test.ts` 8). Fechar sem merge.

## Deltas reais incorporados em 18/12/2026 (rodada 2)

Das 81 PRs abertas, 24 tinham arquivo que o `HEAD` do resgate ainda não tocava desde o merge-base. Os deltas de código já conferidos e aplicados na branch:

- **#3932** — `scripts/ci/e2e-isolated-legacy-workflow.unit.mjs`: aceita `apt-get update -o Acquire::Retries=3`
  antes do install do TLS (retry do mirror, PR #3844). `node --test`: 84/84.
- **#3937** (E12) — placeholder do ⌘K em `src/components/keyboard/CommandPaletteHost.tsx` passa a
  `Buscar ou digitar comando… (ex: tarefas, chatbot) · ⌘K` (prefixo preservado para os testes); entra
  `docs/pendencias/_orfaos-veredictos.md` (veredicto dos 8 órfãos do reconciliador) e a entrega no card E12.
  `paleta-unica.test.tsx`: 12/12.
- **#4036** — `scripts/ci/ci-local-lib.mjs`: escapa todos os metacaracteres de regex em `COMANDOS_ROOT`
  (CodeQL `js/incomplete-sanitization`, alerta #72). `ci-local.unit.mjs`: 39/39.
- **#4140** (DASH-059) — `src/hooks/gamification/useLeaderboard.ts`: memória de rank **por período**
  (`previousRanksRef[period]`); comparar a posição do mês com a de hoje inventava variação.
  `useLeaderboard.test.tsx`: 28/28.
- **#4142** — `scripts/e2e-isolated/migrations.mjs`: registra `20261219130000_cliente_respondeu_outbox_v1.sql`
  em `REVIEWED_VAULT` (blob `ced28411a3011aecfb0d14d2e38b2c7f5383f51b` confere com `git hash-object`).
  `e2e-isolated-migrations.unit.mjs`: 52/52.
