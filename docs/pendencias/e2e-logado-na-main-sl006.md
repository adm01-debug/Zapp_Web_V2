# SL-006 — E2E logado na main

- **Estado**: ⚠️ REABERTO (02/12/2026) — era ✅ JÁ PRONTO em 28/11/2026
- **Prioridade**: P0
- **Anexo**: 07 · **Seção**: 3.6 Pendências do Dono (08/10) — itens da área

- **Regressão encontrada em 02/12/2026**: a suíte logada voltou a morrer. Último run verde na
  `main`: 29/11 10:33 UTC (`3a12cbb`). A partir de 30/11 **todos** os runs do grupo
  `authenticated` falham em `restore-versioned-routine-owners` com
  `[ownership] reason: sql-process-failed` — nenhum teste chega a rodar. Causa: a
  `20261127200000_pd79_outbound_post_started.sql` entrou na `main` em 29/11 21:54 BRT (#3433) e
  redefiniu `claim_outbound_message` e `mark_outbound_post_started` sem atualizar os SHA256
  cravados em `scripts/e2e-isolated/routine-ownership.mjs`. Corrigido na PR #3535. Este item só
  volta a ser "pronto" com um run verde do `e2e-logado.yml` na `main` depois daquele merge.

- **Atualização 12/12/2026**: o `restore-versioned-routine-owners` não é mais o bloqueio — 9 dos
  12 runs da `main` em 11–12/12 ficaram verdes. As 3 vermelhas (48941148835, 48909664603,
  48898447704) caíram no `apt-get update` com 403 do `packages.microsoft.com`, antes de qualquer
  teste. Correção na **PR #3867**. A suíte agora roda; falta apenas a sequência de 5 verdes que o
  critério de aceite exige.


- **Evidência (28/11/2026)**: o workflow `e2e-logado.yml` acumulou 6+ execuções `success` seguidas na `main` entre 26 e 28/11.

## Descrição e origem

E2E logado na main.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.6 Pendências do Dono (08/10) — itens da área).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Login real até o envio
- **Existe hoje** (evidência da auditoria): ver E09
- **Falta**: ver E09
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

ver E09

## Dependências

Nenhuma registrada.

## Critério de aceite

- Login real até o envio
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
