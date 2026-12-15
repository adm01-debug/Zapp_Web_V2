# DASH-085 — Controle de entrega/acesso

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3490
  - A edge `send-scheduled-report` revalida o dono da config (`created_by` → `profiles.user_id` → `user_roles` admin/supervisor) a cada envio, pelo cron e pelo "Enviar agora". Sem dono, perfil ausente, erro ou sem papel → 403 `forbidden`, sem claim, sem ler dados e sem e-mail; no cron o ciclo é pulado (só `next_send_at`) para não travar o tick.
  - O "Enviar agora" distingue enviado, parcial (entregues/total), já enviado no ciclo e sem permissão; antes tudo virava "Relatório enviado".
  - Fora: guardar o estado do último envio na tabela (pede coluna nova, DDL — decisão do dono). Em 01/12/2026 havia 0 configs ativas em produção, então ninguém deixa de receber.
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Controle de entrega/acesso.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Estados de envio, revalidar permissão
- **Existe hoje** (evidência da auditoria): Edge distingue sent/partial/failed (send-scheduled-report/index.ts:186-266), mas inalcançável
- **Falta**: Ligar ao fluxo real
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

RLS/permissões, functions, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

DASH-083

## Critério de aceite

- Estados de envio, revalidar permissão
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3490) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3490
