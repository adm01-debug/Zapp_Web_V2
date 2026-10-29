# Relatório de PRs — adm01-debug/Zapp_Web_V2

**Data da análise original:** 2026-10-26  
**Retomada:** 2026-10-29  
**main SHA auditado (original):** `2d97c44cfe7f2fa8a3ca572f8f5689118328e858`  
**main SHA atual:** `a1b27118dadf6156e6460708270650551fb25124` (após PR #2350)  
**Total de PRs analisadas:** 187 (174 originais + 13 novas #2277–#2352)  
**Total de dossiês criados:** 187

---

## Resumo Executivo

| Veredito | Qtd | Notas |
|---|---|---|
| `BLOQUEADO_CI` | 30 | CI Gate falha; branch não está behind |
| `BLOQUEADO_CI_E_BEHIND` | 96 | CI Gate falha + branch behind main |
| `BLOQUEADO_CONFLITO` | 2 | conflito de merge real (#2277, #2284) |
| `AGUARDANDO_CI` | 3 | CI rodando após auto-update de 22:31Z (#2305, #2347, #2352) |
| `DECISAO_HUMANA` | 9 | DDL/migrations, edge functions, workflows — não mergear sem o Joaquim |
| `COMPLETAR` | 1 | PR incompleta (#2230) |
| `DRAFT_SKIP` | 40 | drafts não analisados |
| `JÁ_MERGEADA` | 5 | mergeadas durante análise |
| `NÃO_EXISTE` | 1 | stub não encontrada |
| **TOTAL** | **187** | |

---

## 1. Merges Realizados nesta Sessão

| PR | Título | Merge SHA | Quando | Quem |
|---|---|---|---|---|
| #2248 | fix(tests): desbloqueia CI Gate — 136 arquivos falhando → 1 restante | — | 2026-10-27 | sessão anterior |
| #2350 | fix(test): mocks ausentes em TalkXView.ajuda-teclado.test — desbloqueia CI Gate | `a1b27118dadf6156e6460708270650551fb25124` | 2026-10-29T22:27Z | outra sessão |

**Merges pendentes (AGUARDANDO_CI — CI em fila desde 22:31Z):**

| PR | Título | head SHA | Estado |
|---|---|---|---|
| #2347 | test: integra dia/2026-10-23 na main (mocks framer-motion p/ Vitest 4) | `0562f0d` | `blocked` — CI em fila |
| #2352 | test(talk-me): corrige escopo da asserção de conversa | `6fc2def` | `blocked` — CI em fila |
| #2305 | docs(mapa): registra segundo mês medido do Search Box (out/2026) | `4c2dbaa` | `blocked` — CI em fila |

---

## 2. Bloqueio Sistêmico — RESOLVIDO

- **Causa:** 136 arquivos de teste falhando em `main@2d97c44` desde 2026-10-24T18:43Z
- **Solução:** PR #2248 (mergeada 2026-10-27) + PR #2350 (mergeada 2026-10-29T22:27Z SHA `a1b27118`)
- **Restante:** `src/__tests__/rlsSchemaGuard.test.ts` — 1 falha tolerada pelo CI Gate

---

## 3. PRs com Pendências Não-CI

### 3a. DECISAO_HUMANA (9 PRs — não mergear sem o Joaquim)

| PR | Título | Motivo |
|---|---|---|
| #1997 | feat: CV-010-020 Fase 2 RADAR copilot | migrations + feature flag |
| #1998 | feat: CV-021-030 Motor copilot-live | worker incremental |
| #2000 | feat: RADAR Fase 4 Inteligência B.R.I.N.D.E | CV-031-040 |
| #2078 | ci(F3): baseline strict=false — opção A sem fila serial | .github/workflows |
| #2238 | feat(message-delivery) | possível DDL ou mudança de behavior |
| #2295 | ci: alterações em workflows | .github/workflows |
| #2298 | ci: alterações em 11 workflows | .github/workflows |
| + 2 extras | (embutidos em BLOQUEADO_CI) | DDL ou edge function nova |

### 3b. COMPLETAR (1 PR)

| PR | Título | O que falta |
|---|---|---|
| #2230 | deleta useTalkXSuppression.ts | TalkXSuppression.tsx:32 ainda importa 8 símbolos do módulo deletado — fix já incluído na PR #2248 (mergeada) |

### 3c. BLOQUEADO_CONFLITO (2 PRs)

| PR | Título | Conflito |
|---|---|---|
| #2277 | fix(talkx): corrige contagem de recipients | merge conflict com main |
| #2284 | analise-prs: superseded | branch conflitante com analysis branch |

---

## 4. Impacto Esperado dos 3 Merges Pendentes

Quando #2347, #2352 e #2305 forem mergeados:
- Main avança 3 SHAs → `auto-update-pr-branch.yml` atualiza os ~124 PRs BLOQUEADOS_CI
- Novos runs de CI (~6 min) → PRs que estavam bloqueadas só por CI sistêmico podem passar
- **NÃO** desbloqueará as 9 DECISAO_HUMANA nem as 2 BLOQUEADO_CONFLITO

---

## 5. Baseline CI (main@a1b27118)

- **Unit Tests:** 1 falha conhecida (`src/__tests__/rlsSchemaGuard.test.ts`) — tolerada pelo CI Gate
- **TypeCheck:** 21 erros pré-existentes em main (não adicionados pelos PRs)
- **Lint:** limpo
- **Build:** ok
- **Contrato DB offline:** ok
- **E2E:** ok

Fonte: dossier PR-2350 + PR-2248 + análise de 187 PRs por evidência de diff.

---

## 6. Distribuição por Cluster Funcional (PRs não-draft)

- **Talk X (TalkX):** ~25 PRs — maioria BLOQUEADO_CI_E_BEHIND
- **CI/Infra/Workflows:** ~12 PRs — 9 DECISAO_HUMANA, resto BLOQUEADO
- **Testes/Mocks:** ~18 PRs — 2 AGUARDANDO_CI, resto BLOQUEADO
- **Front/UX:** ~30 PRs — todas BLOQUEADO
- **DB/Migrations:** ~8 PRs — maioria DECISAO_HUMANA
- **Docs/Monitoramento:** ~3 PRs — 1 AGUARDANDO_CI, resto BLOQUEADO
- **Dependabot/Deps:** ~4 PRs — BLOQUEADO
- **Outros:** restante

---

*Atualizado em 2026-10-29T22:45Z. Evidências: `analise-prs/dossies/PR-*.md`, `analise-prs/prs.json`.*
