> **Anexo B da auditoria técnica de 25/12/2026** — Tipagem, Validação e Lógica de negócio.
> Relatório detalhado da frente que leu o código (`main` @ `d85cd2f7`). Dimensões: 18, 19 e 11.
> As notas deste anexo são as **propostas pela frente**; a nota final de cada dimensão está no [relatório principal](../AUDITORIA_TECNICA_20_DIMENSOES_2026-12-25.md) e prevalece onde houver diferença.
> Esta frente trabalhou sem rede e sem acesso ao banco. O que ela marcou como "NÃO VERIFICADO" e pôde ser conferido depois, ao vivo, está na lista abaixo.
>
> **Conferência ao vivo em 25/12/2026 (banco de produção por `SELECT`, GitHub e Vercel por API) — o que muda na leitura deste anexo:**
> - **Telefones em produção:** 5.836 contatos; por quantidade de dígitos — 11: 6 · 12: 2.099 · 13: 2.108 · 14: 200 · 15: 397 · 16: 2 · 18: 2. Na forma canônica proposta (DDI 55, com e sem o nono dígito) há **1 grupo de 2 contatos** em colisão entre os não excluídos. O risco é real, o estrago hoje é pequeno.
> - **Campanha em horário comercial:** confirmado — `talkx_campaigns.business_hours_only` tem padrão `false` em produção; das 10 campanhas existentes, 0 usam a opção.
> - **Arquivamento aos 30 dias:** confirmado que **não existe** — dos 54 jobs ativos em `cron.job`, nenhum arquiva conversa.
> - **QR Code só para admin:** confirmado que não está implementado — `get_connection_qr_code` e `get_connection_instance` aceitam supervisor.
> - **Contato bloqueado:** hoje há 0 contatos com `blocked_at` em produção; a lacuna de regra existe, sem efeito em dado por enquanto.
> - **Buckets (era "não auditável"):** 11 buckets, 3 públicos (`audio-memes`, `custom-emojis`, `stickers`), todos com limite de tamanho; 2 sem restrição de tipo de arquivo (`multiplix-voice`, `tarefas-anexos`).
> - **Tipos gerados:** produção tem 271 tabelas em `public`; o `types.ts` tem 269 (confirmado o atraso de 2 tabelas).
> - Notas finais: Tipagem 6, Validação 6,5 e Lógica de negócio 6,5 — iguais às propostas.

---

# Re-auditoria Zapp Web V2 — Parte B: Tipagem (18), Validação (19), Lógica de negócio (11)

- **Alvo:** `raiz do repositório` @ `d85cd2f7` (main, 25/12/2026 05:02 UTC).
- **Contexto usado:** `docs/contexto/ (branch `contexto`) → ` (código 25/12 05:12; snapshot do banco de PRODUÇÃO `manifest.json → gerado_em 2026-12-25T05:15:51Z`).
- **Método:** somente leitura, sem rede, sem MCP, sem build e sem suíte. Contagens por `rg`/`jq`/scripts `python3 -I`; provas por leitura dos arquivos.
- **Comparação:** auditoria de 28/11/2026 (`docs/audits/AUDITORIA_TECNICA_20_DIMENSOES_2026-11-28.md:85-87,117-123`).

## Resumo das notas

| # | Dimensão | 28/11 | 25/12 (proposta) | Movimento |
|---|---|---|---|---|
| 18 | Tipagem / Type Safety | 6 | **6** | igual |
| 19 | Validação | 6 | **6,5** | subiu 0,5 |
| 11 | Lógica de negócio | 7 | **6,5** | caiu 0,5 (achados novos, não regressão) |

## Universo medido (vale para as três dimensões)

| Conjunto | Definição | Arquivos | Linhas |
|---|---|---|---|
| `src` produto | `src/**/*.{ts,tsx}` sem `*.test.*`, `*.spec.*`, `__tests__/`, `src/test/`, `__mocks__/`, `src/vendor/promo-tarefas/`, `src/integrations/supabase/types.ts` | 2.056 | 322.845 |
| `src` testes | o complemento de teste | 2.365 | — |
| vendor | `src/vendor/promo-tarefas/**` (citado à parte) | 199 | — |
| edges produto | `supabase/functions/**/*.ts` sem testes | 232 | 71.971 |
| edges testes | `*.test.ts`, `_test.ts`, `__tests__/` | 280 | — |

Comando das listas: `rg --files src -g '*.ts' -g '*.tsx' | grep -Ev '(\.test\.|\.spec\.|/__tests__/|^src/test/|^src/vendor/promo-tarefas/|^src/integrations/supabase/types\.ts$|/__mocks__/)'` (e o equivalente para `supabase/functions`). Linhas: `xargs cat | wc -l`.

O repositório tem **101** pastas de edge function (`ls -d supabase/functions/*/ | grep -v '/_' | wc -l`) mais `_shared/` (112 entradas). O brief fala em 103; as 2 a mais não têm pasta no repo.

---

# 18. Tipagem / Type Safety — nota 6 (igual a 28/11)

## 18.1 Item a item do roteiro

| Item | Status | Evidência |
|---|---|---|
| `strict: true` | ⚠️ parcial | App: `tsconfig.app.json:28` `"strict": false`. Seis flags do conjunto estão ligadas à mão: `noImplicitAny` (:18), `strictNullChecks` (:29), `strictFunctionTypes` (:30), `noImplicitThis` (:31), `alwaysStrict` (:32), `strictBindCallApply` (:33). Faltam `useUnknownInCatchVariables`, `strictPropertyInitialization` e `strictBuiltinIteratorReturn`. Fora do conjunto, `noUncheckedIndexedAccess` e `exactOptionalPropertyTypes` não existem em nenhum tsconfig. `tsconfig.node.json:16` e `tsconfig.e2e.json:11` são `strict: true`. Edges: `supabase/functions/deno.json:1` não redefine `strict`, então vale o padrão estrito do Deno; `deno check` roda em PR (`.github/workflows/ci.yml:286`, job `edge-contracts`, exigido pelo gate em `ci.yml:475`). |
| `tsconfig.strict.json` | ❌ órfão | O arquivo existe (`tsconfig.strict.json:1-7`, estende o app com `strict: true`) e **ninguém o roda**: `rg -l "tsconfig\.strict" package.json .github scripts .husky eslint.config.js vite.config.ts vitest.config.ts` → 0 arquivos. Só é citado em docs (`docs/qa/04-PLANO.md:5312`). |
| Zero `any` | ⚠️ parcial | `src` produto: 52 ocorrências em 29 arquivos; edges: 99 em 36 arquivos (tabela 18.2). Não há `@ts-ignore`, `@ts-expect-error` nem `@ts-nocheck` em `src` produto nem nas edges (0/0/0). Vendor: 3 arquivos com `@ts-nocheck`. |
| Tipos compartilhados front × back | ⚠️ parcial | Existe o padrão, usado em 3 módulos: `src/lib/ai-vocabulary.ts:17`, `src/lib/multiplix-eligibility.ts:18`, `src/lib/ai-values.ts:16` fazem `export * from '../../supabase/functions/_shared/...'`. Não há pasta/pacote de contratos de payload. Régua copiada por comentário em vez de import: `src/components/admin/useAdminData.ts:116,454` (senha ≥ 8 da edge `create-user`), `src/hooks/communication/useTextToSpeech.ts:20` (teto 5000 da `ElevenLabsTTSSchema`). |
| Enums/unions para valores finitos | ⚠️ parcial | 295 unions de literais exportadas em linha + 38 multilinha; 239 `[...] as const`. Mas o banco só tem 9 enums (`types.ts`, bloco `Enums`); status são `text + CHECK`, então o tipo gerado é `string` (`types.ts:3047` `conversation_status: string`, `:10683` `talkx_campaigns.status: string`, `:6819` `messages.status: string \| null`). O union manual diverge do banco — ver 18.4-A. |
| Generics | ✅ ok | 67 funções exportadas genéricas em `src`; exemplos `src/lib/invokeEdge.ts:250` (`invoke<T>`), `supabase/functions/_shared/schemas.ts:729` (`parseBody<T>`), `src/hooks/realtime/useSupabaseRealtime.ts:214`. |
| Return types explícitos | ⚠️ parcial | `export function` com tipo de retorno anotado: `src/services` 37/38 (97%), `src/lib` 449/468 (95%), `src/hooks` 675/1.131 (59%), `src/components` 409/1.566 (26%, componentes React). Sem anotação, por exemplo: `src/hooks/admin/useAiAlertThresholds.ts:136`, `src/hooks/auth/useMFA.ts:285`, `src/services/contact-merge.service.ts:4`. `useQuery<...>` tipado: 38 de 375. |
| `strictNullChecks` | ✅ ok | `tsconfig.app.json:29`. Non-null `!` estimado: 82 em `src` (52 arquivos), 67 nas edges (22 arquivos). O `strictNullChecks: false` de `tsconfig.json:15` não tem efeito (`"files": []`, só referências). |
| Validação runtime das respostas (Zod) | ❌ falta | 92 chamadas `functions.invoke(` em 68 arquivos, 3 com genérico, 0 com schema. 209 `.rpc(` em 138 arquivos e 916 `.from('…')` em 311 arquivos, sem parse. Zod sobre retorno em **2** pontos, os dois em `src/hooks/sla/useSLANotifications.ts:53,130`. Há 83 type predicates manuais (`x is T`) em 67 arquivos e 1 `asserts` (`src/hooks/integrations/useTalkX.ts:185`). |
| Props tipadas | ✅ ok | 765 `interface/type *Props` em 631 arquivos (1.025 `.tsx` de produto); 0 `props: any`. Exceção: `src/components/inbox/ConversationListSidebar.tsx:60,62,64,66` — quatro props `any` no componente central do Inbox. |
| Tipos do banco gerados | ⚠️ parcial | `src/integrations/supabase/types.ts`: 19.696 linhas, 596.781 bytes, 269 tabelas, 17 views, 9 enums. Cobertura do uso real: os 172 nomes de RPC literais do front existem nos types; das 160 tabelas usadas, falta 1 (`ai_suggestion_outcomes`, `src/lib/aiSuggestionOutcome.ts:112`). Produção tem 2 tabelas que os types não têm: `ai_suggestion_outcomes` (migration `20261222030000`) e `talkx_compra_evento` (`20261221120000`) — atraso de 3 a 4 dias. Geração: `.github/workflows/types-sync.yml:29-44` (push na main em `supabase/migrations/**`, segunda 05:49 UTC, dispatch); abre PR, **não roda em `pull_request`**. Frescor conferido 1×/semana em `.github/workflows/db-live-guard.yml:296-314`, com `continue-on-error: true`. Nenhum dos dois reprova o PR que causou o drift. |
| Tipos do banco nas edges | ❌ falta | **0 de 87** arquivos de edge que chamam `createClient(` usam `createClient<Database>` (`xargs rg -l 'createClient<'` → 0). Exemplos: `supabase/functions/talkx-send/index.ts:168`, `supabase/functions/evolution-webhook/index.ts:70`, `supabase/functions/multiplix-send/index.ts:186`. Toda linha lida/escrita nas edges é `any`. Compensação parcial: `scripts/db-audit/supabase-usage-guard.mjs:1-17` confere nomes de tabela e RPC contra `supabase/schema-catalog.json` em PR (`.github/workflows/db-guard.yml:214`); colunas e formato de payload ficam sem checagem. |
| Zero `as` sem justificativa | ❌ falta | ~1,87 mil asserções em `src` e 946 nas edges (18.2). Amostra de 15: 8 injustificadas (18.3). |

## 18.2 Métricas

Comando-base: `xargs -a <lista> rg -o --no-filename -e '<padrão>' | wc -l` (ocorrências) e `rg -l` (arquivos).

| Padrão | `src` produto | edges produto | vendor |
|---|---|---|---|
| `: any` (`:\s*any\b`) | 15 / 10 arq. | 68 / 27 arq. | 5 / 2 |
| `as any` | 23 / 13 | 16 / 3 | 0 |
| `<any>` | 10 / 6 | 3 / 3 | 0 |
| `any[]` / `Array<any>` | 9 / 2 | 1 / 1 | 0 |
| `any` em posição de tipo (regex ampla) | **52 / 29** | **99 / 36** | 6 / 2 |
| `as unknown as` | **228 / 153** | 39 / 28 | 49 / 32 |
| `@ts-ignore` / `@ts-expect-error` / `@ts-nocheck` | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 3 |
| `eslint-disable … no-explicit-any` | 20 / 15 | 87 / 32 | 4 / 1 |
| `!` non-null (estimativa por regex) | 82 / 52 | 67 / 22 | 113 / 28 |
| `as X` (sem `as const`, sem comentário, sem import) | 2.097 matches | 946 | 556 |

Notas de método:
- A regex ampla de `any` é `(:\s*any\b|\bas\s+any\b|<any\b|\bany\[\]|,\s*any\s*>|\|\s*any\b|=>\s*any\b)`.
- Em testes: 62 `any` em `src`, 258 nas edges. O gerador de contexto conta 435 no total (`codigo/baseline.json → qualidade.any`, com testes). Os "397 + 258 = 655" de 28/11 não são comparáveis linha a linha com a minha contagem de produto; pelo número do gerador, a queda é 655 → 435.
- O contador de `as X` (`python3 -I /tmp/audB/as.py`) conta `as unknown as T` duas vezes; descontando, são cerca de 1.870 expressões em `src`.

Classificação automática das 2.097 asserções de `src` (mesmo script, por padrão de linha):

| Classe | Qtde | Leitura |
|---|---|---|
| retorno de banco/RPC/realtime afirmado (`(data ?? []) as X[]`, `payload.new as X`) | 539 | sem validação em runtime; injustificado como padrão |
| outros `as unknown as` | 189 | duplo cast |
| erro capturado afirmado (`err as {…}`) | 147 | consequência de `useUnknownInCatchVariables` desligado |
| client Supabase recastado | 69 linhas em 48 arquivos | `rg -c "supabase as unknown as\|\(supabase as any\)\|supabase as never"` |
| `as Record<string, unknown>` | 109 | estreitamento de `unknown`; em geral justificado |
| DOM/React | 60 | justificado |
| `as keyof`/`typeof`, literais, `never`, `any`, demais | ~980 | misto |

**Dívida aceita no typecheck** (`scripts/ci/typecheck-baseline.json`, `python3 -I` sobre o JSON):
- 93 entradas em 44 arquivos: 50 em código de produto, 43 em testes. Códigos: TS2339 ×36, TS2322 ×23, TS2345 ×14, TS2353 ×10.
- O número é o mesmo de 28/11, mas **o arquivo está podre**: pelo menos 17 entradas já não existem.
  - 13 são RPC/coluna que hoje está nos types, por exemplo `src/components/inbox/ChatPanel.tsx:375` (`transfer_conversation`), `src/hooks/system/useAppBootstrap.ts:90` (`app_bootstrap`), `src/hooks/ui/useOnboarding.ts:28` (`user_settings.onboarding_completed`).
  - 3 apontam para arquivos apagados (`src/hooks/gamification/__tests__/mutations.test.tsx`, `src/hooks/integrations/__tests__/useTalkXSuppression.test.ts` ×2).
  - 1 é `src/components/connections/ConnectionCard.tsx:221` (TS2304 `handleDisconnectDialogOpenChange`), hoje definido em `ConnectionCard.tsx:79`.
- O ratchet imprime `removidas=` mas só falha com `added.length > 0` (`scripts/ci/typecheck-ratchet.mjs:343-350`). Uma entrada morta deixa o mesmo erro voltar sem reprovar.
- **NÃO VERIFICADO:** quantos erros de tipo existem hoje. `node_modules/` está vazio nesta cópia e a regra proíbe build. Falta rodar `node scripts/ci/typecheck-ratchet.mjs` e ler `baseline=… atual=…`.
- `noImplicitAny`: `scripts/ci/implicit-any-baseline.json` = `{ "baseline": 0 }`. O script só é chamado por `package.json:29`; o que protege de fato é a flag em `tsconfig.app.json:18` somada ao ratchet de `tsc -b`.
- ESLint: `tseslint.configs.recommended` sem regras type-aware (`eslint.config.js:22`). Baseline de lint com 528 ocorrências, 40 de `no-explicit-any` (`scripts/ci/eslint-baseline.json`). Não há regra para `as`, `!` nem `no-unsafe-*`.

## 18.3 Amostra de 15 asserções `as` (leitura do trecho; `awk 'NR%140==37'` sobre a lista)

| # | Local | Trecho | Veredito |
|---|---|---|---|
| 1 | `src/components/admin/SendHealthPanel.tsx:90` | `valor as JanelaEnvio` (Select) | justificado (limite da lib de UI) |
| 2 | `src/components/dashboard/AgentPerformancePanel.tsx:129` | `v as typeof timeRange` | justificado |
| 3 | `src/components/inbox/useGlobalSearchData.ts:264` | `msg.contacts as {…} \| null` | **injustificado** (sobrepõe o tipo gerado do join) |
| 4 | `src/components/talkx/TalkXCampaignRunning.tsx:451` | `r.id as string` (payload realtime) | **injustificado** (sem validação) |
| 5 | `src/components/talkx/tracking/TalkXRecipientRowActions.tsx:63` | `data as Record<string, unknown>` após `typeof` | justificado |
| 6 | `src/hooks/admin/useSupervisorQueue.ts:162` | `q.id as string` após filtro de nulo | justificado (caberia type predicate) |
| 7 | `src/hooks/chat/journey/useJourneyTimeline.ts:276` | `(data ?? []) as Array<{id…}>` | **injustificado** |
| 8 | `src/hooks/copilot/useCopilotRetention.ts:216` | `(data ?? []) as unknown as LinhaAgregado[]` | **injustificado** (duplo cast em retorno de banco) |
| 9 | `src/hooks/groups/actions.ts:25` | `(payload as { error?: unknown }).error` | justificado |
| 10 | `src/hooks/integrations/useMultiplixDispatches.ts:165` | `… .total as number` após `typeof === 'number'` | justificado |
| 11 | `src/hooks/integrations/useTalkXConnectionStatus.ts:26` | `connectionId as string` | **injustificado** (non-null por cast) |
| 12 | `src/hooks/integrations/useTalkXTemplates.ts:167` | `(data ?? []) as TalkXTemplate[]` | **injustificado** (tipo manual paralelo ao gerado) |
| 13 | `src/hooks/system/useCRUD.ts:112` | `newData as Record<string, unknown>` | **injustificado** (CRUD genérico fura o tipo da tabela) |
| 14 | `src/lib/aiSuggestionOutcome.ts:112` | `supabase as unknown as ClienteOutcome` | justificado **temporário** (tabela fora dos types) |
| 15 | `src/pages/ViewRouter.tsx:69` | `Views.TasksModule as unknown as React.LazyExoticComponent<…>` | **injustificado** (esconde contrato de props do vendor) |

Resultado: 7 justificadas, 8 injustificadas (53%). A classe dominante é afirmar retorno de banco/realtime para um tipo escrito à mão.

## 18.4 Achados com evidência

- **A. Union de status divergente do banco, em três cópias.**
  - `src/types/chat.ts:10-17` declara 6 valores (`open, pending, waiting, resolved, closed, archived`) e se diz "fonte única… espelha o CHECK `chk_conversation_status_values`".
  - Produção aceita 4: `CHECK (conversation_status IS NULL OR conversation_status = ANY (ARRAY['open','waiting','resolved','archived']))` (`supabase/snapshot.json`, constraint `chk_conversation_status_values`, `validated=true`). A redução veio em `supabase/migrations/20261113171300_conversation_status_regras_e_so_por_rpc.sql`.
  - Outras duas definições, de 4 valores: `src/hooks/inbox/conversationArchive.ts:21` e `src/components/inbox/CloseConversationDialog.tsx:65`.
  - Efeito: `src/hooks/integrations/useTalkXSegments.ts:8,125` oferece `pending`/`closed` como filtro de segmento, e `src/hooks/admin/useSupervisorQueue.ts:34` filtra por `pending` — valores que o banco recusa.
- **B. Casts do client que já não têm motivo.**
  - `src/hooks/security/useCityWhitelist.ts:20-23` justifica o cast com "ainda não estão em types.ts"; `city_whitelist` e `geo_blocking_settings` já estão (`rg -c` → 5 das 5 tabelas conferidas).
  - `const db = supabase as unknown as any;` em `src/hooks/integrations/useTalkXSettings.ts:11`, `useTalkXOptoutKeywords.ts:25`, `useTalkXCrmLinkBatch.ts:39`, `useTalkXDataJobs.ts:20` — as tabelas existem nos types.
- **C. Edges sem tipo de banco** — item da tabela 18.1. É o maior buraco de tipagem do sistema: 72 mil linhas com `service_role` e nenhuma coluna conferida em compilação.
- **D. `tsconfig.strict.json` sem executor e baseline de typecheck com ≥17 entradas mortas** — 18.1 e 18.2.
- **E. Drift apontado pelo contexto é quase todo ruído.** `codigo/baseline.json → alertas.tabelas_com_drift_migration_vs_types` lista 9 tabelas (eram 6 em 28/11). Conferi:
  - 5 são falso positivo do parser na coluna `key` (`app_settings`, `edge_rate_limits`, `feature_flags`, `global_settings`, `talkx_settings`; por exemplo `supabase/migrations/20260905060000_feature_flags.sql:4`).
  - `contacts.consent_status` tem migration (`supabase/migrations/20260409014536_…sql:139`).
  - `talkx_contact_attributes`: os types batem com a produção (21 colunas em `supabase/tables/public/talkx_contact_attributes.md`). Quem diverge é a migration `20261011003016_talkx_contact_attributes_rls.sql:52-62` (`CREATE TABLE IF NOT EXISTS` com outro conjunto de colunas) — problema de reprodutibilidade de migration, não de tipo.
  - `chatbot_executions` e `external_collaborators`: **NÃO VERIFICADO** (exigiria comparar com o banco vivo).

## 18.5 Gaps para 10/10

1. `strict: true` no app (hoje faltam 3 flags; 469 `catch (x)` sem tipo contra 32 `catch (x: unknown)`).
2. Baseline de typecheck em zero e ratchet que reprove entrada morta.
3. Client Supabase tipado nas edges.
4. Zero `as unknown as` sem comentário de motivo (228 em `src`).
5. Tipos gerados conferidos no próprio PR da migration.
6. Fonte única de valores finitos derivada do banco (status, tipos de mensagem).
7. Contratos de request/response compartilhados front × edge.
8. Zod (ou equivalente) na resposta das 92 chamadas de edge e nas RPCs que devolvem `Json`.
9. Regras de lint para `as`, `!` e `any` com ratchet; nenhuma prop `any`.

## 18.6 Ações corretivas

| # | Título | Impacto | Esforço | Tipo | Arquivos | O que mudar | Critério de aceite |
|---|---|---|---|---|---|---|---|
| T1 | Podar o baseline de typecheck e fazer o ratchet reprovar entrada morta | Alto | Baixo | Código | `scripts/ci/typecheck-ratchet.mjs`, `scripts/ci/typecheck-baseline.json` | Em `main()`, depois do teste de `added`: `if (comparison.removed.length > 0) { console.error("Baseline com entradas resolvidas: rode --update-baseline"); return 1; }`. Regerar o baseline no mesmo PR. | CI mostra `baseline == atual`; baseline ≤ 76; reintroduzir um erro resolvido reprova. |
| T2 | Dar executor ao `tsconfig.strict.json`, por pasta | Alto | Médio | Config + Código | `tsconfig.strict.json`, `.github/workflows/ci.yml` (job `typecheck`), `package.json` | Acrescentar `"include": ["src/lib", "src/services", "src/types", "src/adapters"]` e o passo `node node_modules/typescript/bin/tsc -p tsconfig.strict.json --noEmit`. Ampliar o `include` a cada onda (`hooks`, depois `components`). No fim: `"strict": true` em `tsconfig.app.json:28` e apagar o arquivo. | Passo verde no CI; a cada onda o `include` cresce; ao final `strict: true` e o arquivo some. |
| T3 | Tipar o client das edges | Alto | Médio | Código | novo `supabase/functions/_shared/db.ts`, `.github/workflows/types-sync.yml`, edges | `types-sync` passa a copiar o `types.ts` para `supabase/functions/_shared/database.types.ts`. Fábrica única: `export const adminClient = () => createClient<Database>(requireEnv('SUPABASE_URL'), requireEnv('SUPABASE_SERVICE_ROLE_KEY'))`. Migrar primeiro `talkx-send`, `multiplix-send`, `evolution-webhook`, `external-send-message`. | `rg -l 'createClient\(' supabase/functions` cai de 87 para ≤ 5 (a fábrica e os clients externos); `deno check` verde. |
| T4 | Remover os casts do client que ficaram sem motivo | Médio | Baixo | Código | 48 arquivos, a começar por `src/hooks/integrations/useTalkX*.ts`, `src/hooks/security/useCityWhitelist.ts` | Trocar `supabase as unknown as …` por `supabase` onde a tabela/RPC já está nos types. | `rg -c "supabase as unknown as\|\(supabase as any\)"` ≤ 5, cada um com comentário e data. |
| T5 | Conferir os types no PR da migration | Alto | Médio | Config (CI) | `.github/workflows/db-guard.yml`, `scripts/db-audit/gen-types.sh` | O DB Guard já sobe um Postgres descartável com as migrations. Gerar os types a partir dele e comparar com `src/integrations/supabase/types.ts`; divergiu, falha com o diff (ou commita no PR). | PR que cria tabela sem atualizar os types fica vermelho; some a janela de dias que hoje gera `as unknown as`. |
| T6 | Fonte única de status derivada do banco | Médio | Baixo | Código + Teste | `src/types/chat.ts`, `src/hooks/inbox/conversationArchive.ts`, `src/components/inbox/CloseConversationDialog.tsx`, `src/hooks/admin/useSupervisorQueue.ts`, `src/hooks/integrations/useTalkXSegments.ts` | `CONVERSATION_STATUSES = ['open','waiting','resolved','archived'] as const`; as outras duas definições viram import. Teste unitário que lê o CHECK em `supabase/schema-catalog.json` e compara com a constante. | 1 definição no repo; o teste falha se o CHECK mudar sem o front. |
| T7 | Validar a resposta das edges no ponto único de chamada | Alto | Médio | Código | `src/lib/invokeEdge.ts` e chamadores | Parâmetro opcional `schema?: z.ZodType<T>`; com ele, `schema.safeParse(data)` e erro tipado em caso de falha. Migrar as 6 chamadas que já usam `invokeEdge` e depois as 92 de `functions.invoke`. | 100% das chamadas de envio, IA e campanha com schema; regra de lint proíbe `functions.invoke(` fora de `invokeEdge.ts`. |
| T8 | Contratos de payload compartilhados | Médio | Médio | Código | novo `supabase/functions/_shared/contracts/*.ts` (TS puro), reexport em `src/lib/contracts/` | Repetir o padrão de `src/lib/ai-values.ts:16`: o tipo de request/response mora na edge e o front reexporta. | `useAdminData.ts:116,454` e `useTextToSpeech.ts:20` importam a constante em vez de copiá-la. |
| T9 | Lint para escapes de tipo, com ratchet | Médio | Baixo | Config | `eslint.config.js` | `'@typescript-eslint/consistent-type-assertions': ['warn', { assertionStyle: 'as', objectLiteralTypeAssertions: 'never' }]`, `'@typescript-eslint/no-non-null-assertion': 'warn'`, e `no-restricted-syntax` para `as unknown as`; o lint-ratchet existente congela o total. | Baseline de lint registra o total e ele só desce. |
| T10 | Tipar as 4 props `any` do Inbox | Médio | Baixo | Código | `src/components/inbox/ConversationListSidebar.tsx:56-67` | `inbox: ReturnType<typeof useRealtimeInbox>` e equivalentes para as outras três. | 0 `any` no arquivo; somem as entradas TS2322 de `ConversationListSidebar.tsx:363,596` do baseline. |

## 18.7 Nota e caminho

**Nota 6 (igual).** O que segura: `noImplicitAny` e `strictNullChecks` ligados, zero `@ts-ignore`, edges checadas em modo estrito em PR, types do banco a 1 tabela da cobertura total do uso do front, guard de nomes de tabela/RPC. O que impede subir: `strict` continua `false`, o baseline de 93 não desceu e apodreceu, as edges não usam os tipos do banco (achado novo), 228 `as unknown as` e nenhuma validação em runtime na fronteira. O `any` de produto caiu, mas boa parte virou `as unknown as`.

Caminho: **6 → 7** com T1, T4, T6, T10 (dias). **7 → 8** com T2 nas pastas `lib`/`services`, T3 nas 4 edges de envio e T5 (uma a duas semanas). **8 → 10** com `strict: true` global, T7/T8 completos e baseline zero.

---

# 19. Validação — nota 6,5 (subiu 0,5)

## 19.1 Item a item do roteiro

| Item | Status | Evidência |
|---|---|---|
| Front (feedback imediato) | ⚠️ parcial | Zod em 6 arquivos de produto: `src/hooks/auth/useAuthForm.ts:124`, `src/pages/ForgotPassword.tsx:61`, `src/pages/ResetPassword.tsx:133`, `src/lib/schemas/slaRule.ts` + `src/components/settings/sla/SLARuleFormDialog.tsx`, `src/hooks/sla/useSLANotifications.ts:53,130` (eram 1 em 28/11). `react-hook-form` + `zodResolver`: **1** formulário. O resto é `useState` com validação manual: 186 arquivos com `<Input`, 46 com `<Textarea`, 14 com `<form`. `src/components/ui/form.tsx` consta como componente órfão (`codigo/baseline.json → componentes_orfaos`). `src/lib/zappSchemas.ts` (`contatoSchema`, `campanhaSchema`) só é importado por teste — código morto. `aria-invalid` em 21 arquivos. |
| Backend (nunca confiar no front) | ⚠️ parcial | Edges: 49 das 101 validam o corpo com Zod; cerca de 30 leem corpo sem schema; cerca de 22 não têm corpo relevante (19.2). Escritas diretas do front via PostgREST (916 `.from(` em 311 arquivos) dependem de RLS + constraints: produção tem **376 CHECK**, 366 FK, 91 UNIQUE em `public` (`jq` em `supabase/snapshot.json`; eram 263 CHECK em 28/11). |
| Schema compartilhado (Zod nos dois lados) | ❌ falta | Nenhum schema é importado pelos dois lados. Três fontes de Zod: front `zod ^4.6.7` (`package.json:119`), com um arquivo em `zod/v3` (`src/lib/schemas/slaRule.ts:1`); edges `npm:zod@3.23.8` (`supabase/functions/_shared/schemas.ts:5`); kit de tarefas `https://deno.land/x/zod@v3.22.4` (`supabase/functions/_shared/promo-tarefas/eventos.ts:9`). |
| Mensagens de erro claras | ⚠️ parcial | Edge: resposta 422 estruturada `{ error: { code: 'VALIDATION_ERROR', message, fields } }` (`supabase/functions/_shared/schemas.ts:746-760`) usada em 39 funções; erros 5xx não vazam detalhe (`_shared/validation.ts:145-186`). Front: 407 `toast.error("…")`, a maioria genérica ("Não foi possível…" 67, "Erro ao enviar" 17, "Erro ao salvar" 14). `FormMessage` (erro por campo) aparece 4 vezes. |
| Upload (MIME + magic bytes) | ⚠️ parcial | Anexo do chat: MIME + tamanho + assinatura dos primeiros 16 bytes (`src/utils/whatsappFileTypes.ts:107,140-216`, chamado em `src/components/inbox/useFileUploadLogic.ts:153,170`). Edges de voz: teto no `content-length` + magic bytes (`_shared/sts-upload.ts:82`, `elevenlabs-sts/index.ts:73-78`, `voice-changer/index.ts:85-104`). Dos 20 arquivos do front que fazem upload para o Storage, **2** conferem conteúdo. O anexo de mensagem **agendada** sobe sem validação nenhuma: `src/components/inbox/ChatPanel.tsx:450-460`. Buckets: limites por migration (19.3-E); configuração real em produção **não auditável** (`supabase/storage.md` veio vazio). |
| Formatos BR (CPF, CNPJ, e-mail, telefone, CEP) | ⚠️ parcial | CNPJ: `src/lib/cnpjUtils.ts:10` com dígito verificador e teste, usado em 1 formulário (`src/components/crm360/CompanyFormDialog.tsx:76,86`). E-mail: regex no front (`src/components/contacts/useContactFormValidation.ts:4-7`) e CHECK no banco em `contacts` e `email_messages`. CEP: só máscara (`src/components/contacts/ContactForm.tsx:82`). CPF: não há validador (o sistema só mascara para IA). **Telefone: quatro regras diferentes e criação de contato sem DDI nem nono dígito** (19.3-B). |
| Limites de tamanho | ❌ falta | `maxLength=` em 29 de 232 arquivos com `<Input`/`<Textarea` (53 ocorrências para 425 campos). No banco, 41 CHECK de comprimento, concentrados em tabelas novas. Tabelas de texto digitado sem nenhum limite: `messages` (16 colunas `text`), `contact_notes` (4), `team_messages` (7), `conversation_tasks` (5), `scheduled_messages` (5), `automations` (3), `chatbot_flows` (4); `contacts` (25) só tem "telefone não vazio". |
| Sanitização de HTML/Markdown | ✅ ok | Os 8 `dangerouslySetInnerHTML` de produto estão tratados. E-mail e assinatura por DOMPurify em instância isolada (`src/lib/emailHtml.ts:127-149`; usos em `EmailThreadView.tsx:52,121`, `EmailChatBubble.tsx:57,165`, `EmailComposer.tsx:121,524`, `EmailSignaturesSettings.tsx:112,146,208`). Markdown do WhatsApp escapa tudo antes de formatar (`src/components/inbox/chat/MarkdownPreview.tsx:7-14`). Links: `escapeHtml` + `encodeURI` (`src/components/inbox/LinkPreview.tsx:89-92`). Gráfico: `sanitizeCssIdent` (`src/components/ui/chart.tsx:72`). Os 4 `innerHTML =` são strings estáticas. Tiptap só em `src/components/gmail/EmailRichTextEditor.tsx`. Ressalva: o bucket público `custom-emojis` aceita `image/svg+xml` (`supabase/migrations/20260319005455_…sql:36`). |
| Ranges numéricos | ⚠️ parcial | 121 CHECK numéricos em produção. Nas edges há `clampInt` (`evolution-sync/index.ts:119-121`), `normalizarLimite` (`ai-usage-outbox-drain/index.ts:96-104`) e fallback para valor inválido (`talkx-send/index.ts:264-268`). Front: 43 `type="number"`, 53 `min=`, 42 `max=`. Sem teto: `recover-corrupted-audios/index.ts:109,120` usa `batch_size`/`offset` do corpo direto em `.range()`. |
| Validação de relações / transição de estado | ✅ ok | Conversa: `trg_contacts_fsm_transition` → `enforce_conversation_status_transition` e `trg_contacts_conversation_status_rpc_only` → `guard_conversation_status_direct_update` (`supabase/triggers.md:34-35`; fontes em `supabase/functions/public/`). Mensagem agendada: `trg_scheduled_messages_state_machine`. Consentimento: `trg_contacts_consent_status_guard`. 366 FKs. 162 CHECK de lista de valores. |
| Validadores custom testados | ✅ ok | Há teste para `telefoneBR`, `cnpjUtils`, `emailHtml`, `whatsappFileTypes`, `useContactFormValidation`, `ipValidation`, `linkPreviewUtils`, `slaRule` (4), `scheduledReportValidation`; nas edges, 9 testes importam `_shared/schemas.ts`. Sem teste: `normalizeBrazilianPhone` (`_shared/schemas.ts:995`), que também não tem chamador. |

## 19.2 Edges: quem valida o corpo

Método: `python3 -I /tmp/audB/edges.py` sobre os arquivos não-teste de cada pasta (padrões `req.json()/text()/formData()`; `parseBody(`, `.safeParse(`, `Schema.parse(`), seguido de leitura do trecho de corpo das funções sem Zod. A contagem é aproximada em ±2 por causa de funções que delegam a `_shared/`.

| Classe | Qtde | Funções |
|---|---|---|
| Corpo validado com Zod | 49 | 48 com `parseBody`/`safeParse` local + `evolution-webhook` (corpo lido como texto pelo validador HMAC, `evolution-webhook/index.ts:126-149`). 39 delas devolvem `VALIDATION_ERROR` estruturado. |
| Corpo sem Zod, validação manual campo a campo | ~22 | `connection-health-check` (:667-674), `external-send-message` (:361-365), `cliente-respondeu-despachar` (:399-404), `ai-kb-ingest` (:134-139), `message-delivery` (:230-235), `auth-login` (:247-251), `fetch-link-preview` (:368-369), `webhook-replay` (:109-113), `recover-message-media` (:233-236), `talkx-ai` (:446-452), `external-db-proxy` (:81-87, lista de tabelas permitidas), `talkx-link` (:205-208, HMAC + teto), `assistant-gateway` (:413-419), `automation-suggest-reply` (:190-195), `integration-messages` (:172-180), `ai-usage-outbox-drain`, `elevenlabs-sts`, `voice-changer`, `evolution-sync` (parcial, ver abaixo), `voice-copilot-action`, `crm-integration` (:97-116 + `_shared/crm-integration-contract.ts:147,168`), `csp-report`, `tarefas-api` (kit: `_shared/promo-tarefas/api.ts:45-53`). |
| **Corpo usado direto (desestruturação ou cast, sem checar tipo/formato)** | 8 | ver lista abaixo |
| Sem corpo relevante (cron, token, health, desativada) | ~22 | `ai-jobs-worker`, `auto-close-conversations`, `batch-fetch-avatars`, `cleanup-rate-limit-logs`, `csat-dispatch`, `elevenlabs-agent-token`, `elevenlabs-scribe-token`, `eventos-despachante`, `eventos-inbox` (kit, envelope em Zod), `get-mapbox-token`, `get-sip-password`, `gmail-cron-sync`, `health`, `metrics`, `migrate-media-storage`, `public-api` (devolve 410, `public-api/index.ts:7`), `searchbox-budget-alert`, `status`, `talkx-data-jobs`, `talkx-scheduler`, `talkx-storage-purge`, `tarefas-inbox`. |

As 8 que **não validam**, por prioridade (escrevem no banco ou chamam terceiros):

| # | Função | Evidência | Escritas / RPC / fetch (local) | Risco |
|---|---|---|---|---|
| 1 | `talkx-send` (motor de campanha Talk X) | `index.ts:225-226` `const body = await req.json(); const { campaignId, action, reason } = body;`; `:233-241` cast `body as { templateContent: string; phone: string; … }`; `:290` `phone.replace(/\D/g, "")` | 9 / 33 / 0 | Envia WhatsApp e grava. `phone` numérico vira TypeError → 500. Sem teto de `templateContent`. Exige admin/supervisor (`:201-206`). |
| 2 | `multiplix-send` (motor Multiplix) | `index.ts:272-276` `const { dispatchId, action } = body;` só confere presença | 3 / 32 / 1 | `dispatchId` que não é UUID chega ao banco e volta 500. |
| 3 | `copilot-live` | `index.ts:95` `const payload: TickPayload = await req.json();` (anotação sobre `any`); `:108-116` lê `conversation_tasks` por `payload.contact_id` com client `service_role` (`:38-40`); `:129-136` insere em `copilot_sessions` | 5 / 0 / 0 | Tipo afirmado sem checar. `contact_id` do cliente é usado numa leitura que ignora a RLS. Consta como edge sem chamador no front (`codigo/baseline.json → edges_orfas`). |
| 4 | `recover-corrupted-audios` | `index.ts:109` `const { batch_size = 20, offset = 0, dry_run = false } = await req.json()…`; `:120` `.range(offset, offset + batch_size - 1)` | 1 / 1 / 1 + storage | Sem tipo e sem teto de lote. |
| 5 | `webhook-diagnostic` | `index.ts:69-71` `body.action`, `body.instanceName` direto; `:130` `String(instanceName)` | 0 / 1 / 6 | Nome de instância vai para chamadas ao provedor sem regex (as vizinhas usam `INSTANCE_NAME_RE`). |
| 6 | `evolution-sync`, ação `setup-webhook` | `index.ts:132` passa `body.webhookUrl`; `_shared/evolution-sync-actions.ts:227-231` `const webhookUrl = webhookUrlOverride \|\| …` e envia `url: webhookUrl` ao provedor | via `_shared` | **URL de webhook da instância definida pelo corpo, sem validação nem lista de hosts.** Quem tem papel admin/supervisor (ou roubar a sessão de um) redireciona todo o tráfego de entrada do WhatsApp para um host qualquer. O front não usa esse campo (`rg "webhookUrl" src` não acha chamada a `evolution-sync` com ele). O resto do corpo dessa função é bem validado (`:111-121`). |
| 7 | `talkx-report` | `index.ts:81` `const { campaignId } = await req.json() as { campaignId: string };` | 0 / 0 / 1 | Só presença. |
| 8 | `get-call-recording` | `index.ts:144-146` só presença de `callId`; leitura passa por RLS (`:148-152`) | 0 / 0 / 1 | Baixo. |

## 19.3 Achados com evidência

- **A. Front valida pouco com schema.** Quatro formulários usam Zod (login, esqueci a senha, redefinir senha, regra de SLA). Os de maior escrita — contato, conexão, campanha, usuário, automação — usam checagem manual. Exemplo: `src/components/contacts/useContactsCRUD.ts:135-138` só confere `name` e `phone` preenchidos.
- **B. Telefone: quatro regras e nenhuma chave canônica imposta.**
  1. Front, `src/lib/telefoneBR.ts:44-73`: exige DDD válido e **recusa** celular sem o 9 (`celular_sem_nove`, `fixo_invalido`). Único chamador: `src/hooks/system/useDeepLinkTelefone.ts:88`.
  2. Edge, `supabase/functions/_shared/schemas.ts:995-1012`: para 10 dígitos começando em 6–9, **acrescenta** o 9. Sem chamador (`rg "normalizeBrazilianPhone"` só acha a definição) e sem teste.
  3. Banco, gatilho `normalize_contact_phone` (`supabase/functions/public/normalize_contact_phone__…sql`): só remove o que não é dígito. Não põe DDI nem trata o nono dígito.
  4. Formulário, `src/components/contacts/useContactFormValidation.ts:9-12`: aceita qualquer coisa de 10 a 15 dígitos.
  - Criação de contato pela tela grava o que foi digitado, sem DDI 55: `src/components/contacts/useContactsCRUD.ts:149` (`phone: newContact.phone.replace(/\D/g, '')`) e `src/hooks/chat/useNewConversation.ts:143-147` (duplicidade conferida por igualdade exata em `:144`).
  - `contacts.phone` é `UNIQUE` com um único CHECK, `length(btrim(phone)) > 0` (`supabase/tables/public/contacts.md:62,70`); não há CHECK de formato, embora `crm_contact_links.normalized_phone` tenha `~ '^[0-9]{8,15}$'`.
  - Consequência: o mesmo número pode existir como `41999998888` (digitado), `5541999998888` e `554199998888` (JID do WhatsApp sem o 9). A entrada pelo webhook se protege com variantes do nono dígito (`_shared/evolution-helpers.ts:302`, função SQL `phone_variants`); a criação manual não. Além disso, a regra de audiência exige `phone ~ '^[0-9]{10,15}$'`, que um número de 11 dígitos sem DDI satisfaz — a campanha tenta enviar para um número sem código de país.
  - **NÃO VERIFICADO:** quantos contatos de produção estão fora do padrão `55` + DDD + número (exige consulta ao banco).
- **C. `evolution-sync` aceita URL de webhook arbitrária** — linha 6 da tabela 19.2.
- **D. Motores de campanha sem schema** — linhas 1 e 2 da tabela 19.2. São as duas funções que mais escrevem e mais enviam mensagem.
- **E. Upload: limites do front e do bucket não conversam.**
  - Front aceita documento de até 100 MB (`src/utils/whatsappFileTypes.ts:69`) e envia para `whatsapp-media` (`src/components/inbox/useFileUploadLogic.ts:189`). A migration fixa 25 MiB nesse bucket (`supabase/migrations/20261010130000_storage_limits_whatsapp_audio_multiplix.sql:18-19`). Um PDF de 40 MB passa na tela e falha no Storage.
  - `scripts/db-audit/storage-buckets-baseline.json` registra `whatsapp-media` com 6 tipos MIME, nenhum de documento, e não lista os buckets `talkx-media` (migration `20261129173000`) nem `tarefas-anexos` (`20261219150000`). O validador desse baseline só compara `public` e `file_size_limit` e só é chamado pelo próprio teste (`scripts/db-audit/storage-buckets-baseline.js:13-42`).
  - **NÃO AUDITÁVEL:** `allowed_mime_types` e `file_size_limit` reais de produção. `supabase/storage.md` veio com "_nenhum_" e o README do snapshot marca "buckets 0"; falta o papel do snapshot conseguir ler `storage.buckets`.
  - `allowed_mime_types` do Storage confia no `Content-Type` declarado pelo cliente. Só os 2 pontos com magic bytes no front e as edges de áudio conferem conteúdo.
- **F. Texto sem teto no banco** — item "Limites de tamanho". Qualquer usuário autenticado grava megabytes em `contact_notes`, `team_messages` ou `conversation_tasks` pelo PostgREST, dentro do que a RLS dele permite.
- **G. Tipo do front lista status que o banco recusa** — 18.4-A. É também falha de validação: a tela deixa escolher um valor que o CHECK rejeita.

## 19.4 Gaps para 10/10

1. Schema em 100% das edges que leem corpo (faltam ~30; 8 sem validação alguma).
2. Um schema por contrato, importado por front e edge, com uma única versão de Zod.
3. Formulários de escrita com schema e erro por campo.
4. Telefone com função canônica única e CHECK de formato em `contacts.phone`.
5. Teto de tamanho em todo texto digitado (banco + `maxLength`).
6. Upload por um helper único (MIME + assinatura + tamanho) e limites iguais aos do bucket.
7. Lista de hosts permitidos para toda URL recebida em corpo.
8. Configuração de buckets auditável e guardada por baseline vivo.

## 19.5 Ações corretivas

| # | Título | Impacto | Esforço | Tipo | Arquivos | O que mudar | Critério de aceite |
|---|---|---|---|---|---|---|---|
| V1 | Fechar a URL de webhook do `evolution-sync` | Alto | Baixo | Código | `supabase/functions/evolution-sync/index.ts:132`, `supabase/functions/_shared/evolution-sync-actions.ts:223-231` | Remover o parâmetro `webhookUrlOverride`, ou aceitar só `new URL(v).origin === new URL(supabaseUrl).origin && pathname === '/functions/v1/evolution-webhook'`; fora disso, 400. | Teste em `evolution-sync/index.test.ts`: `webhookUrl` de outro host devolve 400 e não chama o provedor. |
| V2 | Schema Zod nos dois motores de campanha | Alto | Baixo | Código | `supabase/functions/_shared/schemas.ts`, `talkx-send/index.ts:225`, `multiplix-send/index.ts:272` | `TalkXSendSchema = z.discriminatedUnion('action', [z.object({ action: z.literal('test'), templateContent: SafeStringSchema(65536), phone: z.string().regex(/^\+?[\d\s().-]{10,20}$/), connectionId: UUIDSchema, … }), z.object({ action: z.enum(['start','pause','resume','cancel']), campaignId: UUIDSchema, reason: z.string().max(500).optional() })])`; `parseBody` + `validationErrorResponse`. Mesmo desenho para `MultiplixSendSchema` (`dispatchId: UUIDSchema`). | Corpo com `phone: 123` ou `dispatchId: "x"` devolve 422 com `fields`; testes de contrato cobrem. |
| V3 | Schema nas outras 6 funções sem validação | Médio | Baixo | Código | `copilot-live/index.ts:95`, `recover-corrupted-audios/index.ts:109`, `webhook-diagnostic/index.ts:69`, `talkx-report/index.ts:81`, `get-call-recording/index.ts:144`, `voice-copilot-action/index.ts:119` | `parseBody` com UUID, enum de ação e teto numérico (`batch_size: z.number().int().min(1).max(100)`). No `copilot-live`, trocar a leitura de `conversation_tasks` para o client do usuário (ou conferir `can_edit_contact`). | As 8 funções da tabela 19.2 saem da lista; `python3 -I /tmp/audB/edges.py` mostra 0 em "corpo usado direto". |
| V4 | Telefone canônico em um lugar só | Alto | Médio | Código + Migration | `supabase/functions/_shared/messaging/phone.ts`, `src/lib/telefoneBR.ts`, `src/components/contacts/useContactsCRUD.ts:149`, `src/hooks/chat/useNewConversation.ts:143`, `src/components/contacts/useContactFormValidation.ts:9`, nova migration | (1) Decidir a regra (aceitar e completar, ou recusar) e deixar uma função só, reexportada para o front como em `src/lib/ai-values.ts`. (2) Criação de contato chama a função e procura duplicidade por `phone_variants`. (3) Migration: `ALTER TABLE contacts ADD CONSTRAINT contacts_phone_formato CHECK (is_lid_legacy OR phone ~ '^[0-9]{10,15}$') NOT VALID;`, saneamento, depois `VALIDATE`. (4) Apagar `normalizeBrazilianPhone` morto. | Digitar "(41) 99999-8888" cria `5541999998888`; tentar o mesmo número sem o 9 acusa duplicidade; `VALIDATE CONSTRAINT` passa. |
| V5 | Teto de tamanho nos textos digitados | Médio | Baixo | Migration + Código | nova migration; `src/components/ui/input.tsx`/`textarea.tsx` ou constantes em `src/lib/limits.ts` | `ALTER TABLE contact_notes ADD CONSTRAINT … CHECK (char_length(content) <= 10000) NOT VALID;` e equivalentes em `messages.content` (65.536), `team_messages.content`, `conversation_tasks.title/description`, `scheduled_messages.content`, `contacts.name/company`. Mesmos números em `maxLength`. | CHECK validado nas 7 tabelas; `maxLength` nos campos correspondentes; insert de 1 MB devolve 23514. |
| V6 | Um helper de upload para os 20 pontos | Médio | Médio | Código | novo `src/lib/storageUpload.ts`; `src/components/inbox/ChatPanel.tsx:460` e os outros 17 sem assinatura | `uploadValidado(bucket, path, file)` roda `validateFile` + `validateFileContent` com limites por bucket; alinhar `whatsappFileTypes.ts:69` ao bucket (25 MiB), ou subir o bucket por migration se 100 MB for a regra. | `rg "storage\s*\.from\([^)]*\)\s*\.upload\(" src` só acha o helper; anexo agendado inválido é barrado antes do Storage. |
| V7 | Tornar os buckets auditáveis e tirar SVG do bucket público | Médio | Baixo | Config + Migration | gerador do snapshot (`contexto`), `scripts/db-audit/storage-buckets-baseline.json`, nova migration | Dar leitura de `storage.buckets` ao papel do snapshot; atualizar o baseline (incluir `talkx-media`, `tarefas-anexos`, comparar `allowed_mime_types`) e rodá-lo no `db-live-guard`. `UPDATE storage.buckets SET allowed_mime_types = array_remove(allowed_mime_types, 'image/svg+xml') WHERE id = 'custom-emojis';`. | `supabase/storage.md` lista os buckets; guard vivo falha em divergência; `custom-emojis` sem SVG. |
| V8 | Schemas compartilhados e uma versão de Zod | Médio | Médio | Código | `supabase/functions/_shared/schemas.ts`, `src/lib/schemas/`, `package.json` | Extrair os schemas de contrato para módulos sem import de Deno e reexportar no front; alinhar a versão (edge em `npm:zod@4` ou os compartilhados em `zod/v3`). Decidir o destino de `src/lib/zappSchemas.ts` (usar ou apagar). | ≥ 5 contratos (login, criar usuário, enviar mensagem, TTS, campanha) com schema único; some a régua copiada em `useAdminData.ts:116,454`. |
| V9 | Formulários de escrita com schema e erro por campo | Médio | Médio | Código | `src/components/contacts/ContactForm.tsx`, criação de usuário em `src/components/admin/`, conexão, campanha | `useForm({ resolver: zodResolver(schema) })` com `src/components/ui/form.tsx`; mapear `VALIDATION_ERROR.fields` da edge para `setError`. | ≥ 5 formulários com `zodResolver`; `form.tsx` deixa de ser órfão. |

## 19.6 Nota e caminho

**Nota 6,5 (subiu 0,5).** Subiu porque a validação no servidor cresceu de fato: 49 edges com schema Zod (28/11 falava em ~20 arquivos), 376 CHECK em produção (eram 263), resposta 422 estruturada em 39 funções, transição de status imposta por gatilho com escrita só por RPC, HTML sanitizado em todos os pontos, magic bytes no anexo do chat e nas edges de áudio. Não passa de 6,5 porque os dois motores de campanha não têm schema, o telefone — dado mais crítico de um CRM de WhatsApp — não tem chave canônica imposta, uma edge aceita URL de webhook arbitrária, não há schema compartilhado e o front continua quase sem Zod (6 arquivos, 1 formulário com resolver).

Caminho: **6,5 → 7,5** com V1, V2, V3, V5 (dias). **7,5 → 8,5** com V4, V6, V7 (uma a duas semanas). **8,5 → 10** com V8, V9 e 100% das edges com schema.

---

# 11. Lógica de negócio — nota 6,5 (caiu 0,5)

## 11.1 Item a item do roteiro

| Item | Status | Evidência |
|---|---|---|
| Regras isoladas em camada própria | ⚠️ parcial | As regras vivem em quatro lugares. **SQL**: 730 funções e 204 gatilhos em produção (`supabase/README.md`, resumo). **Edges**: 101 funções + 112 entradas em `_shared/`. **`src/lib`**: 177 arquivos de lógica pura (`codigo/logica.json → por_camada.lib`). **Hooks**: 601 arquivos em `src/hooks`, 287 com acesso direto a dados (`.from`/`.rpc`/`invoke`); mais 100 componentes com acesso direto (o lint congela 103 em `scripts/ci/eslint-baseline.json`, regra `no-restricted-imports`). `src/services` tem 22 arquivos, 17 com acesso a dados — a camada de serviço é marginal. |
| Regras críticas com teste unitário | ⚠️ parcial | Banco: 93 testes `.sql` em `supabase/tests/` e 238 `*.test.sh` em `scripts/db-audit/` (Postgres descartável no CI). Por regra (arquivos de teste que citam a função): supressão/opt-out 14 SQL + 7 edge; limite diário 6 + 5; FSM de conversa 8 SQL + 2 e2e; horário comercial 4 + 2; CSAT 5 + 1; distribuição 3 + 1 front; SLA 2 + 2. Fracos: orçamento de IA (0 SQL, 1 edge), auto-close (0 SQL, 1 edge), estado de mensagem agendada (1). Hooks sem teste: **143 de 618** em `src` (23%), sendo **42 com acesso a dados** (`jq` em `codigo/hooks.json`, `coberto_por_testes == 0`). Em 28/11 eram 135 de 541 (25%). |
| Edge cases (zero, negativo, overflow) | ✅ ok | Tratados onde importa: limite inválido não desliga o teto (`supabase/functions/talkx-send/index.ts:264-268`); custo com quantidade negativa/não finita vira `null` (`_shared/ai-usage.ts:1434-1436`); moedas diferentes não se somam (`:1401-1403`); orçamento degenerado documentado (`_shared/ai-budget.ts:30-32`). Testes com caso de borda no nome: 247 nas edges, 963 no front. |
| Regras configuráveis (não hardcoded) | ⚠️ parcial | Tabelas de parâmetro em uso: `talkx_settings`, `global_settings`, `app_settings`, `feature_flags`, `sla_configurations`, `auto_close_config`, `csat_auto_config`, `ai_alert_thresholds`, `user_settings`. Fixos no código: janela de 10 min do envio de teste (`talkx-send/index.ts:269`), limites de upload (`src/utils/whatsappFileTypes.ts:16-76`), TTL da reserva de IA (`_shared/ai-budget.ts:53`), `MAX_FILES = 10` (`src/components/inbox/useFileUploadLogic.ts:44`). |
| Linguagem ubíqua | ⚠️ parcial | Há glossário gerado (`regras/11-GLOSSARIO-E-LACUNAS.md:6-310`). O vocabulário mistura inglês e português na mesma camada (`ai_usage_incidents.limiar/valor`, `evento_fila_saude`, `tarefas_*` ao lado de `contacts`, `queues`) e o mesmo conceito tem três uniões diferentes (`ConversationStatus`, 18.4-A). |
| Máquinas de estado explícitas | ✅ ok | Conversa: ADR (`docs/adr/ADR-005-conversation-state-machine.md:28-52`) **imposta no banco** — `enforce_conversation_status_transition` (transições nas linhas 18-26 da função) e `guard_conversation_status_direct_update` (recusa UPDATE direto de `authenticated`/`anon`). Front só usa RPC; o UPDATE direto que resta é fallback legado (`src/hooks/inbox/conversationArchive.ts:101-116,149-152`). Mensagem agendada: gatilho `trg_scheduled_messages_state_machine`. Multiplix: enums `multiplix_dispatch_status`, `multiplix_item_status`, `multiplix_recipient_status`. Talk X: RPC `transition_talkx_campaign`. |
| Datas (timezone, DST, feriados) | ⚠️ parcial | Banco consistente: 627 colunas `timestamptz` e nenhuma `timestamp without time zone` em `public`; 51 funções usam `America/Sao_Paulo`; das 48 que agrupam por dia/mês, 39 têm fuso explícito. Sem fuso: `credit_agent_mini_game_xp` (`CURRENT_DATE`, linhas 43 e 58) e `talkx_template_library_stats` (`date_trunc('month', v_now)`). Front: 213 `toLocale*String(` em 123 arquivos contra 28 `timeZone:`; 160 leituras de hora local (`getHours/getDay/setHours`) em 58 arquivos; sem `date-fns-tz` (`package.json:94` só `date-fns`). Há um módulo que trata o problema (`src/lib/localDay.ts`), mas é opcional. **Feriados:** só o kit de tarefas tem (`tarefa_feriados`); `is_within_business_hours` e o SLA não consideram feriado. DST: sem efeito prático (zona IANA; Brasil sem horário de verão). |
| Dinheiro com decimal | ✅ ok | SQL: tudo `numeric` — `products.price numeric(10,2)`, `sales_deals.value numeric(12,2)`, `talkx_campaigns.investment numeric(12,2)`, `ai_model_prices.unit_price numeric(18,8)`, `talkx_ai_requests.cost_usd numeric(18,8)`. Os únicos `double precision` são latitude e longitude. TS: `number` com arredondamento em 8 casas e motivo documentado (`_shared/ai-usage.ts:1445-1448`). O front só soma e exibe (`src/hooks/crm/useContactCrm360.ts:85`, `src/lib/formatters.ts:106`). |
| Fonte única de verdade no backend | ⚠️ parcial | Bons exemplos: horário comercial calculado só na RPC, o front apenas consulta (`src/hooks/business/useBusinessHoursCheck.ts:55-57`); limite diário de campanha por função SQL com fuso (`talkx_connection_send_budget_internal`, linhas 31-32); status só por RPC. Duplicações: telefone ×4 (19.3-B), `ConversationStatus` ×3 (18.4-A), limite de upload front × bucket (19.3-E), senha mínima e teto de TTS copiados por comentário (`useAdminData.ts:116,454`, `useTextToSpeech.ts:20`). |
| Workflows de aprovação/escalonamento | ✅ ok | Reset de senha com aprovação (`approve-password-reset`, `src/hooks/security/usePasswordResetRequests.ts:51`); alerta de conexão em três níveis e SLA com escalonamento por tempo (`regras/manual/regras.md` §4.1 e §4.2); primeiro disparo de campanha com confirmação. |

## 11.2 Regras humanas escritas × código

Existem regras escritas pelo dono: `regras/manual/regras.md` (111 linhas, entrevista de 03/11, atualizada em 13/11), reproduzidas na seção A de `regras/07-REGRAS-DE-NEGOCIO.md:6-120`. Cada regra traz estado ("existe" / "pendente") e evidência. Conferi as pendentes contra o código e a produção de hoje:

| Regra decidida pelo dono | Onde está escrita | Estado em 25/12 | Evidência |
|---|---|---|---|
| Campanha nova nasce com `business_hours_only = true` | `regras.md` §6 | **não implementada** (52 dias) | Produção: `talkx_campaigns.business_hours_only default=false` (`jq` em `snapshot.json`); front: `src/components/talkx/TalkXCampaignScheduled.tsx:206,250` (`?? false`). |
| Conversa sem interação por 30 dias é arquivada sozinha | `regras.md` §4.1 | **não implementada** | Nenhuma migration cria job ou função de arquivamento (`rg -i "auto_archive\|archive_inactive\|arquivar_inativ" supabase/migrations` → 0). `supabase/cron.md` veio vazio: existência em produção **NÃO VERIFICADA**. |
| QR Code de reconexão só para admin | `regras.md` §4.2 | **não implementada** | `get_connection_qr_code` ainda aceita supervisor (`supabase/functions/public/get_connection_qr_code__0b56c00aa56df9eb.sql:11`, `is_admin_or_supervisor`). |
| `waiting` não vai direto para `archived` | §4.1 | implementada | Função `enforce_conversation_status_transition`, linhas 12-16. |
| Limite de 500 envios/dia por conexão, dia em São Paulo | §6 | implementada | `talkx_connection_send_budget_internal`, linhas 31-32. |
| `revoked` nunca recebe campanha | §6 | implementada | `talkx_audience_query`, linha 44. |
| Encerramento automático por 24 h desligado | §7 | implementada (config) | `auto_close_config` em uso por `auto-close-conversations`. |

Inconsistências código × schema já listadas pelo contexto: `regras/11-GLOSSARIO-E-LACUNAS.md:320-563` (marcadas "trate como NÃO VERIFICADO"). A maior parte é ruído — estados de UI e de SIP comparados com enums do banco, e arquivos de `analise-prs/`.

## 11.3 Achados com evidência

- **A. Contato bloqueado não entra em nenhuma regra de envio.**
  - O bloqueio existe como estado e trilha: `contacts.blocked_at`/`blocked_by`, RPC `set_contact_blocked`, gatilho de auditoria (`supabase/migrations/20261012213900_contacts_blocked_at.sql:196,269-300`).
  - Em produção, só 2 funções SQL citam `blocked_at` — a que grava e a que audita (`rg -l "blocked_at" supabase/functions/public` → 2).
  - Não citam: `enqueue_outbound_message`, `enqueue_rich_outbound_message`, `talkx_audience_query` (exclui `revoked`, apagado, LID e blacklist — linhas 44 e 241-247), `talkx_recipient_is_suppressed` (só `talkx_blacklist`).
  - Nas edges, só `send-rate-limit-alert/index.ts:102` usa o nome, e é outro conceito. O compositor do chat só desabilita por manutenção (`src/components/inbox/chat/ChatInputArea.tsx:178,458`).
  - Efeito: um atendente bloqueia o contato e a campanha seguinte do Talk X ou do Multiplix ainda o inclui. Falta decisão escrita do dono sobre o que "bloquear" significa para envio.
- **B. Três regras decididas pelo dono em 03/11 seguem sem implementação** — tabela 11.2. A de horário comercial como padrão é a de maior efeito: campanha criada sem mexer na opção pode disparar fora do expediente.
- **C. Duplicidade de contato por telefone** — 19.3-B. É regra de negócio (identidade do cliente) sem fonte única.
- **D. Hooks sem teste que guardam regra sensível** (linhas, `codigo/hooks.json`): `src/hooks/admin/useAiKillSwitch.ts` (150; chave de desligar a IA), `src/hooks/auth/useBackupCodes.ts` (129; códigos de backup da 2FA), `src/hooks/security/usePasswordResetRequests.ts` (92), `src/hooks/security/useCityWhitelist.ts` (120), `src/pages/admin/useTrustedDomains.ts` (130), `src/hooks/system/useSkillBasedAssign.ts` (30; distribuição), `src/hooks/security/useAuditLogDashboard.ts` (237). Serviços sem teste: `contact-merge`, `deadLetter`, `mediaMigration`, `message-unread`, `queue` (`codigo/testes.json → sem_teste.servicos`).
- **E. Feriado não existe para SLA e horário comercial.** `is_within_business_hours` lê só `business_hours` por dia da semana (linhas 20-28 da função). A regra do dono fala em "seg–sex 08:00–18:00" sem citar feriados — lacuna a perguntar.
- **F. Documento de regras gerado está poluído.** `07-REGRAS-DE-NEGOCIO.md` seção H.1 abre com constantes de `analise-prs/` (linhas 3852-3856) e a seção E.2 lista animações de tela como "mapas de transição" (linhas 1336-1343). O que é regra de verdade se perde em 5.839 linhas.
- **G. Janela de 24 h do WhatsApp:** não há regra implementada (`rg -i "janela de 24|24h_window|customer.?care"` → 0). O canal é Evolution GO (não oficial), onde a janela não se aplica; a decisão não está escrita. As "janelas" do código são de horário de envio de campanha (`talkx-scheduler/index.ts:362`, `multiplix-send/index.ts:581`).

## 11.4 Gaps para 10/10

1. Toda regra decidida pelo dono implementada ou com data.
2. Significado de "bloquear contato" definido e aplicado em envio 1:1 e campanhas.
3. Lógica fora dos hooks: função pura testada em `src/lib/<domínio>` + hook fino.
4. Zero hook com acesso a dados sem teste (hoje 42).
5. Feriados no horário comercial e no SLA.
6. Fuso explícito em toda data exibida ou usada para "hoje" no front.
7. Uma fonte por regra duplicada (telefone, status, limites).
8. Documento de regras gerado limpo e orçamento de IA/auto-close com teste de banco.

## 11.5 Ações corretivas

| # | Título | Impacto | Esforço | Tipo | Arquivos | O que mudar | Critério de aceite |
|---|---|---|---|---|---|---|---|
| L1 | Campanha nasce em horário comercial | Alto | Baixo | Migration + Código | nova migration; `src/components/talkx/TalkXCampaignScheduled.tsx:206,250`, `src/components/talkx/TalkXWizardDelivery.tsx` | `ALTER TABLE public.talkx_campaigns ALTER COLUMN business_hours_only SET DEFAULT true;` e trocar `?? false` por `?? true` no formulário. Migration exige aprovação do dono (regra 8 do `AGENTS.md`). | Campanha criada sem tocar na opção fica com `business_hours_only = true`; teste SQL cobre o default; `regras.md` §6 passa a "existe". |
| L2 | Decidir e aplicar o bloqueio de contato | Alto | Médio | Processo + Migration + Código | `regras/manual/regras.md`; funções `talkx_audience_query`, `talkx_recipient_is_suppressed`, elegibilidade do Multiplix, `enqueue_outbound_message`; `src/components/inbox/chat/ChatInputArea.tsx` | Perguntar ao dono: bloqueado sai de campanha? impede envio 1:1? Se sim: `AND c.blocked_at IS NULL` na audiência e na supressão; no 1:1, recusar com código próprio ou avisar na tela. | Teste SQL: contato com `blocked_at` não entra em `talkx_audience_query`; regra escrita com estado "existe". |
| L3 | Arquivamento aos 30 dias e QR só para admin | Médio | Médio | Migration | nova migration (job `pg_cron` que chama `set_conversations_status`), `get_connection_qr_code`, `get_connection_instance` | Job diário que arquiva `open`/`resolved` sem mensagem há 30 dias, respeitando a FSM (`waiting` fica de fora). Trocar `is_admin_or_supervisor` por `is_admin` nas duas RPCs. | Teste SQL do job e de permissão; as duas linhas de `regras.md` passam a "existe". |
| L4 | Testar os hooks de regra sensível | Médio | Médio | Código (teste) | `src/hooks/admin/useAiKillSwitch.ts`, `src/hooks/auth/useBackupCodes.ts`, `src/hooks/security/usePasswordResetRequests.ts`, `src/hooks/security/useCityWhitelist.ts`, `src/pages/admin/useTrustedDomains.ts`, `src/hooks/system/useSkillBasedAssign.ts` | Um teste por hook cobrindo sucesso, erro do banco e permissão negada. | `codigo/hooks.json`: hooks com dados e sem teste caem de 42 para ≤ 20, depois 0. |
| L5 | Feriados no horário comercial e no SLA | Médio | Médio | Migration | `is_within_business_hours`, funções de SLA, tabela de feriados | Reaproveitar `tarefa_feriados` (ou tabela `holidays`) e devolver "fechado" em feriado; o relógio do SLA para. Confirmar antes com o dono. | Teste SQL: feriado em dia útil devolve `false`; relógio de SLA não anda. |
| L6 | Fuso explícito no front | Médio | Médio | Código + Config | `src/lib/formatters.ts`, `src/lib/localDay.ts`, `eslint.config.js` | Helpers únicos `formatarDataHoraSP()` e `inicioDoDiaSP()` com `timeZone: 'America/Sao_Paulo'`; `no-restricted-syntax` para `toLocale*String` sem `timeZone` e `new Date().getHours()` fora dos helpers, com ratchet. | Baseline de lint registra as 213 ocorrências e só desce; métricas de "hoje" iguais com o navegador em outro fuso. |
| L7 | Tirar regra de dentro de hook | Médio | Alto | Código | hooks de domínio > 150 linhas com `.from`/`.rpc` | Padrão: decisão em função pura em `src/lib/<domínio>/` com teste; acesso a dados em `src/services/`; hook só orquestra. Aplicar primeiro em Inbox, Talk X e Multiplix. | Arquivos de `src/hooks` com acesso direto a dados caem de 287; a regra de lint que hoje vale para componentes passa a valer para hooks novos. |
| L8 | Limpar o gerador de regras | Baixo | Baixo | Código | `scripts/ai-context/gerar.mjs` | Excluir `analise-prs/**` e `docs/_arquivo/**`; não tratar `*Transition`/`transitionConfig` como máquina de estado. | Seções H.1 e E.2 de `07-REGRAS-DE-NEGOCIO.md` só com arquivos de `src/` e `supabase/`. |
| L9 | Fuso nas 2 funções SQL de "dia" sem fuso | Baixo | Baixo | Migration | `credit_agent_mini_game_xp`, `talkx_template_library_stats` | `(now() AT TIME ZONE 'America/Sao_Paulo')::date` no lugar de `CURRENT_DATE`; `date_trunc('month', v_now AT TIME ZONE 'America/Sao_Paulo')`. | Teste SQL às 22h de São Paulo conta no dia certo. |
| L10 | Registrar a decisão sobre a janela de 24 h e teste de banco do orçamento de IA | Baixo | Baixo | Documentação + Teste | `regras/manual/regras.md`; `supabase/tests/` | Escrever que a janela não se aplica ao canal atual e o que muda se a API oficial entrar; teste SQL de `ai_budget_reserve` (idempotência, negação, expiração). | Regra escrita; ≥ 1 teste SQL de orçamento no DB Guard. |

## 11.6 Nota e caminho

**Nota 6,5 (caiu 0,5).** A base é melhor do que a nota de 28/11 descrevia: a máquina de estados da conversa está imposta no banco e só muda por RPC, o banco trata fuso e dinheiro corretamente, há regras escritas pelo dono com estado e evidência, e as regras de campanha têm teste de banco. A queda vem de achados desta rodada, não de regressão: três regras decididas pelo dono há 52 dias continuam sem implementação, o bloqueio de contato não tem efeito em envio nem em campanha, a identidade do contato por telefone permite duplicata, e a lógica segue em 287 hooks com 42 deles sem teste. Em 28/11 o único gap citado era "regras espalhadas em 541 hooks, 135 sem teste"; hoje são 618 e 143 (proporção 25% → 23%).

Caminho: **6,5 → 7,5** com L1, L2 e L3 (decisão do dono + migrations pequenas). **7,5 → 8,5** com L4, L5, L6, L9. **8,5 → 10** com L7 em todos os domínios, zero hook de dados sem teste e documento de regras limpo.

---

# O que não foi possível auditar (e o que faltaria)

| Aspecto | Motivo | O que faltaria |
|---|---|---|
| Número real de erros de tipo hoje | `node_modules/` vazio; regra proíbe build | Rodar `node scripts/ci/typecheck-ratchet.mjs` e ler `baseline=… atual=… removidas=…` |
| Configuração real dos buckets (MIME, tamanho, público) | `supabase/storage.md` vazio; baseline do repo desatualizado | Snapshot com leitura de `storage.buckets` |
| Cron jobs de produção (existência do arquivamento de 30 dias) | `supabase/cron.md` vazio | Snapshot com leitura de `cron.job` |
| Telefones fora do padrão e contatos duplicados por nono dígito | exige consulta ao banco | `SELECT length(phone), left(phone,2), count(*) FROM contacts GROUP BY 1,2` e busca por `phone_variants` |
| PR de `types-sync` aberto para as migrations de 21–22/12 | sem rede | Lista de PRs com label `types-sync` |
| Drift de `chatbot_executions` e `external_collaborators` | comparação estática inconclusiva | `\d` das duas tabelas no banco vivo × migrations |

# Comandos principais (reprodução)

```bash
# listas de arquivos de produto
rg --files src -g '*.ts' -g '*.tsx' | grep -Ev '(\.test\.|\.spec\.|/__tests__/|^src/test/|^src/vendor/promo-tarefas/|^src/integrations/supabase/types\.ts$|/__mocks__/)' > src_prod.txt
rg --files supabase/functions -g '*.ts' | grep -Ev '(\.test\.|\.spec\.|/__tests__/|/_tests/|/tests/|_test\.ts$)' > edge_prod.txt

# escapes de tipo
xargs -a src_prod.txt rg -o --no-filename -e '(:\s*any\b|\bas\s+any\b|<any\b|\bany\[\]|,\s*any\s*>|\|\s*any\b|=>\s*any\b)' | wc -l   # 52
xargs -a src_prod.txt rg -o --no-filename -e '\bas\s+unknown\s+as\b' | wc -l                                                    # 228
xargs -a edge_prod.txt rg -l 'createClient<' | wc -l                                                                            # 0
xargs -a edge_prod.txt rg -l 'createClient\(' | wc -l                                                                           # 87
rg -l "tsconfig\.strict" package.json .github scripts .husky eslint.config.js vite.config.ts vitest.config.ts                   # vazio

# validação
xargs -a src_prod.txt rg -l "zodResolver"                         # 2 arquivos (1 formulário + schema)
xargs -a src_prod.txt rg -o --no-filename "functions\s*\.invoke\(" | wc -l   # 92
xargs -a src_prod.txt rg -n "dangerouslySetInnerHTML"             # 8 usos reais
jq -r '[.db.constraints[] | select(.schema=="public")] | group_by(.type) | map("\(.[0].type): \(length)") | .[]' supabase/snapshot.json   # CHECK 376
rg -n "normalizeBrazilianPhone" supabase/functions src            # só a definição

# lógica de negócio
jq '[.hooks[] | select((.arquivo|startswith("src/")) and (.arquivo|test("vendor/promo-tarefas")|not) and .coberto_por_testes==0)] | length' codigo/hooks.json   # 143
rg -l "blocked_at" supabase/functions/public                      # 2 funções (snapshot de produção)
jq -r '.db.columns[] | select(.table=="talkx_campaigns" and .name=="business_hours_only") | .default' supabase/snapshot.json   # false
```

Scripts auxiliares usados nas contagens compostas (classificação das edges, asserções `as`, baseline): `/tmp/audB/edges.py`, `/tmp/audB/as.py`, `/tmp/audB/count.sh` — fora do repositório, nada foi alterado nele.
