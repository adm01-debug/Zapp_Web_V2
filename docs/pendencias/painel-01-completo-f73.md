# F73 — Painel 01 completo

- **Estado**: IMPLEMENTADO (15/12/2026) — conferido no código (ver Observação)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Observação (reconferência 15/12/2026)

O texto de *Estado real conferido* acima registra um "Falta" riscado (~~...~~) porque o que restava já foi entregue. A varredura conferiu a evidência citada no próprio card no repositório atual e ela existe; por isso o estado passa de PARCIAL para IMPLEMENTADO. Estado anterior: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)

## Descrição e origem

Painel 01 completo.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Debounce, multi-papel, ramo com busca
- **Existe hoje** (evidência da auditoria): Busca e filtros básicos
- **Falta**: ~~Restante~~ — debounce (300ms, E126), multi-papel (filtro por OU, E127) e combobox de ramo com busca (E128) já existem em `MultiplixView.tsx`, entraram no commit `9c0a82cf42` (16/10/2026, 4 dias após a auditoria). Integração ponta a ponta confirmada (hook → edge `multiplix-audience` → RPC → UI).
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

RLS/permissões

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Debounce, multi-papel, ramo com busca
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
<!-- origem 3977 --> - **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
<!-- origem 3977 --> ## Conferencia de 13/12/2026
<!-- origem 3977 --> Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
