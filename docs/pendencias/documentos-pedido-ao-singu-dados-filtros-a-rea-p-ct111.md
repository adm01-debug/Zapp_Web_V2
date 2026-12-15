# CT-111 â€” Documentos "Pedido ao Singu" (dados/filtros; Ã¡rea provisÃ³ria)

- **Estado**: BLOQUEADO (12/12/2026 — decisão do dono)
- **Estado**: ENTREGUE (13/12/2026) — pedido formal escrito; execução no Singu pendente (bloqueada por decisão do dono em 12/12/2026)
- **Prioridade**: P1
- **Anexo**: 04 Â· **SeÃ§Ã£o**: 3.2 Plano Contatos por jornada â€” CT-001 a CT-130 (08/10)

## DescriÃ§Ã£o e origem

Documentos "Pedido ao Singu" (dados/filtros; Ã¡rea provisÃ³ria).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada â€” CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃƒO IMPLEMENTADO.
- **Planejado**: Pedido formal ao Singu
- **Existe hoje** (evidÃªncia da auditoria): sÃ³ citado no prÃ³prio plano
- **Falta**: Escrever
- **VerificaÃ§Ã£o byte-a-byte**: conferÃªncia no cÃ³digo e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressÃ£o Â§7).

## Camadas afetadas

banco, integraÃ§Ãµes, UI

## Regras de negÃ³cio aplicÃ¡veis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item especÃ­fico na Fase 2.

## Raio de impacto

Singu nÃ£o sabe o que entregar â†’ todo o bloco fica com nulos

## DependÃªncias

Nenhuma registrada.

## CritÃ©rio de aceite

- Pedido formal ao Singu
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Reverificação 12/12/2026
O item é documental: o pedido formal ao fornecedor Singu com os dados e filtros de que precisamos. Não há código a escrever. O material técnico que alimenta o pedido já existe em `docs/multiplix/ARQUITETURA.md`, `docs/multiplix/PERMISSOES.md`, `docs/multiplix/COMPONENTES.md` e `docs/handoffs/HANDOFF_MULTIPLIX_2026-10-08.md`.
**Falta**: o dono definir o interlocutor na Singu e o escopo comercial do pedido — engenharia não decide o que pedir a um fornecedor.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: NÃO IMPLEMENTADO
<!-- origem 3970 --> - **Em andamento**: PR #3955 (trata deste item; conferir o estado antes de refazer)
- IntegraÃ§Ã£o de ponta a ponta (banco â†’ functions â†’ UI â†’ permissÃµes), sem regressÃ£o e sem perder dado (protocolo Â§5).
<!-- origem 3963 --> # CT-111 — Documentos "Pedido ao Singu" (dados/filtros; área provisória)
<!-- origem 3963 --> - **Estado**: NÃO IMPLEMENTADO
<!-- origem 3963 --> - **Anexo**: 04 · **Seção**: 3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)
<!-- origem 3963 --> ## Descrição e origem
<!-- origem 3963 --> Documentos "Pedido ao Singu" (dados/filtros; área provisória).
<!-- origem 3963 --> > Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)).
<!-- origem 3963 --> - **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
<!-- origem 3963 --> - **Existe hoje** (evidência da auditoria): só citado no próprio plano
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3963 --> banco, integrações, UI
<!-- origem 3963 --> ## Regras de negócio aplicáveis
<!-- origem 3963 --> Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
<!-- origem 3963 --> Singu não sabe o que entregar → todo o bloco fica com nulos
<!-- origem 3963 --> ## Dependências
<!-- origem 3963 --> ## Critério de aceite
<!-- origem 3963 --> - Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
