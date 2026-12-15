# C-10 — Painéis CRM no detalhe do contato

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 5. Achados fora dos planos (varredura de código)

## Descrição e origem

Painéis CRM no detalhe do contato.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (5. Achados fora dos planos (varredura de código)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: CT-002 (área 04)
- **Existe hoje** (evidência da auditoria): ExternalContact360Panel.tsx, ContactIntelligencePanel.tsx sem importador; services/crm/singu-adapter.ts só em teste
- **Falta**: ~~decidir/ligar~~ — ambos os painéis citados como "sem importador" hoje têm consumidor real em ContactDetails.tsx: ContactIntelligencePanel (linha 145, SidebarSection "Inteligência comercial") e ExternalContact360Panel (linha 158+, SidebarSection "crm360"). Wiring feito nos PRs #3035/#3507, depois da auditoria de 12/10. `services/crm/singu-adapter.ts` (uso só em teste) não foi reconferido nesta rodada — se ainda relevante, acompanhar separadamente.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Dados do CRM Singu não aparecem onde planejado

## Dependências

flag crm.integration

## Critério de aceite

- CT-002 (área 04)
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
