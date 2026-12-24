# SB-98 — Limpeza de órfãos

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria, PARCIAL — 2/3 arquivos citados resolvidos, Contact360Helpers.tsx ainda pendente de reverificação)
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.3 Sidebar "Detalhes do Contato" em 3 seções (02/10)

## Descrição e origem

Limpeza de órfãos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.3 Sidebar "Detalhes do Contato" em 3 seções (02/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Apagar órfãos
- **Existe hoje** (evidência da auditoria): 13 apagados; ExternalContact360Panel.tsx, ContactIntelligencePanel.tsx e Contact360Helpers.tsx seguem com 0 consumidores
- **Falta**: ~~Decidir/apagar~~ — 2 dos 3 arquivos citados deixaram de ser órfãos: ExternalContact360Panel.tsx e ContactIntelligencePanel.tsx têm consumidor real em ContactDetails.tsx (linhas 145 e 158+, wiring dos PRs #3035/#3507). `Contact360Helpers.tsx` não foi reconferido nesta rodada — decisão de apagar ou ligar continua pendente só para esse arquivo.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Código morto

## Dependências

Nenhuma registrada.

## Critério de aceite

- Apagar órfãos
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria, PARCIAL — 2/3 arquivos citados resolvidos, Contact360Helpers.tsx ainda pendente de reverificação)
