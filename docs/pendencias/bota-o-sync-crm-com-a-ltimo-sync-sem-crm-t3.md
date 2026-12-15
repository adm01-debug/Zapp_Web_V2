# T3 — Botão Sync CRM com "último sync"/"Sem CRM"

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 12/12/2026)
- **Prioridade**: P3
- **Anexo**: 02 · **Seção**: 3.3 Prompt Lovable — Painel de Inteligência Comercial

## Descrição e origem

Botão Sync CRM com "último sync"/"Sem CRM".

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.3 Prompt Lovable — Painel de Inteligência Comercial).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Toast com score, badge de último sync, estado "Sem CRM"
- **Existe hoje** (evidência da auditoria): Menu "Sincronizar CRM" com toast de score (ContactActionButtons.tsx:30-55); CRMSyncButton com lastSyncTime está órfão (CRMAutoSync.tsx:95-130); sem CRM o botão some
- **Falta**: ~~Usar o botão com badge; estado "Sem CRM"~~ — fechado 12/12/2026: o botão é usado (`ContactDetails.tsx:105`) com badge de último sync e estado "CRM não configurado"/"Contato não encontrado no CRM".
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Toast com score, badge de último sync, estado "Sem CRM"
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reverificação 12/12/2026

**IMPLEMENTADO** — `CRMSyncButton` (`src/components/inbox/CRMAutoSync.tsx`) é o botão com badge: estado "CRM não configurado" (dica `CRM não configurado`), estado "Contato não encontrado no CRM", ícone `CheckCircle2` quando o último resultado sincronizou, tooltip com "Sincronizado há X" (`formatDistanceToNow`) após o sync, toast com `new_relationship_score`, e fila (`result.queued`) tratada. Está montado no cabeçalho da conversa (`src/components/inbox/ContactDetails.tsx:105`). Cobertura: `__tests__/CRMSyncButton.crm-desligado.test.tsx`, `CRMSyncButton.dica-focavel.test.tsx`, `CRMAutoSync.aria.test.tsx`, `CRMAutoSync.fsm.test.tsx`.

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 12/12/2026)
