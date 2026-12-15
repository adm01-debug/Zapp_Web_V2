# CT-040 — Contato sem vínculo Singu

- **Estado**: ENTREGUE (12/12/2026)
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)

## Descrição e origem

Contato sem vínculo Singu.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Ficha do módulo com estado “sem vínculo Singu”
- **Existe hoje**: a aba `singu` do painel (`ContactDetailPanel.tsx:208` `TAB_ORDER`, `:213` rótulo “Perfil Singu”, `:221` ícone) tem os três estados explícitos: `singu-desligado` (:334), `singu-erro` (:345) e `singu-nao-encontrado` (:356), além de `singu-loading` (:323, `data-testid`) e do perfil carregado via `sidebar.data?.singu_profile` (:319).
- **Marcador de origem**: `singuOrigem` (:85, `:638`) indica que o contato veio do Singu.
- **Verificação byte-a-byte**: feita em 12/12/2026 — contato sem vínculo vê estado honesto em vez de aba vazia; nada pendente.

## Camadas afetadas

integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Explicar e oferecer vínculo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

- **12/12/2026** — Fechado ENTREGUE com verificação byte-a-byte no código de `origin/main`.

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- **Estado**: PARCIAL  <!-- main -->
- **Planejado**: Explicar e oferecer vínculo  <!-- main -->
- **Existe hoje** (evidência da auditoria): Estado "não vinculado" + "Buscar no CRM" no sidebar do inbox  <!-- main -->
- **Falta**: Ficha do módulo  <!-- main -->
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).  <!-- main -->

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: PARCIAL
<!-- origem 3942 --> - **Planejado**: Explicar e oferecer vínculo
<!-- origem 3942 --> - **Existe hoje** (evidência da auditoria): Estado "não vinculado" + "Buscar no CRM" no sidebar do inbox
<!-- origem 3942 --> - **Falta**: Ficha do módulo
<!-- origem 3942 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3970 --> - **Em andamento**: PR #3899 (trata deste item; conferir o estado antes de refazer)
