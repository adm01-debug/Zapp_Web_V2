# Z02 — Ícones de categoria nas abas Tarefas/Notas/CRM 360°

- **Estado**: IMPLEMENTADO (17/12/2026)
- **Prioridade**: P3
- **Anexo**: 06 · **Seção**: 3.4 Consistência de design (Z01–Z03)

## Descrição e origem

Ícones de categoria nas abas Tarefas/Notas/CRM 360°.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.4 Consistência de design (Z01–Z03)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Reusar CATEGORY_META
- **Existe hoje** (evidência da auditoria): CATEGORY_META só em src/lib/journey/model.ts
- **Falta**: nada.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Inconsistência visual

## Dependências

Nenhuma registrada.

## Critério de aceite

- Reusar CATEGORY_META
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferência (17/12/2026) — implementado

Escopo restrito à aba **Notas**. TasksTab.tsx:13-18 agrupa por status (STATUS_GROUPS) e Crm360Tab.tsx por seção semântica — nenhuma das duas tem eixo de categoria, então não recebem CATEGORY_META. Isso responde a objeção de acoplamento levantada em 13/12: não houve reuso forçado entre vocabulários.

- src/lib/journey/model.ts:203-206 — NOTE_CATEGORY_TO_JOURNEY: Partial<Record<ContactNoteCategory, JourneyCategory>> com uma única chave (
ote: 'note').
- src/components/inbox/tabs/NotesTab.tsx:24 — importa CATEGORY_META + NOTE_CATEGORY_TO_JOURNEY.
- src/components/inbox/tabs/NotesTab.tsx:102-103 — resolve journeyCat/resolvedIcon com fallback para o ícone original.
- src/components/inbox/tabs/NotesTab.tsx:107 — passa icon={rresolvedIcon} e mantém  one={tone} (o CATEGORY_META não tem  one).
- act/objection/promise ficam fora do mapa e mantêm Lightbulb/XCircle/Handshake — zero regressão visual.
- src/lib/journey/__tests__/model.test.ts — cobertura em describe('NOTE_CATEGORY_TO_JOURNEY').
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: NÃO IMPLEMENTADO
