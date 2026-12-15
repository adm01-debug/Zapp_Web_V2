# SL-159 — Notificar falha da main por WhatsApp

- **Estado**: PARCIAL (reverificado em 15/12/2026)
- **Prioridade**: P1
- **Anexo**: 07 · **Seção**: 3.6 Pendências do Dono (08/10) — itens da área

## Descrição e origem

Notificar falha da main por WhatsApp.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.6 Pendências do Dono (08/10) — itens da área).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: N8N + Evolution
- **Existe hoje** (evidência da auditoria): nada
- **Falta**: — (canais de aviso em `main`; parte WhatsApp pendente — ver "Conferência de 15/12/2026")
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Conferência de 15/12/2026

- **Estado**: `PARCIAL` — a notificação de falha da `main` **existe**, mas pelo mecanismo que o
  repositório escolheu (issue no GitHub), não por WhatsApp via N8N + Evolution como o card
  planejava.
- `.github/workflows/notifica-falha-main.yml` — `on: workflow_run` com `branches: [main]`,
  `types: [completed]` para 8 workflows críticos (CI/CD Pipeline, Deploy Edge Functions,
  DB Migrate, DB Live Guard, types-sync, E2E logado, DB Guard offline, Front release targets);
  job `🔔 Notificar falha` só roda `if: conclusion == 'failure'` e, via `actions/github-script`,
  abre ou atualiza **issue** com label `falha-main` (`permissions: issues: write`).
- Prova de execução real: o run "Notifica falha na main" aparece no histórico do repo em
  15/12/2026 00:54Z com conclusão `skipped` (a `main` não estava falhando naquele momento) —
  o gatilho está montado e disparando.
- **O que continua faltando**: envio por WhatsApp (Evolution) ou para o N8N. Não foi feito
  aqui porque é `.github/workflows/**` + segredo novo → **regra 8** (exige `APROVADO` do dono).

## Camadas afetadas

integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

dono

## Critério de aceite

- N8N + Evolution
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).