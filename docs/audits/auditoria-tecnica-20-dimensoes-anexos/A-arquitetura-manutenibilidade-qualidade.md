> **Anexo A da auditoria técnica de 25/12/2026** — Arquitetura, Manutenibilidade e Qualidade de código.
> Relatório detalhado da frente que leu o código (`main` @ `d85cd2f7`). Dimensões: 1, 12 e 15.
> As notas deste anexo são as **propostas pela frente**; a nota final de cada dimensão está no [relatório principal](../AUDITORIA_TECNICA_20_DIMENSOES_2026-12-25.md) e prevalece onde houver diferença.
> Esta frente trabalhou sem rede e sem acesso ao banco. O que ela marcou como "NÃO VERIFICADO" e pôde ser conferido depois, ao vivo, está na lista abaixo.
>
> **Conferência ao vivo em 25/12/2026 (banco de produção por `SELECT`, GitHub e Vercel por API) — o que muda na leitura deste anexo:**
> - **Dado simulado do RADAR (item extra da dimensão 15):** a variável `VITE_RADAR_MOCK` **não existe** no projeto da Vercel que publica o front (18 variáveis listadas, nenhuma `VITE_*`). Como `radarMockEnabled()` só desliga com o valor `false`, o dado simulado está **ligado no build de produção**. Deixa de ser "NÃO VERIFICADO".
> - **Gitleaks:** o arquivo `.gitleaks.toml` foi relido no `HEAD` (`5c74bde0`) e segue sem `[extend] useDefault = true` e sem `[[rules]]`. O efeito em execução continua **não verificado**. Atenuante medido: *secret scanning* e *push protection* do GitHub estão ligados, com 0 alertas abertos.
> - **Baseline de tipos:** `scripts/ci/typecheck-baseline.json` tem 93 entradas no `HEAD` (confirmado).
> - Notas finais: Arquitetura 6, Manutenibilidade 5,5 e Qualidade 6,5 — iguais às propostas.

---

# Re-auditoria Zapp Web V2 — Parte A
## Dimensões 1 (Arquitetura), 12 (Manutenibilidade) e 15 (Qualidade de código)

- **Repositório:** `raiz do repositório`, `main` @ `d85cd2f7` (25/12/2026). Contexto gerado: `docs/contexto/ (branch `contexto`) → codigo/*` (manifest `gerado_em` 2026-12-25T05:11Z, mesmo commit).
- **Método:** somente leitura. Contagens por script (Python `-I` e Node + TypeScript compiler API só como *parser*, sem typecheck); prova por leitura de trechos. Scripts usados ficam em `scripts auxiliares da auditoria (não versionados): ` (ver Apêndice A).
- **Recorte "código de produto":** `src/**` sem testes (`*.test.*`, `*.spec.*`, `__tests__/`, `src/test/`), sem `src/vendor/promo-tarefas/` e sem `src/integrations/supabase/types.ts` = **2.056 arquivos / ~323 mil linhas**; `supabase/functions/**` sem testes e sem `_shared/promo-tarefas/` = **220 arquivos / ~69,6 mil linhas**.
- **Limites desta rodada (não auditável aqui):** não rodei ESLint, `tsc`, build nem suíte (regra da auditoria; não há `node_modules`) — números de lint/tipos vêm dos baselines versionados; o clone é raso (`git rev-list --count HEAD` = 1), então não há tendência por histórico git; sem rede: SonarCloud, versão mais nova de dependências e o comportamento real do Gitleaks no CI não foram conferidos.

### Notas propostas

| # | Dimensão | 28/11 | Hoje | Movimento |
|---|---|---|---|---|
| 1 | Arquitetura (×2) | 6 | **6** | igual — ganhos (regra de camada, wrapper de edge com correlação, malha de eventos com kit versionado) anulados por ciclos 11→13, ADRs paradas desde 20/10 e handlers-deus nas edges |
| 12 | Manutenibilidade (×1) | 5 | **5,5** | subiu pouco — órfãos 43→17, dívida de lint 803→528, `any` caiu; complexidade, resíduos (39% dos arquivos, 64% do peso) e baselines frouxos seguram |
| 15 | Qualidade de código (×1) | 7 | **6,5** | caiu pouco — não por piora do código, e sim por achados novos: Prettier configurado e nunca aplicado, regra de lint própria gerando 194 falsos erros, dado simulado ligado por padrão em tela de produção, convenção de commit sem gate no servidor |

---

## 0. Re-verificação dos gaps citados em 28/11

| Gap de 28/11 | Estado hoje | Evidência |
|---|---|---|
| Arq.: 11 ciclos de import, maior com 8 arquivos (`useAuth`/`realtime.service`) | **Aberto e pior**: 13 ciclos; o maior é o mesmo de 8 arquivos | `docs/contexto/codigo/grafo.json` → `.ciclos.total = 13`; cadeia lida no código: `src/hooks/auth/useAuth.tsx:3` → `src/hooks/system/useOfflineCache.ts:2` → `src/hooks/chat/useRealtimeMessages.ts:14` → `src/hooks/realtime/useRealtimeNotifications.ts:3` → `src/hooks/system/useNotificationSettings.ts:4` → `useAuth` |
| Arq.: `components/layout` toca 127 tabelas | **Mudou a leitura**: 153 tabelas, mas é número *transitivo* (o shell importa tudo); acesso direto do módulo = 0 | `modulos.json` → `components/layout`: `tabelas` 153, `diretos.tabelas` [] |
| Arq.: `components/inbox` com 270 arquivos | **Aberto, cresceu**: 282 arquivos, 49.967 linhas, depende de 49 módulos; 79 arquivos soltos na raiz da pasta | `modulos.json`; `grep -E '^src/components/inbox/[^/]+$' src_prod.txt \| wc -l` = 79 |
| Arq.: `analise-prs/` (45 MB) versionado distorce inventário e grafo | **Aberto**: 2.637 arquivos, 38,6 MB; o gerador de contexto continua varrendo a pasta (lista de órfãos traz `analise-prs/...`) | `git ls-files analise-prs \| wc -l`; `baseline.json → .alertas.componentes_orfaos[0]` |
| Arq.: "ADR-001 a ADR-007" | **Subcontado em 28/11**: `docs/adr/` vai até ADR-011, todas datadas ≤ 16/10; nenhuma ADR nova depois de 20/10 (só uma nota de 13/11 dentro da ADR-005) | `docs/adr/README.md:58` ("Last updated: 2026-10-16"); `docs/decisions/ADR-007-talk-me-decisoes-de-produto.md` (20/10/2026) |
| Manut.: 116 arquivos > 500 linhas | **Igual**: 119 pelo gerador (não-teste, repo todo). No recorte de produto: 57 em `src` + 36 nas edges | `baseline.json → .qualidade.arquivos_acima_500_linhas`; `scripts-auxiliares/sizes.py` |
| Manut.: 43 componentes órfãos | **Melhorou**: 17 (16 em `src`, 1 em `analise-prs`); 15 de 16 confirmados sem importador de produção | `baseline.json → .alertas.componentes_orfaos`; grep por importador (seção 12.2) |
| Manut.: 42 nomes de componente duplicados | **Igual**: 41 | `componentes.json → .nomes_duplicados \| length` |
| Manut.: 32 edges sem chamador | **Métrica não confiável**: o gerador marca 26, mas não enxerga chamadas via `invokeEdge('nome')`; em amostra de 16 marcadas, só 3 não têm nenhuma referência | `src/hooks/copilot/useLeadThermometer.ts:65` chama `ai-lead-temperature`, que está na lista de "órfãs" |
| Manut.: 397 `any` no front e 258 nas edges | **Melhorou (com ressalva de escopo)**: 49 `any` explícitos em 28 arquivos de produto do front; 95 em 34 arquivos das edges | `scripts-auxiliares/any.cjs` (conta `AnyKeyword` na AST) |
| Manut.: 93 erros de tipo aceitos no baseline | **Baseline obsoleto**: o arquivo ainda lista 93, mas o próprio repo registra `baseline=93, atual=0` em 12/11 | `scripts/ci/typecheck-baseline.json` (`.issues \| length` = 93); `PENDENCIAS.md:85`; 1ª entrada do baseline (`presence_status` fora de `ContactRow`) já corrigida em `src/types/contact.ts:12,17` |
| Qual.: `no-unused-vars` desligado | **Aberto**, mesma linha | `eslint.config.js:35`; `tsconfig.app.json:20-21` (`noUnusedLocals/Parameters: false`) |
| Qual.: 505 `console.log` | **Era erro de escopo**: no front de produto há 0 (`console.log` só num comentário, `src/lib/retry.ts:21`); nas edges 40; os outros 370 estão em `scripts/` | contagem por escopo (seção 15.2) |
| Qual.: 54 TODOs | **Era falso positivo**: 0 marcadores reais; todas as ocorrências são a palavra "TODO" em português ("em TODO caminho") | `grep -nE '(TODO\|FIXME\|HACK\|XXX)\s*[:(]'` → 1 linha, e é citação (`supabase/functions/_shared/evolution-go-routes.ts:282`) |

---

# 1. Arquitetura — nota 6 (igual a 28/11)

## 1.1 Itens do roteiro

| Item | Estado | Evidência |
|---|---|---|
| Separação UI / lógica / dados / integrações | ⚠️ parcial | Regra existe: `eslint.config.js:42-61` proíbe (como *warn*) `integrations/supabase/client` em `components/` e `pages/`. Realidade: **112 de 1.207** arquivos de apresentação importam o client (89 são `.tsx`); 106 arquivos fazem **285 chamadas diretas** (219 `.from`, 33 `.rpc`, 33 `functions.invoke`). Pior caso: `src/components/settings/SkillBasedRoutingSettings.tsx` (11 chamadas). Há **atalho que fura a regra**: `src/lib/supabaseHelpers.ts:22` reexporta `supabase` "para uso em componentes" — 19 arquivos de apresentação importam por ali (11 pegam o próprio `supabase`, ex.: `src/components/talkx/TalkXCampaignRunning.tsx:23`). Feedback de UI dentro de hook de dados: 607 `toast(` em 114 arquivos de `src/hooks` |
| Padrão arquitetural explícito e consistente | ⚠️ parcial | Padrão de fato: `pages → components → hooks (react-query) → supabase / edges`. Documento que o descreve está velho: `README.md:124` ("Edge Functions (20)"; são 101), `README.md:161` ("80+ hooks"; são 621), `README.md:175` ("55 Migrations"; são mais de 1.300), `README.md:64` (React 18, Vite 5; `package.json:106,150` = React 19, Vite 8). `docs/architecture/edge-functions.md:3` se declara "DESATUALIZADO". Três formas de chamar edge convivem: `supabase.functions.invoke(` (92 usos), `invokeEdge(` (17), `fetch` cru em `functions/v1/` (16) |
| Estrutura de pastas previsível | ⚠️ parcial | Três esquemas ao mesmo tempo: (a) tipo-primeiro `components/<domínio>` (63 pastas) + `hooks/<domínio>` (40); (b) feature-primeiro só em `src/features/talk-me`; (c) lógica dentro de `components/`: 47 hooks `use*.ts` e 188 arquivos `.ts`. `src/hooks/integrations/` virou gaveta: 90 arquivos, 57 deles de Talk X/Multiplix, enquanto `src/hooks/talkx/` tem 4 |
| Desacoplamento entre módulos | ⚠️ parcial | `components/inbox` depende de 49 módulos; `pages` de 67 (`grafo.json → .modulos_mais_acoplados`). Hubs esperados (`src/integrations/supabase/client.ts` com 519 importadores, `src/lib/utils.ts` 497). Nenhuma ferramenta impõe fronteira entre domínios |
| Sem dependências circulares | ❌ falta | **13 ciclos** (eram 11). Conferidos no código: auth/realtime (8 arquivos, acima); `supabase/functions/multiplix-dispatch/index.ts:39-56` importa `actions/*` e `actions/blocks.ts:32` importa `DispatchError` de `../index.ts` (7 arquivos, ciclo em tempo de execução); `supabase/functions/_shared/validation.ts:23` ↔ `_shared/request-policy.ts:27` (no módulo que 137 arquivos importam). **Não há gate de ciclo no CI** (`grep -rliE 'madge\|depcruise\|no-cycle' scripts .github eslint.config.js` só acha o gerador de contexto) |
| Inversão de dependências | ⚠️ parcial | Bom: `supabase/functions/_shared/messaging/index.ts:1-25` (I/O injetável), handlers exportados com dependências injetadas (`evolution-api/index.ts:95`). Ruim: a porta `WhatsAppProvider` (`_shared/providers/types.ts:68`, com `registry.ts` e `fake/`) **não é importada por nenhuma edge de produção** (678 linhas sem consumidor); **21 arquivos** leem `EVOLUTION_API_URL` direto (15 edges + 6 módulos de `_shared`). Dependências para cima no front: `hooks → components` 43 imports em 34 arquivos (28 não são `type`), `lib → hooks` 11, `services → hooks` 2 (`src/services/realtime.service.ts`) |
| Boundaries entre domínios | ⚠️ parcial | Bom: o kit vendorizado só entra pela ponte `src/integrations/promo-tarefas`, vigiado por `scripts/ci/promo-tarefas-vendor.unit.mjs:25-33`. Resto do front sem fronteira imposta; roteador genérico conhece um módulo específico (`src/pages/ViewRouter.tsx:11,14` importa Talk X) |
| Estratégia de comunicação (REST, eventos, filas, RPC) | ✅ ok (com ressalva de documentação) | Front→banco por PostgREST/RPC; front→edge; realtime (`docs/REALTIME-CHANNELS-INVENTORY.md`); cron→edge com `x-cron-secret` (`supabase/functions/eventos-despachante/index.ts:1-6`); outbox assinada por HMAC (`docs/integracoes/EVENTOS_INBOX.md`); API para outros sistemas com OpenAPI (`docs/integracoes/zapp-messaging-api.yaml`). Ressalva: cada edge decide o seu estilo — 11 usam `_shared/cron-secret-auth.ts`, ~12 tratam `x-cron-secret` na mão (ex.: `talkx-scheduler/index.ts:92-97`) |
| ADRs | ⚠️ parcial | Dois diretórios com numeração própria: `docs/adr/` (15 ADRs + `CV-009`) e `docs/decisions/` (8). Repetições: **3× ADR-007** e **3× ADR-009** em `docs/adr/`; 2× ADR-003 em `docs/decisions/`. Dois ADR-007 têm o mesmo título e status opostos (`ADR-007-MULTIPLIX.md:3` "Proposto" × `ADR-007-multiplix-ponte-singu-canal-e-aptidao.md:3` "Aceito"). Índice `docs/adr/README.md:19-28` lista 10 de 15 (faltam os três ADR-009, ADR-010 e `ADR-007-MULTIPLIX`), e diverge do arquivo: ADR-005 "Proposed" no índice × "Accepted" em `ADR-005-conversation-state-machine.md:3`. `README.md:138` aponta para `docs/decisions/`, não para `docs/adr/`. **Decisões recentes sem ADR** (grep em `docs/adr` e `docs/decisions` = 0 citações): malha de eventos/outbox e vendorização do kit `promo-tarefas` (14–19/12, só em `docs/integracoes/*.md`); Zapp como canal único de mensagem do ecossistema, Bitrix fora (`docs/integracoes/canal-mensagens-zapp.md`, 15/12); regra "apresentação não fala com Supabase" (`eslint.config.js:42-45`); wrapper `invokeEdge` com correlação (`src/lib/invokeEdge.ts:1-30`); fila de IA (`ai-jobs-worker`, `ai-usage-outbox-drain`) e `assistant-gateway`; autenticação de edge por assinatura com `verify_jwt=false` (commit `5ba8bd81`, 24/12) |
| Extensibilidade | ⚠️ parcial | Bom: registro único de navegação (`NavigationService`, `src/pages/ViewRouter.tsx:37-41`) e views *lazy* (`src/pages/lazyViews.ts`); kernel de mensageria compartilhado entre Talk X e Multiplix. Ruim: handlers monolíticos — `handleEvolutionApi` (`supabase/functions/evolution-api/index.ts:95`) tem 1.688 linhas e complexidade ~399; acrescentar uma ação é editar esse bloco |

## 1.2 Métricas medidas

| Métrica | Valor | Comando |
|---|---|---|
| Arquivos de produto por camada (`src`) | components 1.160 · hooks 601 · lib 177 · pages 47 · services 22 · features 4 · adapters 2 | `awk -F/ '{print $2}' src_prod.txt \| sort \| uniq -c` |
| Acesso a dados por camada (`.from` / `.rpc` / `functions.invoke` / `.channel`) | components 222/31/32/6 · hooks 616/144/49/42 · services 52/16/3/1 · lib 11/6/7/1 · pages 15/2/1/0 | `python3 -I scripts-auxiliares/layer.py` |
| Apresentação que importa o client Supabase | 112 arquivos (9,3% de 1.207); + 19 pelo atalho `supabaseHelpers` | `grep -rlE "from ['\"]@/integrations/supabase/client['\"]" src/components src/pages` (sem testes) |
| Ciclos de import | 13 (tamanhos 8, 7, 6, 4, 3, 3 e sete de 2) | `jq '.ciclos' grafo.json` |
| Importações "para cima" | hooks→components 43 · lib→hooks 11 · adapters→hooks 3 · services→hooks 2 | script inline (regex de `from '@/<camada>/'`) |
| Módulos (pastas de domínio) | 153; maior: `components/inbox` 282 arq./49.967 linhas; por tabelas acessadas direto: `hooks/integrations` 35, `hooks/chat` 31 | `jq '.modulos \| sort_by(-(.diretos.tabelas\|length))' modulos.json` |
| Edges | 101 pastas; 100% importam `_shared/`; 70 usam `new Logger(`; 5 usam `edge-boot.ts`; 6 ainda usam `serve` de `std@0.168.0` (`copilot-live`, `evolution-api`, `evolution-webhook`, `gmail-sync`, `gmail-webhook`, `whatsapp-webhook`) | `grep -lE` em `supabase/functions/*/index.ts` |
| Handlers-deus nas edges | 25 de 101 `index.ts` têm função com complexidade > 50; 9 funções > 100 | `node scripts-auxiliares/ast.cjs` + `rep.py` |
| ADRs | 23 arquivos em 2 pastas; 007 e 009 três vezes cada em `docs/adr/`, 003 duas vezes em `docs/decisions/`, e 001–007 existem nas duas pastas com assuntos diferentes; última data 20/10/2026 | `ls docs/adr docs/decisions` |
| Vendor `promo-tarefas` | versão 0.19.26 @ `38349c15a1`; 7 pastas, 226 arquivos; **0 divergências** de hash contra `.promo-tarefas.lock` | recomputei sha256 (CRLF→LF) de cada arquivo listado no lock |

## 1.3 Gaps para 10/10

1. 13 ciclos de import e nenhum gate que impeça o 14º.
2. Regra de camada só como aviso, com atalho oficial que a contorna (`supabaseHelpers.ts:22`); 112 arquivos de tela ainda falam com o banco.
3. Porta de provedor de WhatsApp desenhada e não adotada; Evolution GO espalhada por 21 arquivos de edge e 46 arquivos do front.
4. ADRs em duas pastas, numeração repetida, índice incompleto, e 6 decisões recentes sem registro.
5. Handlers de edge monolíticos (`evolution-api`, `crm-integration`, `multiplix-send`, `talkx-send`).
6. Três jeitos de chamar edge; o wrapper oficial com id de correlação cobre 17 de 125 chamadas.
7. Estrutura de pastas com três esquemas; `hooks/integrations` como gaveta.
8. Documentação de arquitetura (README, `docs/architecture/edge-functions.md`) fora da realidade.
9. `_shared/validation.ts` é um módulo "faz-tudo" (597 linhas, 26 exports: logger, CORS, respostas, rate limit, auth, env) do qual 137 arquivos dependem.

## 1.4 Ações corretivas

| # | Título | Impacto | Esforço | Tipo | Arquivos | O que mudar | Critério de aceite |
|---|---|---|---|---|---|---|---|
| A1 | Catraca de ciclos no CI | Alto | Baixo | Código/CI | novo `scripts/ci/import-cycles-ratchet.mjs` + `scripts/ci/import-cycles-baseline.json`; `ci.yml` (job node-scripts) | Reusar o detector de `scripts/ai-context/gerar.mjs` (já calcula `ciclos`), gravar baseline com os 13 de hoje e falhar se aparecer ciclo fora do baseline. Excluir `analise-prs/` e `docs/` | PR que cria ciclo novo fica vermelha; baseline só diminui |
| A2 | Quebrar o ciclo auth/realtime (8 arquivos) | Alto | Médio | Código | `src/hooks/chat/useRealtimeMessages.ts`, `src/hooks/realtime/realtimeUtils.ts:1`, `src/hooks/system/useOfflineCache.ts:2`, `src/hooks/auth/useAuth.tsx:3` | Mover os tipos `RealtimeMessage`, `ConversationContact`, `ConversationWithMessages`, `NewMessageNotification` para `src/types/realtime.ts` e importar com `import type`; mover `clearOfflineCache` para `src/lib/offlineCache.ts` (sem React) | `jq '.ciclos.maiores[0].tamanho' grafo.json` ≤ 7 e nenhum ciclo contendo `useAuth.tsx` |
| A3 | Quebrar ciclos das edges | Médio | Baixo | Código | `supabase/functions/multiplix-dispatch/index.ts`, `actions/*.ts`; `_shared/validation.ts:23`, `_shared/request-policy.ts:27` | Criar `multiplix-dispatch/context.ts` com `DispatchError`, `ActionContext`, `MANAGE_ALL_PERMISSION`, `resolveOwnerScope`; criar `_shared/http-response.ts` com `errorResponse`/`jsonResponse` e fazer `validation.ts` reexportar | 0 ciclos em `supabase/functions/` no `grafo.json`; `deno test` das duas pastas verde |
| A4 | Fechar o atalho da regra de camada | Alto | Baixo | Código/Config | `eslint.config.js:46-60`, `src/lib/supabaseHelpers.ts:22` | Acrescentar ao bloco de apresentação: `paths: [{ name: '@/lib/supabaseHelpers', importNames: ['supabase','fromTable'], message: 'Use um hook/service.' }]`; depois remover o `export { supabase }` quando os 11 arquivos migrarem | Baseline de `no-restricted-imports` não cresce; `grep -rn "supabase } from '@/lib/supabaseHelpers'" src/components src/pages` = 0 |
| A5 | Uma só forma de chamar edge | Médio | Médio | Código | `src/lib/invokeEdge.ts:243`, `src/lib/supabaseHelpers.ts:24`, 92 chamadas `supabase.functions.invoke(` | Trocar por `invokeEdge(` (mesmo contrato `{data,error}`, `src/lib/invokeEdge.ts:235-238`); apagar o `invokeEdge` homônimo de `supabaseHelpers.ts`; regra `no-restricted-syntax` para `CallExpression[callee.property.name='invoke'][callee.object.property.name='functions']` fora de `src/lib/invokeEdge.ts` | 100% das chamadas de edge do front com `x-request-id`; 1 definição de `invokeEdge` |
| A6 | Consolidar ADRs e registrar as 6 decisões que faltam | Médio | Baixo | Documentação | `docs/adr/*`, `docs/decisions/*`, `docs/adr/README.md`, `README.md:136-142`; novo `scripts/ci/adr-indice.unit.mjs` | Mover `docs/decisions/` para `docs/adr/` renumerando (ADR-012…); desfazer repetições (007a/b/c → 007, 012, 013 com "Superseded by"); índice gerado; ADRs novas: malha de eventos + kit vendorizado; canal de mensagem do ecossistema; regra de camada; `invokeEdge`/correlação; fila de IA e gateway; auth de edge por assinatura | Teste unitário falha com número repetido, arquivo fora do índice ou status divergente |
| A7 | Decompor os 4 maiores handlers de edge | Alto | Alto | Código | `evolution-api/index.ts:95` (1.688 linhas), `crm-integration/index.ts:436`, `multiplix-send/index.ts:166`, `talkx-send/index.ts:148` | Tabela `acao → handler` em arquivos `actions/<grupo>.ts` (o padrão já existe em `multiplix-dispatch/actions/`), mantendo auth/rate-limit no `index.ts` | Nenhuma função de edge com complexidade > 50; testes de contrato existentes verdes |
| A8 | Decidir a porta de provedor de WhatsApp | Médio | Médio | Código/Documentação | `supabase/functions/_shared/providers/*`, `message-delivery`, `talkx-send`, `multiplix-send`, `external-send-message` | Ou as 4 edges de envio passam a resolver o provedor por `registry.ts`, ou a pasta sai do repo. Registrar em ADR | `_shared/providers` com ≥ 4 importadores de produção, ou removida |
| A9 | Atualizar a página de arquitetura | Baixo | Baixo | Documentação | `README.md:60-185`, `docs/architecture/edge-functions.md` | Trocar números fixos por link para `docs/contexto/00-INDEX.md` (branch `contexto`) e descrever as camadas e a regra de dependência | Nenhum número de inventário escrito à mão no README |
| A10 | Um esquema de pastas | Médio | Médio | Código/Documentação | `src/hooks/integrations/useTalkX*.ts` (47), `useMultiplix*.ts` (8), `src/features/` | Mover para `src/hooks/talkx/` e `src/hooks/multiplix/` (só `git mv` + imports); decidir em ADR se `features/` continua | `ls src/hooks/integrations \| wc -l` ≤ 35 |

**Caminho:** 6→7 com A1, A3, A4, A6, A9 (dias); 7→8 com A2, A5, A10 (uma a duas semanas); 8→10 com A7, A8 e fronteiras de domínio impostas por lint.

## 1.5 Nota: 6 — igual a 28/11

Há padrão de camadas reconhecível, comunicação bem resolvida (outbox assinada, cron com segredo, kit vendorizado com lock e guarda) e uma regra de camada que não existia como gate efetivo. Mas os ciclos aumentaram (11→13) sem nenhum gate, a regra de camada tem atalho oficial, a porta de provedor é código sem uso, os ADRs pararam há dois meses com numeração repetida e os handlers centrais do WhatsApp seguem monolíticos. Sem fechar ciclos e sem registrar decisões, não sobe.

---

# 12. Manutenibilidade — nota 5,5 (28/11: 5)

## 12.1 Itens do roteiro

| Item | Estado | Evidência |
|---|---|---|
| Complexidade ciclomática (nenhuma função > 15) | ❌ falta | Front: **393** funções > 15 (1,74% de 22.566), 21 > 50; topo `MessageBubble` 97 (`src/components/inbox/chat/MessageBubble.tsx:149`), `MultiplixView` 93 (`src/components/multiplix/MultiplixView.tsx:125`). Edges: **184** > 15 (7,45% de 2.471), 9 > 100; topo `handleEvolutionApi` 399 (`evolution-api/index.ts:95`), `handleCRMIntegrationRequest` 305 (`crm-integration/index.ts:436`), `handleMultiplixSend` 170. Nenhuma regra `complexity`/`max-lines*` no `eslint.config.js` |
| Arquivos < 200 linhas / responsabilidade única | ⚠️ parcial | Front: 74,3% ≤ 200 linhas; 528 > 200, 57 > 500, 8 > 1.000 (maior: `MultiplixView.tsx` 1.470). Edges: só 47,7% ≤ 200; 36 > 500, 15 > 1.000 (maior: `evolution-api/index.ts` 1.786). `_shared/validation.ts` mistura 6 responsabilidades |
| Duplicação | ✅ ok no texto / ⚠️ na semântica | Clones textuais (janela de 12 linhas): 0,4% no front, 1,4% nas edges. Semântica: 41 nomes de componente duplicados; 3 `EmptyState` (`src/components/ui/empty-state.tsx` 12 usos, `EmptyState.tsx` 3 usos, `empty-states.tsx` 0 usos); 2 `invokeEdge`; 4 comparações *timing-safe* (`_shared/hmac-validation.ts:63`, `_shared/cron-secret-auth.ts:38`, cópias locais em `multiplix-send/index.ts:45` e `crm-integration/index.ts:86`) |
| Naming consistente | ⚠️ parcial | Componentes 90% PascalCase, hooks 94% camelCase. Exceções: `src/services/` mistura `contact-merge.service.ts` com `contactTrash.service.ts`/`deadLetter.service.ts`; `components/ui` tem 6 PascalCase entre 67 kebab/lower; PT e EN no mesmo diretório (`useBloqueiosDeLogin.ts`, `useFilaIa.ts` × `useAdminData.ts`). Estados do backlog com 87 grafias diferentes, 77 delas variantes de "pronto/entregue/implementado" com data no rótulo (`docs/pendencias/_ordem.md`) |
| Código morto | ❌ falta | Sem detector: `no-unused-vars` off (`eslint.config.js:35`) e `noUnusedLocals: false` (`tsconfig.app.json:20`). Medido: **373 imports não usados** em 169 arquivos do front (ex.: `src/components/admin/AIUsageDashboard.tsx:3`), 13 nas edges (ex.: `decideSendAuthz` em `evolution-api/index.ts:65`). Grafo: 24 barrels `src/hooks/*/index.ts` sem importador + 40 arquivos de `src` órfãos (~5.140 linhas); confirmados por grep: 15 componentes (3.160 linhas), 8 arquivos de `src/lib` (ex.: `chartColors.ts`, `calls/WhatsAppCallEngine.ts`), `src/services/crm/singu-adapter.ts`, `supabase/functions/_shared/providers/` (678 linhas). Tela com dado simulado e backend inexistente: `src/hooks/copilot/radarMockData.ts:19-22` (ver 15.1) |
| Configs externalizadas (sem números/strings mágicos) | ❌ falta | `src/config/` tem 2 arquivos. 243 `staleTime`, 235 com número inline; "5 minutos" aparece de 4 jeitos (`5*60*1000` 29×, `5*60_000` 13×, `1000*60*5` 7×, `300_000` 5×); só 6 usos de constante nomeada. 482 `queryKey: [` literais em 224 arquivos; fábrica de chaves só em `src/hooks/team-chat/queryKeys.ts:20`. 87 `setTimeout/setInterval` com número solto. Versão fixa no código: `'x-app-version': '2.0.1'` (`src/integrations/supabase/client.ts:35`) × `"version": "0.2.0"` (`package.json:4`). Limites de taxa soltos nas edges (`checkRateLimit(..., 120, 60_000)`, `evolution-api/index.ts:103`) |
| Facilidade de refatorar | ✅ ok | Proporção teste/produto 1,22 (393,6 mil linhas de teste × 322,8 mil de produto em `src`); os 10 maiores arquivos do front têm de 1 a 57 testes que os importam; handlers de edge exportados com dependência injetável. Ressalva: `strict: false` (`tsconfig.app.json:28`) |
| Débito técnico registrado | ✅ ok (com ruído) | Backlog em arquivos: `docs/pendencias/` com 1.092 cartões e índice sincronizado em 18/12 (`docs/pendencias/_ordem.md:7-12`): 226 não iniciados, 210 parciais, 130 bloqueados. Catracas com baseline: lint 528, tipos 93 (obsoleto), `any` implícito 0, a11y 236. Ruído: `PENDENCIAS.md` na raiz é diário de CI de 12–15/11, não o backlog; `HANDOFF_NEXT_SESSION.md`, `RELATORIO_CI.md` e 3 relatórios `*-261031.md` na raiz |
| Guia de code review | ❌ falta | Revisão humana é zero por decisão (`docs/adr/ADR-004-branch-protection-solo-maintainer.md`; `docs/agentes/github-ci.md:35`). Não há roteiro de revisão para o agente além do template de PR (`.github/PULL_REQUEST_TEMPLATE.md:43-54`, com itens de fluxo humano: "Testei em múltiplos navegadores"). `CONTRIBUTING.md` contradiz o `AGENTS.md`: `:25` React 18; `:35-36` branch `dia/AAAA-MM-DD` e "o agente nunca mergeia" × `AGENTS.md` ("Mergeie sem aprovação"); `:53` "testes unitários (node:test)" (é Vitest); `:79` 9 tipos de commit × 12 em `scripts/ci/commit-msg-lint.mjs:17-30`; `:13,34,115` citam "seção 0 do CLAUDE.md", que hoje é só `@AGENTS.md` |
| Dependências atualizadas | ⚠️ parcial / ⛔ | ⛔ Não conferi versões mais novas (sem rede). Verificável: `.github/dependabot.yml:7-124` cobre bun, Actions, Go e Docker, semanal; **ignora todo major** (`:39-42`) sem plano escrito; **não cobre as dependências Deno das edges** (100 imports `npm:@supabase/supabase-js@2.87.1`, 17 `npm:zod@3.23.8`, 4 `@2` flutuante vindos do kit, 2 `deno.land/x/zod@v3.22.4`, 6 `std@0.168.0`). `package.json:132-133`: dois plugins React do Vite instalados; só `@vitejs/plugin-react` é usado (`vite.config.ts:2`, `vitest.config.ts:2`). `package.json:119,154`: `zod` 4 no front e alias `zod3` (3.23.8) só para os testes de contrato (`vitest.contracts.config.ts:9-10`) — front e edges em majors diferentes do Zod. `package.json:84,145`: `supabase-js` ^2.119 no front × 2.87.1 fixo nas edges. `package.json:63`: `@radix-ui/react-dialog` fixo por causa do kit (`dependabot.yml:47-50`). `package.json:6-10`: 3 `overrides` sem justificativa junto |

## 12.2 Métricas medidas

| Métrica | Valor | Comando |
|---|---|---|
| Tamanho de arquivo — front (2.056) | > 200: 528 (25,7%) · > 300: 246 · > 500: 57 · > 600: 37 · > 800: 18 · > 1.000: 8 · mediana 119 | `python3 -I scripts-auxiliares/sizes.py` |
| Tamanho de arquivo — edges (220) | > 200: 115 (52,3%) · > 500: 36 · > 1.000: 15 · mediana 218 | idem |
| 10 maiores do front | `MultiplixView.tsx` 1.470 · `talkx/useCampaignEditor.ts` 1.413 · `hooks/integrations/useTalkXSegments.ts` 1.253 · `catalog/ExternalProductManagement.tsx` 1.232 · `lib/journey/mappers.ts` 1.074 · `catalog/catalogShared.tsx` 1.065 · `talkx/TalkXSegments.tsx` 1.044 · `talkx/TalkXSuppression.tsx` 1.017 · `talkx/TalkXTemplateEditor.tsx` 969 · `hooks/integrations/useMultiplixDispatches.ts` 959 | idem |
| 10 maiores das edges | `evolution-api/index.ts` 1.786 · `_shared/evolution-webhook-messages.ts` 1.686 · `talkx-send/index.ts` 1.487 · `_shared/ai-usage.ts` 1.456 · `external-send-message/index.ts` 1.291 · `multiplix-send/index.ts` 1.263 · `_shared/ai-generate.ts` 1.220 · `connection-health-check/index.ts` 1.144 · `crm-integration/index.ts` 1.137 · `send-scheduled-report/index.ts` 1.125 | idem |
| Complexidade (AST; conta `if`, laços, `case`, `catch`, `?:`, `&&`, `\|\|`, `??`; não desce em função aninhada) | front: > 10: 804 · > 15: 393 · > 20: 207 · > 30: 76 · > 50: 21. edges: > 10: 300 · > 15: 184 · > 30: 67 · > 50: 31 · > 100: 9. 464 arquivos têm ao menos uma função > 15 | `node scripts-auxiliares/ast.cjs <repo> src_prod.txt edge_prod.txt && python3 -I scripts-auxiliares/rep.py` |
| Função mais longa | front: `MultiplixView` 1.346 linhas, `useCampaignEditor` 977; edges: `handleEvolutionApi` 1.688, `handleTalkxSend` 1.336, `handleMultiplixSend` 1.094 | idem |
| Clones textuais (12 linhas) | front 942 de 211.433 linhas significativas (0,4%); edges 566 de 40.075 (1,4%). Maior: `talkx/TalkXCampaignRunning.tsx` ↔ `talkx/tracking/TalkXPausedMessagesTab.tsx` (~66 linhas) | `python3 -I scripts-auxiliares/dup.py` |
| Imports não usados | front 373 em 169 arquivos; edges 13 em 11 | `node scripts-auxiliares/unused.cjs` |
| Órfãos pelo grafo | 251 arquivos (151 em `docs/reconciliation`, 24 em `analise-prs`); em `src`: 24 barrels + 40 arquivos | `jq -r '.orfaos[]' grafo.json` |
| Repositório versionado | **15.879 arquivos, 346,8 MB**. `docs/` 5.383 arq./241,6 MB. Resíduo de sessões e resgates (`analise-prs`, `docs/_arquivo`, `docs/reconciliation`, `resgate-online`, `supabase-export`, `auditoria-supabase`, `.tmp`, `analise`, `qa`): 4.230 arquivos, 187,2 MB. Cópia gerada (`docs/contexto`): 1.945 arquivos, 35,6 MB. **Soma: 6.175 arquivos (39%) e 222,8 MB (64%)**. O backlog em arquivos (`docs/pendencias`, 1.108 arq., 2,5 MB) é vivo e não entra na conta. Maior arquivo: `docs/_arquivo/docs/consolidacao/_levantamento/B-arquivos.tsv` 58,4 MB. Raiz: 52 arquivos, `UX-NAVEGACAO-AUDITORIA-261206.md` 766 KB | `git ls-files -z` + soma de tamanho em Python |
| Cópia de `docs/contexto/` dentro da `main` | **1.945 arquivos, 35,6 MB; velha e incompleta**: `codigo/` gerado em 21/12 19:48Z no commit `ee14dea`, `supabase/` em 21/12 01:17Z; faltam **446 arquivos** que existem na branch `contexto` (2.389), entre eles `supabase/tables/public/evento_destinos.md` e migrations de 26/11. Causa lida no código: o job `sincronizar-main` (`.github/workflows/contexto.yml:302-362`) faz `git add -A -- "$CONTEXTO_DIR"` (`:344`), e a `.gitignore:139` (`docs/contexto/*`) impede o `git add` de incluir arquivo novo — só o que já era rastreado é atualizado. A documentação diz o contrário do workflow: `.gitignore:138` ("nunca em main"), `docs/agentes/mapa-repo.md:29` ("não existe em main") | `git ls-files docs/contexto \| sort` na `main` × no clone da branch `contexto`, `comm -23`; `jq .gerado_em docs/contexto/*/manifest.json`; `git check-ignore -v <arquivo faltante>` |
| Baselines (valor atual) | `eslint-baseline.json`: 528 ocorrências em 313 arquivos (332 erro, 196 aviso; era 803 em 12/11 — `PENDENCIAS.md:89`; sem histórico não dá para separar quanto da queda foi dívida paga e quanto foi regra desligada para o vendor, `eslint.config.js:80-98`). `typecheck-baseline.json`: 93 (obsoleto). `implicit-any-baseline.json`: 0. `a11y-button-name-baseline.json`: 236 (gerado em 10/10). `edge-env`, `vercel-env` e `github-settings` são baselines de configuração, não dívida | `jq` em `scripts/ci/*baseline*.json` |
| Backlog registrado | 1.092 cartões: 566 abertos (226 + 210 + 130) | `grep -E '^[0-9]+\. \[' docs/pendencias/_ordem.md` |
| Scripts | 26 pastas em `scripts/`, só `scripts/perf/` sem README; 7 arquivos soltos na raiz de `scripts/` (regra de `mapa-repo.md`: "nada solto") | `ls -p scripts` |

## 12.3 Gaps para 10/10

1. 577 funções acima de 15 de complexidade e nenhum limite automático.
2. 93 arquivos de produto acima de 500 linhas; edges com mediana de 218.
3. Código morto sem detector (imports, barrels, componentes, porta de provedor).
4. Baseline de tipos com 93 entradas já resolvidas; catracas só avisam quando a dívida cai (`scripts/ci/lint-ratchet.mjs:634-643`).
5. 39% dos arquivos e 64% do peso do repo são resíduo/gerado, incluindo uma cópia velha e incompleta do contexto na `main` (faltam 446 arquivos), que pode enganar o agente que ler a `main` em vez da branch `contexto`.
6. Números e chaves mágicos (tempo de cache, `queryKey`, limites de taxa, versão do app).
7. Documentos de entrada (README, CONTRIBUTING, CHANGELOG) contradizem o código e o `AGENTS.md`.
8. Dependabot não vê as dependências das edges e ignora majors sem plano; plugin SWC instalado sem uso.
9. Métricas do gerador de contexto enganam: "TODOs 53" (palavra em português), `eslint_disable: 1` (são 230), `console_log: 521` (370 são de `scripts/`), edges órfãs com falso positivo.
10. Falta roteiro de revisão para agentes.

## 12.4 Ações corretivas

| # | Título | Impacto | Esforço | Tipo | Arquivos | O que mudar | Critério de aceite |
|---|---|---|---|---|---|---|---|
| M1 | Uma cópia só do contexto gerado | Alto | Baixo | CI/Config (workflow: decisão do dono) | `.github/workflows/contexto.yml:296-362`, `.gitignore:138-142`, `docs/agentes/mapa-repo.md:29`, `docs/contexto/{codigo,supabase,regras}` | Opção recomendada: apagar o job `sincronizar-main` e remover a cópia da `main` (`git rm -r --cached docs/contexto/codigo docs/contexto/supabase docs/contexto/00-INDEX.md` + gerado de `regras/`), já que o `AGENTS.md:98-102` manda ler a branch `contexto`. Alternativa, se a cópia for desejada: `git add -A -f -- "$CONTEXTO_DIR"` na linha 344, tirar `docs/contexto/*` da `.gitignore` e corrigir os dois textos que dizem que ela não existe | Opção 1: `git ls-files docs/contexto \| grep -v regras/manual \| wc -l` = 0. Opção 2: lista de arquivos da `main` igual à da branch e `gerado_em` com menos de 24 h |
| M2 | Arquivar resíduos fora da árvore | Alto | Médio | Processo (decisão do dono: apaga da `main`, fica em tag) | `analise-prs/`, `docs/_arquivo/`, `docs/reconciliation/`, `resgate-online/`, `supabase-export/`, `auditoria-supabase/`, `.tmp/`, `analise/`, raiz (`UX-NAVEGACAO-AUDITORIA-261206.md`, `*-261031.md`, `RELATORIO_CI.md`, `HANDOFF_NEXT_SESSION.md`, `PENDENCIAS.md`) | Criar tag `arquivo/2026-12-residuos` no commit atual (o repo já usa `refs/tags/arquivo/*`) e remover as pastas da `main`; apontar a tag em `docs/agentes/mapa-repo.md` | Repo < 130 MB e < 10.000 arquivos; raiz com ≤ 12 `.md`; gerador de contexto sem `analise-prs` nos órfãos |
| M3 | Limite de complexidade e tamanho como catraca | Alto | Baixo | Config | `eslint.config.js` | No bloco principal: `complexity: ['warn', 20]`, `'max-lines-per-function': ['warn', { max: 150, skipComments: true, skipBlankLines: true }]`, `'max-lines': ['warn', { max: 600, skipComments: true }]`; regenerar o baseline de lint (aprovação explícita) | Arquivo/função nova acima do limite reprova; baseline só diminui |
| M4 | Zerar e apertar os baselines | Médio | Baixo | Código/Config | `scripts/ci/typecheck-baseline.json`, `scripts/ci/typecheck-ratchet.mjs:343-350`, `scripts/ci/lint-ratchet.mjs:634-643` | Rodar `node scripts/ci/typecheck-ratchet.mjs --update-baseline` depois de confirmar `atual=0`; na `main`, transformar o aviso de "dívida paga ainda contada" em falha (`if (comparison.removed.length > 0 && process.env.GITHUB_REF === 'refs/heads/main') return 1;`) ou abrir PR automática baixando o baseline | `jq '.issues\|length' scripts/ci/typecheck-baseline.json` = 0; `removidas=0` em toda execução na `main` |
| M5 | Ligar detector de código não usado | Alto | Médio | Config/Código | `eslint.config.js:35` | `"@typescript-eslint/no-unused-vars": ["warn", { args: "none", varsIgnorePattern: "^_", caughtErrors: "none", ignoreRestSiblings: true }]`; entra no baseline e é pago por pasta (373 ocorrências hoje) | Import não usado novo reprova; contagem do baseline dessa regra cai a cada semana |
| M6 | Remover o código morto confirmado | Médio | Baixo | Código | 15 componentes órfãos (lista em `baseline.json → .alertas.componentes_orfaos`), 24 barrels `src/hooks/*/index.ts`, `src/services/index.ts`, `src/lib/{a11y,chartColors,mentionText,runGuard,zappSchemas}.ts`, `src/lib/aiJobs/status.ts`, `src/lib/calls/{MediaTransport,WhatsAppCallEngine}.ts`, `src/services/crm/singu-adapter.ts`, `src/components/ui/{empty-states.tsx,toaster.tsx,sonner.tsx}` (0 importadores) | Apagar junto com os testes que só existem para eles; antes, conferir `docs/agentes/funcoes-orfas-superadas.md` | `jq '.orfaos\|map(select(startswith("src/")))\|length' grafo.json` ≤ 5 |
| M7 | Constantes de tempo e chaves de cache | Médio | Médio | Código | novo `src/config/queryTimes.ts`; `src/hooks/**` | `export const STALE = { rapido: 15_000, padrao: 30_000, minuto: 60_000, longo: 5 * 60_000 } as const;` e fábricas `queryKeys` por domínio no molde de `src/hooks/team-chat/queryKeys.ts:20`; `x-app-version` lendo `import.meta.env.VITE_APP_VERSION` | `grep -rE "staleTime:\s*[0-9]" src --include=*.ts*` (sem testes) = 0 |
| M8 | Corrigir as métricas do gerador de contexto | Médio | Baixo | Código | `scripts/ai-context/gerar.mjs:802` e detectores | TODO só com `\b(TODO\|FIXME\|HACK)\s*[:(]`; contar `eslint-disable` de linha; separar `console_log` por escopo (src/edges/scripts); considerar `invokeEdge('nome'` como chamador de edge; ignorar `analise-prs/` e `docs/` | `baseline.json`: `todos` = 0, `eslint_disable` ≈ 230, `edges_orfas` sem `ai-lead-temperature` |
| M9 | Alinhar os documentos de entrada | Médio | Baixo | Documentação | `CONTRIBUTING.md:13,25,34-36,53,79,115`, `README.md:64,124,150-182`, `CHANGELOG.md:16` | Reescrever o `CONTRIBUTING.md` a partir do `AGENTS.md` (branch `claude/...`, merge automático com CI verde, Vitest, 12 tipos de commit); acrescentar guarda no molde de `scripts/ci/docs-deploy-coerencia.unit.mjs` | Guarda falha se `CONTRIBUTING.md` citar tipo de commit fora de `TIPOS` ou versão de React diferente do `package.json` |
| M10 | Dependências das edges num só lugar | Médio | Médio | Config/Código | `supabase/functions/deno.json`, 100+ imports | Mapa de imports: `"imports": { "@supabase/supabase-js": "npm:@supabase/supabase-js@2.87.1", "zod": "npm:zod@3.23.8" }` e trocar os especificadores; substituir `serve` de `std@0.168.0` por `Deno.serve` nas 6 edges; rotina mensal de bump registrada em `docs/agentes/` | 1 linha muda a versão de todas as edges; 0 imports de `std@0.168.0` |
| M11 | Limpar `package.json` | Baixo | Baixo | Config | `package.json:133` | Remover `@vitejs/plugin-react-swc` (sem uso); mover `@axe-core/react` para `devDependencies` se o import dinâmico de `src/main.tsx:108` for só de desenvolvimento; documentar os 3 `overrides` | `bun install --frozen-lockfile` e build verdes; `grep -rn plugin-react-swc` só no histórico |
| M12 | Plano para majors ignorados | Baixo | Baixo | Processo | `.github/dependabot.yml:39-42`, novo cartão em `docs/pendencias/` | Lista trimestral dos majors pendentes com decisão (subir / ficar / motivo) | Cartão existe com data da última revisão |
| M13 | Roteiro de revisão para agentes | Médio | Baixo | Documentação | novo `docs/agentes/revisao-de-codigo.md`; `.github/PULL_REQUEST_TEMPLATE.md` | Lista curta e verificável (camada respeitada, sem dado simulado, erro tratado, teste do que tocou, sem arquivo > 600 linhas novo); template sem itens de fluxo humano | `AGENTS.md` aponta para o arquivo; template revisado |

**Caminho:** 5,5→6,5 com M1, M4, M6, M9, M11 (dias; M1 precisa do aval do dono por mexer em workflow); 6,5→8 com M2, M3, M5, M8, M13 (uma a duas semanas); 8→10 com M7, M10 e a redução real das 577 funções complexas (junto com A7).

## 12.5 Nota: 5,5 — subiu meio ponto

Melhorou de forma medida: órfãos de 43 para 17, baseline de lint de 803 para 528 em seis semanas (parte pode ser regra desligada para o vendor), `any` explícito caiu, duplicação textual é baixa (0,4%/1,4%) e os maiores arquivos têm teste. O que impede nota maior é estrutural: 577 funções acima do limite do roteiro (pico de 399), nenhum detector de código não usado, baseline de tipos frouxo e um repositório em que 39% dos arquivos e 64% do peso são resíduo ou cópia gerada — inclusive uma cópia do contexto na `main` velha de 4 dias e com 446 arquivos a menos, que a própria documentação diz não existir.

---

# 15. Qualidade de código — nota 6,5 (28/11: 7)

## 15.1 Itens do roteiro

| Item | Estado | Evidência |
|---|---|---|
| ESLint sem warnings ignorados | ⚠️ parcial | Catraca funciona (hash da config no baseline confere: `sha256sum eslint.config.js` = `eslintConfigSha256`). Mas tolera **528** ocorrências: 332 erros e 196 avisos. Por regra: `local/no-secret-compare` 194, `no-restricted-imports` 103, `react-refresh/only-export-components` 77, `react-hooks/set-state-in-effect` 75, `no-explicit-any` 40, `exhaustive-deps` 12, outras 27. **Os 194 de `no-secret-compare` são ruído**: a regra (`scripts/eslint/no-secret-compare.js:12,58-66`) marca qualquer `===`/`!==` com identificador contendo `key\|token\|secret\|password`, inclusive contra `null` e `''` — 134 são variável `key`; os de nome "real" que conferi já usam comparação segura (`talkx-scheduler/index.ts:92` é `vaultSecret !== null && timingSafeEqual(...)`). Além do baseline: **230 `eslint-disable`** no produto (139 no front, 91 nas edges; `set-state-in-effect` 46, `exhaustive-deps` 31, `no-explicit-any` 107). `@ts-ignore`/`@ts-expect-error`/`@ts-nocheck`: 0 |
| Prettier | ❌ falta | `.prettierrc:1-12` existe, mas **nada executa o Prettier**: nenhum script em `package.json:11-49`, nada em `.husky/*`, nada nos workflows (`grep -rn prettier .github/workflows` vazio). Resultado: **1.782 de 2.056** arquivos do front (86,7%) e 214 de 220 das edges não estão no formato do próprio `.prettierrc` (piso: medi sem o plugin de Tailwind). O próprio `eslint.config.js` usa aspas duplas contra `singleQuote: true` |
| Pre-commit hooks | ✅ ok | `.husky/pre-commit:5` (catraca de lint nos arquivos do commit) e `:9-12` (manifesto de edges); `.husky/commit-msg:5`; `.husky/pre-push:4-10` (catraca de tipos, lint do repo, drift de migrations). Falta formatação e varredura de segredo local |
| Style guide | ❌ falta | Não há guia de estilo de código. `AGENTS.md` e `docs/agentes/*.md` tratam de processo; `TESTING_CONVENTION.md` cobre só testes; `.editorconfig` cobre só espaçamento |
| Code smells (componentes-deus, prop drilling) | ⚠️ parcial | 31 componentes com > 15 props, 11 com > 20: `ChatInputArea` 46 (`src/components/inbox/chat/ChatInputArea.tsx:108`), `ContactToolbar` 37, `ChatPanelHeaderBase` 33, `TeamChatHeader` 29. 11 componentes > 600 linhas, 64 > 300. 20 componentes com > 10 `useState`: `MultiplixView` 33, `TalkXTemplateEditor` 29, `TalkXSuppression` 24. Cadeia de props: `ChatPanel` (19 props) repassa dezenas de valores a `ChatInputArea` (46) em `src/components/inbox/ChatPanel.tsx:557`, que repassa a `TertiaryToolsMenu` (17, `chat/ChatInputToolbars.tsx:120`) e `SecondaryToolbar`. `ChatMessageInput` (23 props) não é renderizado por ninguém — só reexportado em `src/components/inbox/chat/index.ts:1` |
| SOLID | ⚠️ parcial | Responsabilidade única violada nos handlers-deus (1.4/12.1) e em `_shared/validation.ts`; inversão de dependência desenhada e não usada (`_shared/providers`). A favor: kernel `_shared/messaging` com funções puras e I/O injetável |
| Tratamento de erro consistente (sem catch silencioso) | ⚠️ parcial | 0 `catch {}` realmente vazio; os 151 do front e 55 das edges sem instrução têm comentário explicando (amostra de 13 lida: todos *best-effort* legítimos, ex.: `src/hooks/system/useDiagnosticsData.ts:161`). Mas não há um padrão: de 922 `catch` do front, 306 registram em log, 269 mostram toast, 175 gravam estado, 61 relançam; 422 (46%) não fazem log, toast nem relançam. Logger próprio existe e redige dado pessoal (`src/lib/logger.ts:46-54`, 236 arquivos usam), mas ~31 `console.warn/error` crus passam por fora (ex.: `src/hooks/system/usePermissions.ts:184`, `src/hooks/auth/useAuthForm.ts:226`) — a regra permite (`eslint.config.js:39`). Edges: `Logger` estruturado em 70 de 101 `index.ts`; 20 `index.ts` ainda com `console.*` cru |
| Commits semânticos | ⚠️ parcial | Gate local sólido (`scripts/ci/commit-msg-lint.mjs:17-35,73-78`, com teste). **Sem gate no servidor**: o merge é *squash* pelo título da PR e nenhum workflow valida título (`grep -rnE 'commit-msg-lint\|pull_request.title' .github/workflows` só acha o do Talk X). Efeito: 2 dos últimos 25 commits da `main` fogem do padrão (`#4342` "Declara no schema…", `#4341` "Tira o NOT VALID…"). Prefixo do Dependabot (`.github/dependabot.yml:25`, "⬆️ deps:") também não é um tipo aceito |
| Template de PR | ✅ ok (desatualizado) | `.github/PULL_REQUEST_TEMPLATE.md` com seção de banco/edge (`:35-41`); checklist ainda de fluxo humano (`:30-33`) |
| Sem console.log em produção | ✅ front / ⚠️ edges | Front de produto: 0 `console.log` (única ocorrência é comentário em `src/lib/retry.ts:21`); `debug/info` só dentro do logger, calados em produção (`src/lib/logger.ts:56-61`). Edges: 40 `console.log`, concentrados no webhook (`_shared/evolution-webhook-handlers.ts` 9, `evolution-webhook/index.ts` 6, `_shared/evolution-webhook-messages.ts` 6) — `no-console` está desligado para edges (`eslint.config.js:69-70`) |
| Sem TODO/FIXME/HACK não rastreado | ✅ ok | 0 marcadores reais em `src` e `supabase/functions` de produto (ver seção 0) |
| Sem segredos no código | ⚠️ parcial | Allowlist do Gitleaks é mínima e guardada por teste (`.gitleaks.toml:3-8`, `scripts/ci/gitleaks-config.unit.mjs`). **Risco a confirmar:** o arquivo não tem `[extend] useDefault = true` nem `[[rules]]`; pela documentação do Gitleaks v8, um `.gitleaks.toml` na raiz *substitui* a configuração padrão — se for assim, o passo `ci.yml:403-412` roda com zero regras e nunca acusa nada. NÃO VERIFICADO em execução (sem binário e sem rede). Outros: chave anon (pública por desenho) fixa em `src/integrations/supabase/client.ts:15-17`; o gerador aponta 4 "possíveis segredos", 3 deles em testes/scripts |
| (extra) Sem dado simulado em produção — regra do `AGENTS.md` ("sem mock, hardcode ou TODO") | ❌ falta | `src/hooks/copilot/radarMockData.ts:19-22`: dado simulado **ligado por padrão** (só desliga com `VITE_RADAR_MOCK=false`; a variável não está em `.env.production`; valor na Vercel NÃO VERIFICADO). O painel é montado no chat (`src/components/inbox/chat/ChatInputArea.tsx:278`) e mostra funil com números inventados (`radarMockData.ts:29-37`, "420 conversas"). O caminho "real" chama rotas que não existem neste repo: `fetch('/api/radar-roleplay/start')` (`src/hooks/copilot/useRolePlaySimulator.ts:74,99,127`), `/api/radar-continuous-improvement` (`useContinuousImprovement.ts:56,74`); não há pasta `api/` e `vercel.json:62-63` reescreve tudo para `index.html` |

## 15.2 Métricas medidas

| Métrica | Valor | Comando |
|---|---|---|
| `console.*` no front de produto | `log` 0 (1 em comentário) · `warn` 15 · `error` 18 · `debug` 3 · `info` 1 (os de `debug/info` e 2 dos demais são do próprio logger) | `xargs -a src_prod.txt grep -ohE 'console\.[a-zA-Z]+\(' \| sort \| uniq -c` |
| `console.*` nas edges de produto | `warn` 154 · `error` 114 · `log` 40 · `info` 2, em 44 arquivos | idem com `edge_prod.txt` |
| `console.log` por escopo (repo) | `src` 6 (5 em testes) · `supabase/functions` 40 · `scripts` 370 · `e2e` 11 · `tests` 1 | `git ls-files <escopo> \| xargs grep -ohE 'console\.log\('` |
| TODO/FIXME/HACK/XXX reais | 0 | `grep -nE '(TODO\|FIXME\|HACK\|XXX)\s*[:(]'` |
| `catch` | front: 922 no total; 151 sem instrução (todos comentados); 0 vazios de fato; 36 `.catch(() => {})`. edges: 482; 55 sem instrução; 34 `.catch(() => {})` | `node scripts-auxiliares/catch.cjs`; `python3 -I scripts-auxiliares/smells.py` |
| `eslint-disable` | front 139 · edges 91 (por regra: ver 15.1) | `scripts-auxiliares/smells.py` |
| `@ts-ignore` / `@ts-expect-error` / `@ts-nocheck` | 0 / 0 / 0 | idem |
| Baseline de lint | 528 ocorrências, 313 arquivos; `src/components` 342, `src/hooks` 77, `supabase/functions` 64 | `jq -r '.issues[]\|"\(.ruleId)\t\(.severity)"' scripts/ci/eslint-baseline.json \| sort \| uniq -c` |
| Fora do formato do `.prettierrc` | front 1.782/2.056 · edges 214/220 | `prettier --no-config --semi --single-quote --tab-width 2 --trailing-comma es5 --print-width 100 --arrow-parens always --end-of-line lf --list-different` (Prettier 3.10.2 global, só leitura) |
| Componentes | 1.824 funções-componente; props > 10: 73 · > 15: 31 · > 20: 11 · > 30: 3; corpo > 300 linhas: 64 · > 600: 11; `useState` > 10: 20; `useEffect` > 5: 6 | `scripts-auxiliares/ast.cjs` + `rep.py` |
| Commits fora do padrão | 2 de 25 (8%) | `jq -r '.git.ultimos_commits[].assunto' baseline.json \| grep -vE '^(feat\|fix\|…)(\(.+\))?!?: '` |

## 15.3 Gaps para 10/10

1. Prettier não é aplicado nem cobrado.
2. Baseline de lint inflado por regra própria imprecisa (194 falsos erros) — esconde o que importa.
3. `no-unused-vars` desligado.
4. Dado simulado ligado por padrão numa tela do chat, com backend inexistente.
5. Convenção de commit sem validação no servidor.
6. Configuração do Gitleaks possivelmente sem as regras padrão.
7. 230 `eslint-disable` (91 deles de regras de hooks do React) sem política de justificativa.
8. Tratamento de erro sem padrão único; `console.warn/error` cru fora do logger; 31 edges sem logger estruturado.
9. Componentes-deus e cadeia de props no chat.
10. Sem guia de estilo; template de PR e CONTRIBUTING desatualizados.

## 15.4 Ações corretivas

| # | Título | Impacto | Esforço | Tipo | Arquivos | O que mudar | Critério de aceite |
|---|---|---|---|---|---|---|---|
| Q1 | Desligar o dado simulado por padrão | Alto | Baixo | Código | `src/hooks/copilot/radarMockData.ts:19-22`, `src/components/inbox/chat/ChatInputArea.tsx:266-283` | `export function radarMockEnabled() { return import.meta.env.DEV && import.meta.env.VITE_RADAR_MOCK !== 'false'; }` e esconder o botão "Treino, role-play e funil do RADAR" enquanto não houver backend (ou implementar as edges e trocar `fetch('/api/…')` por `invokeEdge`) | Em build de produção nenhum número de `MOCK_*` aparece; teste cobre `radarMockEnabled()` com `DEV=false` |
| Q2 | Confirmar e corrigir o Gitleaks | Alto | Baixo | Config | `.gitleaks.toml`, `scripts/ci/gitleaks-config.unit.mjs` | Acrescentar no topo: `[extend]` / `useDefault = true`; o teste passa a exigir essa linha; rodar uma vez com um segredo falso de teste em branch descartável para provar que acusa | Teste unitário falha sem `useDefault = true`; execução de prova registra 1 achado |
| Q3 | Consertar a regra `no-secret-compare` | Alto | Baixo | Código | `scripts/eslint/no-secret-compare.js:58-66`, `scripts/eslint/no-secret-compare.unit.mjs`, `scripts/ci/eslint-baseline.json` | Antes de reportar: `const literal = (n) => n.type === 'Literal' \|\| (n.type === 'Identifier' && n.name === 'undefined') \|\| (n.type === 'TemplateLiteral' && n.expressions.length === 0); if (literal(node.left) \|\| literal(node.right)) return;` e excluir nomes que não são credencial (`/^(sort\|query\|cache\|storage\|today)Key$\|^keys?$\|^keywords$/i`). Regenerar o baseline | Ocorrências de `local/no-secret-compare` no baseline ≤ 10, cada uma revisada |
| Q4 | Formatação: decidir e cobrar | Médio | Médio | Config/Processo | `package.json` (scripts), `.husky/pre-commit`, `ci.yml`, novo `.git-blame-ignore-revs` | Caminho de menor conflito (há muitas PRs de agentes em paralelo): cobrar só o que muda — `"format:check": "prettier --check"` e, no pre-commit, `git diff --cached --name-only --diff-filter=AM \| grep -E '\.(ts\|tsx)$' \| xargs -r npx prettier --check`; mesmo passo no job de lint do CI com a base da PR. Alternativa: uma PR única de `prettier --write` em janela sem PRs abertas. Se a decisão for não formatar, apagar `.prettierrc` | Arquivo tocado fora do formato reprova; percentual fora do formato cai a cada semana |
| Q5 | Validar título da PR no servidor | Médio | Baixo | CI | `ci.yml` (job node-scripts) | `- name: Título da PR no padrão` / `if: github.event_name == 'pull_request'` / `run: printf '%s\n' "$PR_TITLE" > /tmp/t && node scripts/ci/commit-msg-lint.mjs /tmp/t` / `env: PR_TITLE: ${{ github.event.pull_request.title }}`; aceitar o prefixo do Dependabot ou trocá-lo por `chore(deps):` em `.github/dependabot.yml:25,66,105,124` | 100% dos commits novos da `main` no padrão |
| Q6 | Ligar `no-unused-vars` | Médio | Médio | Config | `eslint.config.js:35` | Mesma mudança de M5 | Idem M5 |
| Q7 | Todo erro do front pelo logger | Médio | Baixo | Código/Config | ~31 chamadas (lista em 15.1), `eslint.config.js:39` | Trocar por `getLogger('<módulo>').error(...)`; depois `"no-console": "error"` sem `allow` no `src/` (exceção já existe para `src/lib/logger.ts`) | `grep -rnE 'console\.(warn\|error)\(' src` (sem testes e sem `logger.ts`) = 0 |
| Q8 | Logger estruturado em todas as edges | Médio | Médio | Código | 20 `index.ts` com `console.*` cru; `_shared/evolution-webhook-*.ts` | Usar `new Logger(fn)` de `_shared/validation.ts:43` (já traz `rid` e duração); religar `no-console` para `supabase/functions/**` com exceção só para o arquivo do Logger | 101 de 101 `index.ts` com Logger; `console.log` nas edges = 0 |
| Q9 | Política para `eslint-disable` | Baixo | Baixo | Código/CI | novo `scripts/ci/eslint-disable-ratchet.mjs` + baseline | Contar `eslint-disable` por regra (230 hoje) e exigir justificativa após `--` em diretiva nova (sem dependência nova, no molde das outras catracas) | Diretiva nova sem `-- motivo` reprova; total só diminui |
| Q10 | Reduzir props do chat | Médio | Alto | Código | `src/components/inbox/chat/ChatInputArea.tsx:108` (46 props), `ChatPanelHeader.tsx:85` (33), `MessageBubble.tsx:149` (23 props, complexidade 97) | Agrupar em contexto do painel (`ChatPanelContext`) ou objetos coesos (`composer`, `acoes`, `permissoes`); extrair os ramos de `MessageBubble` por tipo de mensagem | Nenhum componente novo com > 15 props; `ChatInputArea` ≤ 15 |
| Q11 | Guia de estilo curto | Baixo | Baixo | Documentação | novo `docs/agentes/estilo-codigo.md` | Uma página: onde fica cada tipo de arquivo, como tratar erro (logger + mensagem ao usuário), como chamar edge (`invokeEdge`), como nomear, limites de tamanho | `AGENTS.md` referencia; guarda de integridade (`check-claude-md-integrity.mjs`) cobre o arquivo |

**Caminho:** 6,5→7,5 com Q1, Q2, Q3, Q5 (dias, todos de esforço baixo); 7,5→8,5 com Q4, Q6, Q7, Q9, Q11; 8,5→10 com Q8, Q10 e o baseline de lint zerado.

## 15.5 Nota: 6,5 — caiu meio ponto

A base é boa e parte da crítica de 28/11 estava errada a favor do repo: não há `console.log` nem TODO real no front, não há `@ts-ignore`, não há `catch` vazio, e as catracas de lint/tipos rodam no commit, no push e no CI. A nota cai porque esta rodada achou o que a anterior deu como certo: "ESLint + Prettier" quando o Prettier nunca roda (87% dos arquivos fora do formato), "Conventional Commits imposto" quando só o hook local impõe, um baseline de 332 erros em que 194 vêm de uma regra imprecisa, e uma tela do chat com dado inventado ligado por padrão.

---

## Apêndice A — como reproduzir as medições

```bash
cd raiz do repositório
# listas de arquivos (em /tmp/zaudit)
git ls-files src | grep -E '\.(ts|tsx|js|jsx|mjs|cjs)$' > src_all.txt
grep -vE '(\.test\.|\.spec\.|/__tests__/|^src/test/|^src/vendor/promo-tarefas/|^src/integrations/supabase/types\.ts$|/__mocks__/|\.stories\.)' src_all.txt > src_prod.txt
git ls-files supabase/functions | grep -E '\.(ts|tsx|js|mjs)$' > edge_all.txt
grep -vE '(\.test\.|_test\.|\.spec\.|/__tests__/|/tests?/|_shared/promo-tarefas/)' edge_all.txt > edge_prod.txt

python3 -I scripts-auxiliares/layer.py      # chamadas de dados por camada
python3 -I scripts-auxiliares/comp_db.py    # componentes/pages que falam com o banco
python3 -I scripts-auxiliares/sizes.py      # distribuição de tamanho
python3 -I scripts-auxiliares/smells.py     # TODO, catch, eslint-disable, ts-ignore, any
python3 -I scripts-auxiliares/dup.py        # clones textuais (janela de 12 linhas)
node scripts-auxiliares/ast.cjs <repo> src_prod.txt edge_prod.txt && python3 -I scripts-auxiliares/rep.py   # complexidade, função longa, props
node scripts-auxiliares/catch.cjs  <repo> src_prod.txt edge_prod.txt   # classificação de catch
node scripts-auxiliares/unused.cjs <repo> src_prod.txt edge_prod.txt   # imports não usados
node scripts-auxiliares/any.cjs    <repo> src_prod.txt edge_prod.txt   # any explícito
```

Os scripts `.cjs` usam `/opt/node-tools/node_modules/typescript` apenas para montar a AST (sem resolver tipos). Complexidade segue a contagem clássica do ESLint (`complexity`), sem somar encadeamento opcional; em componente React, `&&` e ternário dentro do JSX contam.

## Apêndice B — não auditável nesta rodada

| Aspecto | Por quê | O que faltaria |
|---|---|---|
| Contagem viva de lint e de erros de tipo | Sem `node_modules`; regra de não rodar build/suíte | Rodar `node scripts/ci/lint-ratchet.mjs` e `node scripts/ci/typecheck-ratchet.mjs` num ambiente com dependências |
| Tendência por histórico (baselines encolhendo, idade dos arquivos) | Clone raso (1 commit) | Clone completo ou `git log` das pastas `scripts/ci/*baseline*.json` |
| Dependências desatualizadas e CVEs | Sem rede | `bun outdated` / `bun audit` |
| Resultado do SonarCloud (duplicação, complexidade cognitiva, quality gate) | Sem rede; `.sonarcloud.properties` só mostra exclusões | Acesso ao painel do projeto |
| Comportamento real do Gitleaks com o `.gitleaks.toml` atual | Sem binário e sem rede | Execução de prova (ação Q2) |
| Valor de `VITE_RADAR_MOCK` em produção | Variável da Vercel fora do repo | Leitura das envs do projeto na Vercel |
