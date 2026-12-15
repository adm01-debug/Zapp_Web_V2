# IA-093 — Registro de compromissos

- **Estado**: ✅ ENTREGUE (05/12/2026) — estados, condicao, responsavel e sincronizacao da memoria
  - **Entregue**: o registro manual já existia em `contact_notes` (category `promise`, `author_id`, `due_date`,
    `is_done`). Agora o card "Promessas feitas" da aba Notas (`src/components/inbox/tabs/NotesTab.tsx`, `PromiseItem`)
    mostra "Por: <autor da nota>" e o selo "Vencida" quando a promessa está aberta com prazo em dia anterior a hoje.
    "Por" é **quem registrou a nota** (`author_id`), não necessariamente quem assumiu o compromisso; sem autor
    carregado (nota otimista recém-criada) aparece "Por: Você".
  - **Falta** (conforme `docs/audits/PLANO_IA_200_ETAPAS_2026-09-29.md:710-714`):
    1. Campo de **condição** do compromisso.
    2. **Responsável** distinto do autor da nota (quem prometeu/quem cumpre ≠ quem registrou).
    3. Estados **proposta / confirmada / alterada / cancelada** (hoje só aberta/concluída via `is_done`).
    4. Gravação a partir de `conversation_memory.promises_made` (a IA ainda não converte o jsonb em registros de
       `contact_notes`; as promessas continuam lançadas pelo atendente).
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Registro de compromissos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Quem prometeu, prazo, situação
- **Existe hoje** (evidência da auditoria): promises_made/pending_items jsonb soltos
- **Falta**: Estrutura com dono e vencimento
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Promessas ao cliente se perdem

## Dependências

Nenhuma registrada.

## Critério de aceite

- Quem prometeu, prazo, situação
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Veredicto (2026-12-05) — ✅ IMPLEMENTADO

**Estado real encontrado**: `contact_notes` com `category='promise'` já existia (com
`due_date` e `is_done`), mas só sabia *aberta/concluída*; não havia condição, não havia
responsável distinto de quem digitou, e `conversation_memory.promises_made` (jsonb solto)
nunca virava registro — exatamente o "promessas se perdem" apontado pela auditoria.

**O que foi entregue** (migration nova `20261205191000_ia093_compromissos_estados.sql`,
aditiva; a `20260907230000` não foi tocada):

| Camada | Entrega |
| --- | --- |
| Banco | `contact_notes.promise_status` (`proposta\|confirmada\|alterada\|cancelada\|cumprida`), `promise_condition`, `promise_owner_id` (FK `profiles`), check coerência (cancelada ≠ cumprida), índice parcial das promessas abertas |
| Banco | `sincronizar_promessas_da_memoria(contact_id, autor_id)` converte `conversation_memory.promises_made` em registros, deduplicando por texto; promessa declarada por humano nasce `confirmada`, a extraída pela IA nasce `proposta` |
| Tipos | `PromiseStatus`, `promiseStatusOf()`, `PROMISE_STATUS_LABEL`, `PROMISE_STATUS_FLOW`, `ContactNoteUpdate` + colunas no `types.ts` gerado |
| Serviço | `ContactService.addNote` aceita os campos de compromisso (só envia o que vier); `fetchNotes` resolve o perfil do responsável além do autor |
| Hook | `setPromiseStatus`, `setPromiseDetails`; `toggleNoteDone` grava `cumprida` ao concluir e `confirmada` ao desmarcar (nota comum continua só `is_done`) |
| UI | `PromiseItem` com selo de estado, seletor de estado, edição da condição ("Se: …") e "Resp.:" quando o responsável difere do autor |

**Decisões**: `is_done` continua sendo a verdade de "cumprida" (estado descreve o ciclo de
vida); `promise_owner_id` nulo significa "quem registrou" — não inventamos o autor no banco
para não congelar informação falsa.

**Evidência**: migration aplicada 2× em Postgres 17 sem erro (idempotente); estado inválido
e `cancelada + is_done` recusados por constraint (`check_violation`); sincronização criou 3
promessas e devolveu 0 na segunda chamada; `useContactNotes.compromissos.test.tsx` 7/7;
suíte de notas/CRM/inbox 235/235; `tsc -b --noEmit` e `eslint` limpos; drift 1209 arquivos.

**Fora de escopo (permanece para IA-094)**: transformar compromisso confirmado em tarefa.

## Importação da memória pelo atendente (2026-12-09)

A `sincronizar_promessas_da_memoria` estava só no banco (executava apenas como `service_role`) e nenhum código
a chamava: `promises_made` era gravada por `src/hooks/crm/useSalvarConversationMemory.ts` e nunca virava
`contact_notes`. "Entregue" passa a valer com o chamador:

- **UI**: `src/components/inbox/contact-details/ImportarPromessasBanner.tsx`, no topo da aba Notas
  (`NotesTab.tsx`). Só aparece quando a memória tem promessa que ainda não está registrada (texto com `btrim`
  igual, regra do banco); carregando = botão desabilitado com spinner; erro = toast e "Tentar novamente";
  resposta 0 = toast "Nenhuma promessa nova".
- **Hook**: `src/hooks/crm/useSincronizarPromessas.ts` (`supabase.rpc('sincronizar_promessas_da_memoria', { p_contact_id })`,
  invalida `contactNotesKey` e `conversationTabCountsKey`).
- **Banco (DDL pendente de apply)**: `supabase/migrations/20261209031600_ia093_sincronizar_promessas_para_atendente.sql`
  — mesma assinatura, com guarda `is_contact_visible_to_user` (42501), autor forçado ao `current_profile_id()`
  quando há JWT de usuário (`p_autor_id` do cliente é ignorado) e `GRANT EXECUTE` a `authenticated`.
  Até o apply, o botão recebe 42501 (permissão negada) e mostra o toast de erro (nada é gravado).

