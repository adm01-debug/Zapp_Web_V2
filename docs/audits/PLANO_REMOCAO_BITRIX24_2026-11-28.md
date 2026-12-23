# Plano de remoção do Bitrix24 — Zapp Web V2 — 2026-11-28

- **Contexto:** o dono decidiu, em 28/11/2026, tirar o Bitrix24 do ecossistema. Este documento mapeia tudo o que depende dele no Zapp Web V2 e propõe a remoção em ondas.
- **Base:** `main` @ `de83dab`; banco de produção `tnnnlkbymytvtqngbbqh`, logs das edges, Management API, N8N (V JUCA) e o CRM externo `pgxfvjmuubtbowutlide` (só leitura).
- **Método:** 14 agentes independentes. Foram 6 frentes de mapeamento (front, edges, banco, telefonia, Talk X/CRM, CI/docs), cada uma revisada por um verificador cético, depois 1 síntese e 1 crítico de completude. Tudo foi só leitura: nenhum INSERT/UPDATE/DELETE/DDL, e no Bitrix só métodos `*.get`.
- **Como ler:** a seção "Correções obrigatórias" no fim **prevalece** sobre o texto do plano onde os dois divergem.

> ## ⚠️ Decisão D0 antes de qualquer data de corte
> Uma frente leu o Bitrix diretamente (`voximplant.statistic.get` / `voximplant.line.get`, só leitura) em 28/11 e encontrou o seguinte:
> - **o telefone da empresa roda hoje na central do Bitrix**;
> - 1.534 chamadas nos últimos 30 dias, quase todas na linha "Promo Brindes Principal";
> - 769 completadas, a última em 27/11;
> - 42.188 chamadas no histórico, com gravações e atividades ligadas aos leads do CRM do Bitrix.
>
> O verificador não conseguiu reproduzir, porque o acesso ao Bitrix saiu da sessão no meio da rodada. Por isso o achado está marcado como **NÃO VERIFICADO de forma independente**.
>
> Se confirmado, o corte do Bitrix deixa os vendedores sem ligar até existir outra central. As gravações e o histórico de chamadas somem se não forem exportados antes. **Nada disso passa pelo Zapp**: aqui a telefonia já está parada (falta `SIP_PASSWORD`).


Base: `main` @ de83dab, conferido no checkout 003ce73f; nenhum arquivo ligado ao Bitrix mudou entre os dois. Banco e logs: só leitura, em 28/11/2026. Antes de escrever o plano, conferi as 6 PRs abertas (via `gh api …/pulls/{n}/files`): nenhuma mexe nos arquivos daqui.

## 1. Resumo

- **Quanto do sistema depende do Bitrix.** No Zapp, ele é dono de:
  - 2 edges inteiras: `bitrix-api` e `sync-call-records`;
  - 1 tela de administração (Integrações › Bitrix24) e o hook dela;
  - o servidor SIP padrão do softphone (`supabase/functions/get-sip-password/index.ts:13`).

  No banco oficial não existe nenhum objeto do Bitrix: 0 colunas, tabelas, funções, policies, cron ou segredos do cofre.
- **Está em uso hoje? Não.**
  - 0 dos 5.302 contatos vieram do Bitrix.
  - 0 das 24 ligações têm gravação.
  - 0 chamadas de usuário real em `bitrix-api` e `sync-call-records` nos logs de 10/11 a 28/11.
  - O softphone (servidor padrão = Bitrix) responde 503 "SIP não configurado" todo dia, para 1 admin real, e não deu nenhuma resposta 200 no período.
- **O que muda quando ele sair.** Nada que funcione hoje no Zapp para. Três funções de negócio ficam sem fonte e pedem decisão: telefonia/gravação, a venda fechada que alimenta o ROI do Talk X e a alimentação do CRM externo. Falta confirmar se o telefone da empresa, fora do Zapp, roda pela central do Bitrix (NÃO VERIFICADO).

## 2. O que quebra quando o Bitrix sair

### 2a. Coisas que só existem por causa do Bitrix (saem sem dor)

| Função de negócio | Efeito | Severidade | Evidência |
|---|---|---|---|
| Integrações › card "Bitrix24": botões "Testar conexão" e "Sincronizar contatos" (só admin e supervisor) | Passam a dar erro (400 sem o segredo, 502 com o portal desligado). Nenhum outro fluxo chama essa edge. | baixa | `BitrixIntegrationView.tsx:29-31,49`; `bitrix-api/index.ts:120-128`; SQL: contatos com "bitrix" nas notas = 0 de 5.302; logs só têm tráfego de CI e sondas |
| Importar contatos do Bitrix (`sync_contacts`) | Sai. Hoje é um risco: um clique de admin sobrescreve nome e e-mail de contatos reais, casando pelo telefone. | baixa | `bitrix-api/index.ts:219-261`; índice único `contacts_phone_key` |
| Reconciliação de chamadas (`sync-call-records`) | Sai. Nunca reconciliou nada. Não tem cron no banco, e nenhum dos 301 workflows do N8N (V JUCA) a chama. | baixa | `sync-call-records/index.ts:163-177`; SQL: `calls.recording_url` = 0 de 24; `cron.job` sem esse job; 0 POST nos logs |
| 20 das 21 funções de `useBitrixApi` (leads, negócios, `telephony.externalcall`) | Nenhum: é código morto | — | `useBitrixApi.ts:219-249`; único consumidor: `BitrixIntegrationView.tsx:17` |
| ROI do Talk X por "negócio ganho no Bitrix" | Nenhum: a parte de banco já foi apagada em 03/11 | — | `20261103201500_remove_pagamentos_e_special_agent.sql:49,63`; `to_regclass('public.contact_purchases')` = null; `talkx_conversions` = 0 linhas |
| Contact 360 e CRM 360 (campos `bitrix_*`) | Nenhum: nenhuma tela mostra esses campos | — | `src/types/contact360.ts:77,98`; `src/types/externalDB.ts:25,50`; `DataExplorerTable.tsx:125,156` |
| Tela Documentação do app | Continua anunciando "Bitrix24 CRM (bidirecional)", o que fica falso | baixa | `src/components/docs/featuresSectionsData.ts:307,366` |
| Deploy de **todas** as edges (risco de engenharia) | Se a pasta da edge sair do repositório e a função continuar publicada sem entrar na lista de órfãs (`orphan_allowlist`), todo deploy de edge termina vermelho, incluindo WhatsApp e Talk X | alta, se ignorado | `scripts/edge-deploy/manifest-lib.mjs:303-318`; `supabase/deployment-manifest.json:15` |

### 2b. Funções de negócio que precisam de substituto (ou de decisão de desligar)

| Função de negócio | Efeito | Severidade | Evidência |
|---|---|---|---|
| Telefonia VoIP no Zapp (menu "Telefonia", softphone) | Perde o único servidor SIP previsto. Já está parada: falta a senha SIP. A linha é pedida no login de qualquer usuário, por isso 1 admin vê erro todo dia. Na história inteira foram 12 ligações, nenhuma atendida, a última em 26/09. | média | `get-sip-password/index.ts:13-15,74-78`; `useSipClient.ts:145-155`; `AppProviders.tsx:132`; logs de 10/11 a 27/11: 503 diário e 0 respostas 200 |
| Gravação de chamadas (player no histórico e na jornada do contato) | Fica sem fonte de áudio e segue mostrando "sem gravação", como hoje | baixa | `useCallRecording.ts:4-13,58`; `get-call-recording/index.ts:149-166`; `sync-call-records/index.ts:121-126` era o único lugar que gravava `recording_url` |
| Receita e ROI das campanhas Talk X | Fica sem fonte de "venda fechada", e o ROI continua R$ 0 (já é R$ 0 nas 10 campanhas). O plano X039/N36 manda usar o Bitrix. | média | `docs/talkx/v4/DECISOES.md:87`; `docs/talkx/v4/etapas.json:772`; única porta de escrita: `talkx-link/index.ts:277-287` |
| Dados do CRM externo que o inbox mostra (empresa, vendedor, compras) | A origem é o Bitrix: 94% dos contatos e 86% das empresas têm ID do Bitrix. Mas o feed parou em fev/2026, então o dado já está congelado. O CRM tem 4 edges de Bitrix ativas, com 0 chamadas. Esse CRM não é deste repositório. | média | SELECT no CRM `pgxfvjmuubtbowutlide`; `list_edge_functions` do CRM; `useContactIntelligence.ts:25-28` |
| Metas do Copiloto de vendas (só plano, sem código) | O plano dependia de dado do Bitrix | baixa | `docs/copiloto/CV-008-metas.md:47` |
| **Telefone da empresa, fora do Zapp** | Uma frente relatou que as linhas SIP da empresa estão registradas na central do Bitrix e são usadas todo dia. A checagem não conseguiu reproduzir, porque o acesso ao Bitrix foi removido da sessão. Se for verdade, cancelar o Bitrix deixa os vendedores sem ligar. | **alta se confirmado — NÃO VERIFICADO** | relatado via `voximplant.line.get`/`statistic.get`; não reproduzido |

## 3. Decisões que são do dono

| # | Decisão | Opções | Recomendação |
|---|---|---|---|
| D0 | O telefone da empresa roda pela central do Bitrix? | (a) sim: contratar outra central antes do corte; (b) não | Confirmar antes de marcar a data do corte. Se a resposta for (a), a data do corte depende da nova central estar homologada. |
| D1 | Telefonia VoIP dentro do Zapp | (a) novo provedor SIP com WSS (variáveis SIP_SERVER, SIP_USER e SIP_PASSWORD); (b) desligar por enquanto | **(b)**. Nunca houve ligação atendida, e 1 admin recebe erro todo dia. O código fica guardado para religar quando D0 tiver uma central nova (Onda 0-T). |
| D2 | Gravação de chamadas | (a) manter o player e a edge `get-call-recording`, que não dependem do Bitrix; (b) remover | **(a)**. Não custam nada e não quebram, e a fonte virá do novo provedor. Sai só a `sync-call-records`. |
| D3 | Fonte de "venda fechada" para o ROI do Talk X | (a) CRM de Gestão de Clientes (a decisão A5 em `DECISOES.md:11` já o define como "CRM 360"); (b) o sistema que fecha a venda chama o webhook de conversão do `talkx-link`; (c) tirar o ROI do plano | **(b)**: a porta já existe. Marcar X039/N36 como cancelados. Antes, corrigir um bug: sem o campo `source`, o webhook responde 422 (`talkx-link/index.ts:281`). |
| D4 | Histórico e dados do Bitrix | Banco do Zapp: não há o que guardar, exportar ou apagar (0 linhas). CRM externo: IDs `bitrix_*` em 49.436 empresas e 4.466 contatos. Dentro do Bitrix: contatos, negócios, ligações e gravações. | **Manter** os IDs no CRM: são a chave histórica, e para o Zapp esse banco é só leitura. **Exportar** do Bitrix antes do fim do contrato o que a lei ou os clientes exigirem; o prazo de guarda é decisão sua. |
| D5 | Edges `bitrix-api` e `sync-call-records` publicadas no Supabase | (a) continuar publicadas como órfãs, respondendo 410 (mesmo tratamento já dado a `sicoob-bridge`); (b) apagar de produção, sem volta e sem workflow que faça isso | **(a)**: é reversível, não custa nada e não exige passo manual |
| D6 | CRM externo e N8N | No CRM há 4 edges de Bitrix (`bitrix-extract-companies`, `bitrix24-proxy`, `bitrix24-webhook`, `evolution-bitrix-connector`). No N8N há 91 workflows ativos que citam o Bitrix. | Quem cuida do CRM desliga essas edges e workflows; não é escopo deste repositório. Do lado do Zapp, só o workflow inativo "Zapp Webb — Alerta Crítico Externo (Bitrix24)" é nosso: sai na Onda 3. |

## 4. Plano em ondas (cada onda = 1 PR independente)

### Onda 0 — Desligar sem apagar (reversível com `git revert`)
Branch: `claude/chore-desliga-bitrix-<AAMMDD-HHMM>`.

Arquivos:
1. `src/components/integrations/IntegrationsHub.tsx`: tirar o objeto do card nas linhas 35-43 e o `Building2` do import da linha 6. Sem isso, o lint-ratchet acusa um import novo sem uso. O ramo `'bitrix24'` (linhas 67-74) e o import da tela ficam até a Onda 1.
2. `supabase/functions/bitrix-api/index.ts:92` (`handleBitrixApi`): logo depois do CORS, `return errorResponse('Integração Bitrix24 desativada', 410, req)`, no mesmo padrão de `supabase/functions/public-api/index.ts:3-8`. O resto do arquivo não muda.
3. `supabase/functions/sync-call-records/index.ts:145` (`handleSyncCallRecords`): o mesmo 410, antes da autenticação.
4. `supabase/functions/bitrix-api/index.test.ts` e `supabase/functions/sync-call-records/index.test.ts`: trocar pelos testes do 410.
5. `supabase/deployment-manifest.json`: regerar com `node scripts/edge-deploy/generate-manifest.mjs`.

Travas de CI:
- `generate-manifest.mjs --check` (`ci.yml:196`).
- Job `edge-contracts`: é obrigatório, porque o CI Gate depende dele (`ci.yml:458,474`). O comentário em `ci.yml:254`, que diz "não é required", está desatualizado.
- `lint-ratchet`, por causa do `Building2`.
- `ESTADO.md` não muda: as âncoras dele apontam para `src/` e `config.toml:80`, que ficam intactos.
- O smoke pós-deploy não muda:
  - `bitrix-api` tem `verify_jwt=true`, então o gateway continua devolvendo 401 ao POST anônimo (`scripts/edge-deploy/smoke-functions.mjs:125`).
  - `sync-call-records` tem `verify_jwt=false` e não está em `INTERNAL_AUTH_FUNCTIONS`, então só recebe OPTIONS.
  - Opcional: incluir `['sync-call-records', 410]` em `DISABLED_FUNCTIONS` (`smoke-functions.mjs:26`) para o smoke provar o 410.

Cron e N8N: não há nada para parar. Os 30 jobs do `cron.job` não citam o Bitrix, e nenhum workflow do N8N V JUCA chama essas edges.

Merge: o AGENTS.md trata edge como escopo comum, mas `.claude/commands/merge-prs.md:30` manda segurar edge "CRM/Bitrix" para o dono. Com um `APROVADO` seu para este plano, o merge pode ser feito.

Critério de aceite:
- CI Gate verde; depois do merge, o run do `deploy-functions.yml` verde (deploy, atestação e smoke).
- `get_edge_function` mostra o código do repositório em `bitrix-api` (versão acima da 644) e em `sync-call-records` (acima da 274).
- POST sem autenticação em `/functions/v1/sync-call-records` responde 410 e não grava nada.
- Deploy da Vercel em READY, e a tela `?view=integrations` em produção sem o card Bitrix24 (conferido com Playwright).
- 7 dias de `function_edge_logs` sem POST de usuário nas duas edges libera a Onda 1.

### Onda 0-T — só se D1 = desligar a telefonia (PR separado, decisão de produto)
- `src/services/navigation.service.ts:62`: esconder o item `voip`.
- `src/hooks/communication/useSipClient.ts:145-155`: não pedir a linha no login.
- Ajustar `e2e/navegacao-modulos.spec.ts:1641-1653,1995`, `e2e/fixtures/function-completion.ts:4,42` e `e2e/telefonia.spec.ts:156-159,203`. Eles rodam na `main` pelo `e2e-logado.yml`.
- Aceite: login sem chamada a `get-sip-password` nos logs, nenhum toast de VoIP e E2E da `main` verde.

### Onda 1 — Remover código, testes, travas e docs vivas
Pré-requisitos: Onda 0 em produção há 7 dias ou mais, e D1, D2 e D5 decididos. A PR **fica aberta para o dono**, porque mexe em `supabase/config.toml` e em edge R2 (`merge-prs.md:30`).

**Apagar:**
- `src/components/integrations/BitrixIntegrationView.tsx`
- `src/hooks/integrations/useBitrixApi.ts`
- `src/hooks/__tests__/useBitrixApi.test.ts`
- `supabase/functions/bitrix-api/` (`index.ts`, `index.test.ts`)
- `supabase/functions/sync-call-records/` (`index.ts`, `index.test.ts`)

**Editar código:**
- `src/hooks/integrations/index.ts:3`: tirar `export * from './useBitrixApi'`. Sem isso o build quebra.
- `src/components/integrations/IntegrationsHub.tsx`: tirar o import (linha 10), o `'bitrix24'` do tipo (linha 12) e o ramo das linhas 67-74.
- `src/components/docs/featuresSectionsData.ts:307,366`.
- `supabase/functions/get-sip-password/index.ts:13-14`: tirar o padrão Bitrix (`ip.b24-…bitrixphone.com` e `phone1`). Sem SIP_SERVER, a edge responde o mesmo 503 `SIP_NOT_CONFIGURED` de hoje (linhas 74-78), então o contrato com o front e com o E2E não muda.
- `supabase/functions/get-sip-password/index.test.ts:18-23`: reescrever o teste T15.
- `src/hooks/calls/useCallRecording.ts:4-13`: corrigir só o comentário que dá o Bitrix como fonte.
- `supabase/config.toml:78-82`: tirar o bloco `[functions.sync-call-records]`. Se ele ficar, o gerador do manifesto falha (`manifest-lib.mjs:176-179`).
- `supabase/deployment-manifest.json:15`: incluir `"bitrix-api", "sync-call-records"` em `orphan_allowlist` **antes** de regerar (`generate-manifest.mjs:32-38` preserva a lista). Depois, regerar.

**Travas de CI no mesmo PR:**
- `ESTADO.md`:
  - apagar as linhas 60 (`bitrix-api`) e 115 (`sync-call-records`);
  - recalcular as âncoras que mudam de lugar quando o bloco sai do `config.toml`: linha 54 (`config.toml:103`, ai-usage-outbox-drain), linha 87 (`config.toml:84`, get-call-recording) e linha 96 (`config.toml:96`, invite-user).
  - A guarda é `scripts/ci/docs-estado-registry-convention.unit.mjs:155-183`.
- `docs/COMPLETE_SYSTEM_FEATURES.md:862` cita o arquivo apagado (guarda em `scripts/ci/complete-system-features-doc.unit.mjs:160-168`). Corrigir também o texto das linhas 628 (caminho já errado hoje), 787 e 1041.
- `tests/contracts/telefonia-contrato-docs.contract.test.ts:154-167,194-201`: exige `bitrixphone` e a decisão D3 = Bitrix24. Não roda no CI (`vitest.config.ts:19` só inclui `src/`, e nenhum workflow chama `test:contracts`), mas `bun run test:contracts` deve continuar verde.
- Limpeza que não trava o CI:
  - `scripts/ci/edge-env-baseline.json:3`: tirar `BITRIX_WEBHOOK_URL`.
  - `scripts/ci/eslint-baseline.json:456,3984`: rodar `node scripts/ci/lint-ratchet.mjs --update-baseline`. Entrada que sobra só gera aviso (`lint-ratchet.mjs:636-643`).

**Docs vivas:**
- Raiz: `README.md:70,131,217,268-271`; `.env.example:85-87` (linha morta que ensina a pôr a URL com token numa variável `VITE_`, que é pública).
- Telefonia:
  - `docs/telefonia/CAPACIDADES.md:18-19,25,37,52-53`;
  - `docs/telefonia/CONTRATO.md:61,88` (decisão D3);
  - `docs/telefonia/HOMOLOGACAO.md:7,21,107`, **mantendo os 7 cenários VoIP**, porque `scripts/db-audit/telefonia-homologacao-runbook.test.mjs:22-31` roda no `db-guard.yml` em todo PR;
  - a linha da D3 em `docs/design/PLANO_TELEFONIA_FINALIZACAO_100_ETAPAS_2026-09-29.md`.
- `docs/prod-readiness.md:252,262,320,939,971-972,1001,1743`: marcar como "cancelado: Bitrix saiu".
- Backlog: `docs/pendencias/nega-cios-ganhos-do-bitrix24-a-contact-purchases-x039.md`, `docs/pendencias/integraa-a-o-bitrix24-configuraa-a-o-pela-tela-l25.md`, `docs/pendencias/gravaa-a-o-e-reconciliaa-a-o-de-chamadas-l43.md` e `docs/pendencias/_ordem.md:162,485`: marcar como cancelados.
- Talk X:
  - `docs/talkx/v4/etapas.json:772` (X039): marcar como cancelado **sem apagar**. Outras etapas dependem dela (linhas 798, 824, 2106 e 2273), e ela é pareada 1:1 com `docs/reconciliation/tasks/P046.json`, que está congelado (`scripts/talkx/v4-status.mjs:149-157`).
  - `docs/talkx/v4/DECISOES.md:87` (N36) e `docs/talkx/v4/etapas/F04-dados-comerciais-e-vinculo-com-o-crm.md:66-98`.
- Copiloto: `docs/copiloto/CV-008-metas.md:47` e `docs/copiloto/CV-002-linha-de-base-comercial.md:25-27`.
- Arquitetura e segurança: `docs/architecture/edge-functions.md:60`; `docs/security/secret-surface-inventory.md:93-97`; regerar `docs/migration/MATRIZ_EDGE_TABELA.md` com `node scripts/ci/gerar-matriz-edge-tabela.mjs`.

Critério de aceite:
- Verde localmente: `bun run typecheck`; `npx vitest run`; `node --test scripts/ci/*.unit.mjs`; `node scripts/edge-deploy/generate-manifest.mjs --check`; `deno test supabase/functions/get-sip-password/`; `bun run test:contracts`; `node scripts/talkx/v4-status.mjs --check --ref HEAD`; `python3 docs/reconciliation/reproduce/validate_package.py`.
- `git grep -il bitrix -- src supabase/functions` devolve só os arquivos mantidos de propósito: `src/types/contact360.ts`, `src/types/externalDB.ts`, as duas fixtures `Contact360Helpers.*.test.tsx` e `get-call-recording/index.test.ts`, que testa justamente a ausência do Bitrix.
- Depois do merge:
  - `deploy-functions.yml` verde, sem `Remote function set mismatch`;
  - Vercel em READY;
  - `get-sip-password` segue respondendo 503 `SIP_NOT_CONFIGURED` nos logs, ou seja, nada muda para o usuário;
  - `bitrix-api` e `sync-call-records` seguem no ar como órfãs, respondendo 410.

### Onda 2 — Banco e produção (só com aprovação sua; segue `docs/agentes/banco.md`)
- **Banco oficial `tnnnlkbymytvtqngbbqh`: não precisa de nenhuma mudança de estrutura (DDL).** A busca no catálogo inteiro por "bitrix" e "b24" deu 0 em colunas, tabelas, views, funções, triggers, policies, constraints, enums, cron e cofre.
- Opcional, apagando uma linha de configuração (DML): a chave `attribution_window_days` em `talkx_settings`, que só era lida pela função do Bitrix já apagada. **Recomendo manter até D3.**
- Se D5 = apagar: remover `bitrix-api` e `sync-call-records` do projeto. Nenhum workflow ou script faz isso: o grep por `functions delete` em `scripts/edge-deploy` e `.github/workflows` voltou vazio. Depois, 1 PR tirando os dois nomes de `orphan_allowlist`. **Se D5 = manter (recomendado), esta onda não tem trabalho.**
- CRM externo `pgxfvjmuubtbowutlide`: para o Zapp é só leitura (AGENTS.md). Edges e o schema `zapp_history` de lá são do dono do CRM.
- Se aparecer DDL: arquivo em `supabase/migrations/`, PR, merge, deploy do código, e só então o apply com `node scripts/db-audit/register-migration.mjs` (`banco.md:56-86`).
- Aceite (SELECT): o catálogo segue com 0 ocorrências de "bitrix"; `contacts` tem 0 linhas com "bitrix"; `cron.job` sem Bitrix; `list_edge_functions` mostra o estado escolhido em D5.

### Onda 3 — Segredos e variáveis (só você; depois da Onda 1 em produção)
- **Segredos das edges** (`tnnnlkbymytvtqngbbqh`):
  - Remover `BITRIX_WEBHOOK_URL` (`supabase secrets unset BITRIX_WEBHOOK_URL` ou pelo painel). Se ele existe hoje: NÃO VERIFICADO.
  - `SIP_SERVER`, `SIP_USER` e `SIP_WS_PORT`: se apontarem para o Bitrix (NÃO VERIFICADO), trocar pela nova central (D1 = a) ou remover (D1 = b).
  - `SIP_PASSWORD` já não existe (`function_logs` de 26 e 27/11).
- Cofre do banco: nada a fazer (15 segredos, nenhum de Bitrix ou SIP).
- Vercel: conferir `VITE_BITRIX_*` e `BITRIX_*` (NÃO VERIFICADO). Se `VITE_BITRIX_WEBHOOK_URL` tiver existido, o token ficou público no site e precisa ser rotacionado.
- Segredos do GitHub Actions: conferir `BITRIX_*` (NÃO VERIFICADO).
- N8N (V JUCA): apagar o workflow inativo "Zapp Webb — Alerta Crítico Externo (Bitrix24)". As credenciais de Bitrix do N8N só saem depois de D6.
- Rotação: revogar o webhook de entrada no portal Bitrix24, porque o token vai na própria URL. Fazer isso **só depois de confirmar** que o CRM e o N8N não usam o mesmo webhook (NÃO VERIFICADO). Se o contrato do Bitrix acabar antes, o token morre junto.
- Aceite: a lista de nomes de segredos das edges sem `BITRIX_*`; as variáveis da Vercel sem Bitrix; o N8N sem o workflow; o próximo deploy de edge verde; nenhum 5xx novo em `get-sip-password`.

## 5. Riscos e o que NÃO pode ser removido junto

**Riscos**
1. O deploy de todas as edges fica vermelho se as pastas saírem sem a lista de órfãs (`manifest-lib.mjs:303-318`). As outras edges chegam a ser publicadas, mas a atestação e o smoke falham.
2. Tirar o bloco do `config.toml` muda de lugar as âncoras do `ESTADO.md` de outras 3 edges (ai-usage-outbox-drain, get-call-recording, invite-user). Se não forem corrigidas no mesmo PR, a guarda fica vermelha.
3. O teste Deno da `get-sip-password` fixa o servidor do Bitrix (`index.test.ts:20`) e roda no job obrigatório `edge-contracts`.
4. O telefone real da empresa pode estar na central do Bitrix (NÃO VERIFICADO). Cancelar sem confirmar pode deixar a equipe de vendas sem ligar.
5. O webhook pode ser compartilhado com o CRM ou o N8N (NÃO VERIFICADO). Revogar o token cedo demais quebra esses fluxos.
6. Os valores de `BITRIX_WEBHOOK_URL` e `SIP_SERVER` são NÃO VERIFICADO (segredos, não lidos). Os logs cobrem só janelas amostradas entre 10/11 e 28/11; antes disso, também NÃO VERIFICADO.
7. Desde cerca das 14h de 28/11 há respostas 401 em várias edges (por exemplo, 41 em `external-db-proxy`), sem relação com o Bitrix. Não confundir com efeito da remoção.
8. Quem for substituir o Bitrix pelo webhook de conversão do Talk X e não mandar `source` recebe 422 (`talkx-link/index.ts:281`).

**NÃO remover junto**
- Colunas de `public.calls`:
  - `provider_call_id` e `talk_seconds` são preenchidas pelo próprio motor SIP (`CallEngine.ts:258-273,393`);
  - `recording_url` e `recording_status` servem ao próximo provedor.
- `public.voip_profile_credentials` e as RPCs `get_/set_voip_profile_credentials`: dá para reaproveitar com outra central.
- Edge `get-sip-password`, `src/lib/calls/sipProvisioning.ts`, `useSipClient`, `CallSessionProvider`, edge `get-call-recording`, `useCallRecording` e `RecordingPlayer`: são código SIP genérico. No máximo esconder (Onda 0-T).
- A origem `'deal'` em `talkx_conversions_source_check` e em `record_talkx_conversion`, e a ação `convert` do `talkx-link`: é a porta para qualquer CRM futuro.
- `sales_deals`, `deal_activities` e os `deal_id` da jornada: são o funil interno, não o Bitrix (`types.ts:4111-4115`).
- Os tipos `bitrix_*` em `contact360.ts` e `externalDB.ts`: espelham colunas que ainda existem no CRM externo, e tirá-los obriga a editar 3 fixtures sem ganho nenhum.
- Migrations já aplicadas (`20261009031958`, `20260926800000`, `20261103201500`).
- `docs/reconciliation/**`: 36 arquivos congelados por hash (`validate_package.py:211-215`).
- `inventario/estado/**` e `docs/contexto/**`: são gerados por automação.
- `analise-prs/**` (histórico).
- `scripts/edge-deploy/fixtures/deploy-log-all-36583351162.txt` e `unchanged-from-log.unit.mjs:34`.
- A entrada X039 em `etapas.json` (marcar como cancelada, não apagar).
- Os 7 cenários VoIP de `HOMOLOGACAO.md`.
- O contrato 503 `SIP_NOT_CONFIGURED` que o E2E espera.
- Ligações de WhatsApp (Evolution): não passam pelo Bitrix.
- Dados e edges do CRM externo: para nós, só leitura.

## 6. Correções obrigatórias (crítico de completude)

O crítico de completude encontrou 9 lacunas concretas. Duas quebram coisas de verdade: o deploy de **todas** as edges depois do merge da Onda 1 e o `deno check` da `get-sip-password`. Não editei nada no repositório. Banco e CRM: só SELECT. HEAD local = 003ce73f.

### A. Travas que quebram e o plano não lista

**1. ALTA — o deploy de todas as edges trava depois do merge da Onda 1 (o CI do PR fica verde).**
- `scripts/edge-deploy/manifest.unit.mjs:255-274` fixa a `orphan_allowlist` exatamente em `['sicoob-bridge','sicoob-bridge-reply']`. O comentário diz: "mudar quem é órfão tem de ser decisão consciente".
- Esse teste não roda no PR: `ci.yml` só roda `scripts/ci/*.unit.mjs`, e no `automation.config.json:8843-8848` ele está como `manual`.
- Ele roda no `deploy-functions.yml:228` (`node --test scripts/edge-deploy/*.unit.mjs`), antes de publicar.
- Resultado: acrescentar `bitrix-api` e `sync-call-records` à lista, como manda a Onda 1, derruba o deploy de toda edge da `main` (WhatsApp e Talk X inclusive).
- Correção: atualizar a asserção no mesmo PR e pôr `node --test scripts/edge-deploy/*.unit.mjs` no "verde localmente" da Onda 1. Se D5 = apagar, o PR da Onda 2 volta a lista e o teste ao par original.

**2. ALTA — a edição da `get-sip-password` na Onda 1 não compila e não mantém o contrato.**
- O tipo de retorno é `{ server: string; user: string; ... }` (`get-sip-password/index.ts:10`). Tirar o default das linhas 13-14 deixa `getEnv()` com `string | undefined`, o que é erro de tipo no `deno check` do job obrigatório `edge-contracts` (`ci.yml:268`).
- A afirmação "sem SIP_SERVER responde o mesmo 503 SIP_NOT_CONFIGURED" é falsa. O 503 só sai quando falta `SIP_PASSWORD` (`index.ts:74-78`).
- Com `SIP_PASSWORD` configurado e `SIP_SERVER` ausente (cenário D1 = a), a edge devolve 200 com `server: undefined`. O front cai no erro genérico, fora da trava de 30 min (`src/lib/calls/sipProvisioning.ts:101-107`), e o usuário vê erro a cada login.
- Correção: na mesma PR, 503 `SIP_NOT_CONFIGURED` também para `!server || !user`, mudar o tipo de retorno e acrescentar o teste desse caso.

**3. NÃO VERIFICADO — código morto depois do `return 410` da Onda 0.**
- "Resto do arquivo não muda" deixa código inalcançável em `bitrix-api/index.ts:92+` e `sync-call-records/index.ts:145+`. O `public-api`, usado como modelo, não tem código depois do return.
- O ESLint aplica `js.configs.recommended` + `tseslint` a `supabase/functions/**` (`eslint.config.js:22`). Pelo que sei, o `tseslint` desliga `no-unreachable`, e o TS 7027 não é erro por padrão.
- Motivo de não verificar: não há `node_modules` nem `deno` nesta máquina.

### B. Uma onda quebra outra

**4. A Onda 0-T anula o aceite da Onda 1.**
- O aceite da 0-T é "login sem chamada a `get-sip-password`".
- O aceite da Onda 1 é "`get-sip-password` segue respondendo 503 nos logs".
- Se a 0-T entrar antes, não haverá log nenhum para conferir. A Onda 1 precisa de outra prova: request real com JWT de teste ou o teste Deno.

**5. As edges órfãs ficam sem prova automática do 410.**
- O smoke só percorre `manifest.functions` (`smoke-functions.mjs:171`). Depois da Onda 1, nada testa o "seguem no ar respondendo 410"; o critério não diz como provar.
- Se a Onda 0 incluir `['sync-call-records', 410]` em `DISABLED_FUNCTIONS` (`smoke-functions.mjs:26`), a Onda 1 precisa tirar a entrada, que vira configuração morta. Hoje não está listado.

### C. Afirmações do plano que a evidência contradiz

**6. "O feed do CRM parou em fev/2026" não confere.**
- No CRM `pgxfvjmuubtbowutlide`, `sync_log` tem 1.545 linhas e a última é de 2026-03-09.
- 98 empresas têm `bitrix_updated_at = 2026-10-10`, com `updated_at` entre 10 e 15/10/2026.
- Ou seja, algo escreveu dado do Bitrix (ou marcado como Bitrix) em outubro. Origem: NÃO VERIFICADO (talvez uma das 4 edges do CRM ou o N8N). Isso precisa ser esclarecido na D6 antes de chamar o dado de "congelado".

**7. "Marcar X039 como cancelado" não tem onde ser registrado.**
- `etapas.json` não tem campo de estado (campos: camada, ddl, edge, exige, fase, fecha, id, integra, tela, titulo).
- O placar lê o estado de `docs/reconciliation/tasks/P046.json`, que está congelado por hash (`ARTIFACT_MANIFEST.json` com 759 arquivos; `validate_package.py:211-216`). Lá a X039 está `NOT_IMPLEMENTED`.
- `STATUS_VALIDOS` não tem nenhum estado de cancelamento (`v4-status.mjs:42-51`).
- Consequência: a X039, e o que depende dela (X040, X041, X100, X107), fica pendente no placar para sempre. Isso precisa de uma decisão do dono (ver item 9).

### D. Decisões de negócio que faltam

**8. Carteira de vendedores do Multiplix.**
- O escopo "meus clientes" do Multiplix (`customers_own`) filtra pela carteira do CRM: o e-mail do vendedor é assinado e mandado ao Singu (`multiplix-audience/index.ts:436-453`; o mesmo em `multiplix-dispatch/actions/audience.ts:476-487`).
- No CRM, 35.122 dos 48.623 `customers` têm `vendedor_id`. Há também 9 `profiles.bitrix_user_id`.
- O plano (2b) só cita o inbox. Falta decidir quem mantém a carteira e o cadastro de empresas quando o Bitrix sair. Se a carteira vem do Bitrix: NÃO VERIFICADO.

**9. Placar do Talk X.** Três saídas para o dono escolher:
- aceitar que o placar nunca chega a 200/200;
- criar um registro de reconciliação novo, fora do pacote congelado;
- mudar o `v4-status.mjs` para aceitar um estado de cancelamento.

### E. Arquivos com Bitrix que nenhuma onda cobre (sem trava de CI; o texto fica falso)

- `docs/COMPLETE_SYSTEM_FEATURES.md:864` (o plano só cobre 628, 787, 862 e 1041).
- `docs/CAPACIDADES.md:21`: é outro arquivo, diferente de `docs/telefonia/CAPACIDADES.md`.
- `docs/plans/PLANO_TELEFONIA_FINALIZACAO_100_ETAPAS_2026-09-29.md:21,43,147,197`: cópia diferente da que fica em `docs/design/`.
- `docs/design/TELEFONIA_STATUS.md:16,49,252,320-321,331`.
- `docs/talkx/v4/etapas/F02:40-41`, `F05:25-26`, `F10:15-16`, `F12:15-16`, `F13:15-16`, `F15:15-16`: citam `bitrix-api/index.ts:137-175`. `v4/etapas/` fica fora do `check-talkx-docs.unit.mjs:28`, por isso não trava.
- `docs/talkx/v4/inventario/G_telas_14_15_16.md:33,240,253-260`.
- `docs/pendencias/_linha-de-base.md:56` e `docs/pendencias/stripe-e-google-sheets-no-hub-l36.md:17`.
- `docs/EVOLUTION_API_REFERENCE.md:1122-1124`, `docs/SLA-ESCALATION-CRON.md:267`, `docs/runbooks/bloqueio-meta.md:13`, `docs/multiplix/PERMISSOES.md:35`.
- `.claude/commands/merge-prs.md:30`: a regra "CRM/Bitrix" fica obsoleta.
- `supabase/functions/talkx-link/index.ts:197-200`: o comentário "coexistência com Bitrix/site" justifica a assinatura legada.
- Novos valores das âncoras do `ESTADO.md` quando o bloco de 5 linhas (78-82) sair do `config.toml`: 103 → 98, 84 → 79, 96 → 91.

### F. Itens NÃO VERIFICADO do plano

- **Dá para fechar:** os segredos do GitHub Actions têm 19 nomes e nenhum `BITRIX_*`. Esse item sai da Onda 3.
- **Continua aberto: variáveis da Vercel.** O conector desta sessão lista 0 projetos no team `juca1`. E a lista de remoção de `scripts/ci/vercel-env-cleanup.mjs` não tem Bitrix: um `VITE_BITRIX_*`, se existir, não seria limpo por ela.
- **Conferido no banco oficial, sem lacuna:**
  - "Bitrix" não aparece em nenhum objeto: colunas, funções, cron (30 jobs), cofre (15 segredos), comentários, views, policies, enums e ledger de migrations.
  - `voip_profile_credentials` está vazia.
  - Em `calls`: 12 ligações VoIP e 12 de WhatsApp; nenhuma com Bitrix em `notes` ou `recording_url`.
  - `attribution_window_days` não tem nenhum leitor no código.
  - O 422 do webhook de conversão está confirmado: o default `'webhook'` não está na lista aceita por `record_talkx_conversion` nem pelo `talkx_conversions_source_check`.
  - Em produção há só 2 edges ligadas ao Bitrix: `bitrix-api` (v644) e `sync-call-records` (v274).

### G. Fechado pela sessão principal (Management API, só leitura, 28/11)

- **Segredos das edges de `tnnnlkbymytvtqngbbqh`:** são 39 nomes; **nenhum é `BITRIX_*` e nenhum é `SIP_*`**. Isso tem duas consequências:
  - a `bitrix-api` responde 400 a qualquer chamada real, ou seja, a integração já está morta em produção;
  - a `get-sip-password` usa os valores padrão do Bitrix (`index.ts:13-15`) e, sem `SIP_PASSWORD`, sempre devolve 503.
- **Efeito na Onda 3:** a remoção de `BITRIX_WEBHOOK_URL` e `SIP_*` das edges não tem trabalho. Na Vercel, a conferência de `VITE_BITRIX_*` segue NÃO VERIFICADA, porque o conector não lista o projeto.
- **Auditoria geral da mesma data:** `docs/audits/AUDITORIA_TECNICA_20_DIMENSOES_2026-11-28.md`.

---

## 7. Estado da execução — conferido em 23/12/2026

Conferência direta na `main` (`origin/main`), arquivo por arquivo. Nenhuma linha abaixo é repetição do plano: é o que existe hoje no repositório.

| Item | Estado | Evidência |
|---|---|---|
| Onda 0 — card Integrações, 410 nas edges, manifest | **feito** | #4320 e #4349 |
| Onda 1 — telas, hooks, edges, docs | **feito** | `BitrixIntegrationView.tsx`, `useBitrixApi.ts`, `supabase/functions/bitrix-api/` e `sync-call-records/` não existem mais |
| D2 — player e `get-call-recording` mantidos | **feito** | `src/hooks/calls/useCallRecording.ts:5` registra a decisão no código |
| D3 — webhook de conversão aceita venda de sistema externo | **feito** | `talkx-link/index.ts:26` — sem `source`, assume `deal` |
| D5 — edges publicadas como órfãs respondendo 410 | **feito** | `supabase/deployment-manifest.json:15` lista `bitrix-api` e `sync-call-records` em `orphan_allowlist` |
| Telefonia sem servidor Bitrix | **feito** | `get-sip-password/index.ts:5-7` — `SIP_SERVER`/`SIP_USER` próprios, sem padrão do Bitrix |
| D4 — IDs `bitrix_contact_id`/`bitrix_company_id` no Contact 360 | **mantido por decisão** | `src/types/contact360.ts:77,98` e `src/types/externalDB.ts:25,50` — o plano manda manter como chave histórica |
| **D0 — telefone da empresa roda na central do Bitrix?** | **NÃO VERIFICADO** | não é código deste repositório; precisa ser confirmado na conta do Bitrix antes do corte do contrato |
| **D1 — telefonia dentro do Zapp: religar ou desligar?** | **em aberto (produto)** | o item `voip` continua visível (`src/services/navigation.service.ts:62`) e o login tenta provisionar SIP; sem `SIP_PASSWORD` isso gera 503 e toast para todo usuário |
| **D6 — CRM externo e N8N** | **fora deste repositório** | 4 edges de Bitrix no CRM externo e workflows no N8N; quem cuida deles desliga |

**O que resta neste repositório:** só a decisão D1. Enquanto ela não for tomada, o único efeito visível é o login tentando provisionar a linha SIP. Nada mais no Zapp depende do Bitrix24.
