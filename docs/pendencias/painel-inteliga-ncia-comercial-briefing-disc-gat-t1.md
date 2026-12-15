# T1 — Painel "Inteligência Comercial" (briefing, DISC, gatilhos, rapport, horários, churn)

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.3 Prompt Lovable — Painel de Inteligência Comercial

## Descrição e origem

Painel "Inteligência Comercial" (briefing, DISC, gatilhos, rapport, horários, churn).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.3 Prompt Lovable — Painel de Inteligência Comercial).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Accordion no ContactDetails, polido
- **Existe hoje** (evidência da auditoria): src/components/inbox/contact-details/ContactIntelligencePanel.tsx existe mas não é importado em lugar nenhum
- **Falta**: ~~Montar no painel do contato~~ — ContactIntelligencePanel já é importado e renderizado em ContactDetails.tsx:145 (SidebarSection "Inteligência comercial"), com hook real useContactIntelligence, estados loading/vazio e teste dedicado ContactIntelligencePanel.test.tsx. Wiring feito nos PRs #3035 (13/11) e #3507 (01/12), ambos depois da auditoria de 12/10.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Vendedor não vê DISC/rapport/melhores horários já pagos no CRM

## Dependências

Flag crm.integration

## Critério de aceite

- Accordion no ContactDetails, polido
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
