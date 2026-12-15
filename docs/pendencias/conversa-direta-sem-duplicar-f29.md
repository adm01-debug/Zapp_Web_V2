# F29 — Conversa direta sem duplicar

- **Estado**: ENTREGUE — IMPLEMENTADO (10/12/2026) — reverificado nesta sessão
- **Prioridade**: P2
- **Anexo**: 03 · **Seção**: 3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação

## Descrição e origem

Conversa direta sem duplicar.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.4 Team Chat — plano F (F01–F100), com equivalência TC e achados da reconciliação).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Par ordenado + ON CONFLICT
- **Existe hoje** (evidência da auditoria): find_or_create_direct_conversation insere sem par (20261003272707:607-610); corrida possível
- **Falta**: Nada — reverificado em 10/12/2026 (resistiu a refutacao adversarial): DB oficial (tnnnlkbymytvtqngbbqh), pg_get_functiondef(public.find_or_create_direct_conversation) ao vivo = grava par ordenado direct_member_a/b + "INSERT ... ON CONFLICT (direct_member_a, direct_member_b) WHERE type='direct' DO NOTHING"; índice único…
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Duas conversas diretas com a mesma pessoa

## Dependências

Nenhuma registrada.

## Critério de aceite

- Par ordenado + ON CONFLICT
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (10/12/2026) — reverificado nesta sessão
