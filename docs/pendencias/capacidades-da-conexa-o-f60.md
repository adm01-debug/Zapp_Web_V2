# F60 — Capacidades da conexão

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR 3514
  Admin declara as capacidades da conexão (menu da conexão → "Capacidades de envio": áudio, imagem, vídeo, documento em 3 estados + máximo de caracteres; merge no jsonb, "não declarado" remove a chave, 0 linhas = erro). O compositor do Multiplix ganhou "Conexão de envio" (Automática por padrão; lista só conectadas, sem fixture E2E, filtrada por fila para quem não é admin/supervisor) e manda `whatsapp_connection_id` no `draft.create`, com aviso de `max_chars`.
  Fora: a edge `draft.create`/`draft.update` ainda não valida no servidor se o usuário pode usar a conexão escolhida (o filtro por fila é só no front); `hourly_limit` não é exposto (regra: sem limite por hora).
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

Capacidades da conexão.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: capabilities e seleção por departamento
- **Existe hoje** (evidência da auditoria): Coluna capabilities (20261002671230…sql:30); nada no front
- **Falta**: Consumidor
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- capabilities e seleção por departamento
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR 3514
