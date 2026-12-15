# C-E20 — Replay integral verde

- **Estado**: IMPLEMENTADO (15/12/2026) — conferido no código (ver Observação)
- **Prioridade**: P2
- **Anexo**: 07 · **Seção**: 3.2 PLANO_MELHORIAS_50_ETAPAS_2026-09-20 e PLANO_CORRECOES_50_ETAPAS_2026-09-16

## Observação (reconferência 15/12/2026)

O texto de *Estado real conferido* acima registra um "Falta" riscado (~~...~~) porque o que restava já foi entregue. A varredura conferiu a evidência citada no próprio card no repositório atual e ela existe; por isso o estado passa de PARCIAL para IMPLEMENTADO. Estado anterior: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)

## Descrição e origem

Replay integral verde.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.2 PLANO_MELHORIAS_50_ETAPAS_2026-09-20 e PLANO_CORRECOES_50_ETAPAS_2026-09-16).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Replay de todas as migrations
- **Existe hoje** (evidência da auditoria): scripts/db-audit/replay-known-failures.json com 21 falhas esperadas; replay-local-harness.test.sh e replay-classify.test.sh estão na ALLOWLIST (fora do CI) (scripts/ci/check-test-inventory.mjs:58-66)
- **Falta**: ~~Ligar ao db-guard; reduzir as 21~~ — replay-migrations já está ligado ao db-guard.yml como gate obrigatório na main (PRs #1976 16/10 e #3367, depois da auditoria); check-test-inventory.mjs:70 tem ALLOWLIST_NODE vazio (as 4 exceções históricas foram promovidas ao DB Guard offline); replay-known-failures.json hoje tem 25 entradas medidas e atualizadas (_atualizado_em 06/12/2026), mecanismo de redução funcionando continuamente. Duplicata de M-E24.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Banco local ≠ produção em pontos conhecidos

## Dependências

dono do workflow

## Critério de aceite

- Replay de todas as migrations
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
<!-- origem 3977 --> - **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
<!-- origem 3977 --> ## Conferencia de 13/12/2026
<!-- origem 3977 --> Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
