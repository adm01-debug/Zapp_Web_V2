# TL-001 — E2E "wizard advances to step 2" vermelho

- **Estado**: ENTREGUE — IMPLEMENTADO (10/12/2026) — reverificado nesta sessão
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.21 3ª leva — cartões sem X/F correspondente

## Descrição e origem

E2E "wizard advances to step 2" vermelho.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.21 3ª leva — cartões sem X/F correspondente).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Verde na main
- **Existe hoje** (evidência da auditoria): e2e/talkx.spec.ts alterado em 09/10; e2e-logado na main não conclui
- **Falta**: Nada — reverificado em 10/12/2026 (resistiu a refutacao adversarial): e2e/talkx.spec.ts:213-280 — teste "wizard advances to step 2 (Mensagem) after filling step 1" existe e verifica step via URL (?step=2) e troca de corpo (StepMessage), não só o label do stepper. Workflow "E2E logado" (que roda talkx.spec.ts nos projects firefox-talkx/webkit-talkx…
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

CI

## Critério de aceite

- Verde na main
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026
Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (10/12/2026) — reverificado nesta sessão
<!-- origem 4062 --> - **Falta**: Nada — reverificado em 10/12/2026 (resistiu a refutacao adversarial): e2e/talkx.spec.ts:213-280 — teste "wizard advances to step 2 (Mensagem) after filling step 1" existe e verifica step via URL (éstep=2) e troca de corpo (StepMessage), não só o label do stepper. Workflow "E2E logado" (que roda talkx.spec.ts nos projects firefox-talkx/webkit-talkx…
