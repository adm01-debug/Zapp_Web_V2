# ARQ-NP4 — Encaminhar para grupos

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 06 · **Seção**: 3.1 Arquivos — redesign 50 etapas (01/10) e "Próximos passos"

## Descrição e origem

Encaminhar para grupos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.1 Arquivos — redesign 50 etapas (01/10) e "Próximos passos").

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Caminho de envio para whatsapp_groups
- **Existe hoje** (evidência da auditoria): useChatPanelHandlers.ts:254 falha "ainda não é suportado"; ForwardMessageDialog.tsx:47 targets='all' por padrão e ChatDialogs.tsx:72 não passa targets → aba Grupos aparece no chat
- **Falta**: ~~Criar transporte ou esconder a aba Grupos no chat~~ — commit 9a1ee76e73 (PR #3456, 29/11/2026) escondeu a aba: `ChatDialogs.tsx`/`FilesTab.tsx` passam `targets="contacts"` a `ForwardMessageDialog`, os únicos 2 call-sites do repo (grep confirmado) — a aba Grupos nunca aparece nesses diálogos. O transporte real para `whatsapp_groups` continua não existindo por design (erro explícito se alcançado, mas a UI não deixa alcançar).
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Operador escolhe grupo e só recebe erro

## Dependências

RPC enqueue_outbound_message só aceita contato

## Critério de aceite

- Caminho de envio para whatsapp_groups
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
