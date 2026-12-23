# TL-180 — E95 vínculo/pendentes/sugestões de conversão

- **Estado**: ENTREGUE — IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.21 3ª leva — cartões sem X/F correspondente

## Descrição e origem

E95 vínculo/pendentes/sugestões de conversão.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.21 3ª leva — cartões sem X/F correspondente).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Além do badge
- **Existe hoje** (evidência da auditoria): Só badge CRM 360 (docs/talkx/help/segmentacao-crm-360/badge-crm-360.md)
- **Falta**: Vínculo/pendentes
- **Verificação byte-a-byte**: conferida no código em 07/12/2026.

## Implementação (07/12/2026)

O badge existia (`src/components/talkx/TalkXContactSelector.tsx`) mas começava com
`if (!crmInfo?.company_name) return null`: com o CRM ligado, contato **vinculado**,
contato **sem vínculo** e contato **ainda carregando** produziam o mesmo resultado —
nada. O pendente de vínculo era invisível justamente na lista onde ele é resolvido.

`TalkXCRMBadge` passou a ter três estados, e recebe `isLoading`:

| Estado | Render |
| --- | --- |
| carregando o batch | `CRM…`, `aria-hidden` (não polui o leitor de tela com estado transitório) |
| sem vínculo (sem linha ou sem `company_name`) | `Sem vínculo no CRM 360°` em `text-warning`, com `title` apontando para Talk X › Rastreamento › Vínculo com o CRM 360° |
| vinculado | empresa + badge RFM (comportamento anterior, preservado) |

O `title` leva ao X036 (`TalkXCrmLinkBatchCard` + `useTalkXCrmLinkBatch`, tabela de
issues `no_phone` / `invalid_phone` / `no_match` / `conflict` / `error`), implementado
nesta mesma PR: o selo informa **e** entrega o caminho de resolução.

Contrato preso por `src/components/talkx/__tests__/TalkXContactSelector.tl180.test.tsx`
(4 casos: vinculado, sem vínculo, vínculo sem empresa, carregando). O selo é montado
direto no teste porque a lista é virtualizada por `@tanstack/react-virtual`, que em
jsdom não renderiza linha. `TalkXContactSelector.a11y.test.tsx` e
`TalkXCampaignWizard.resumo-servidor.test.tsx` seguem verdes (17/17 no conjunto).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X036

## Critério de aceite

- Além do badge
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026
Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO
<!-- origem 4062 --> `if (!crmInfoé.company_name) return null`: com o CRM ligado, contato **vinculado**,
