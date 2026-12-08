# X090 — Ações unificadas + aprovação

- **Estado**: ✅ ENTREGUE (X090, 06/12/2026)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)

## Descrição e origem

Ações unificadas + aprovação.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Menu ⋮ único
- **Existe hoje** (evidência da auditoria): Ações dispersas
- **Falta**: Hook/menus
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X066

## Critério de aceite

- Menu ⋮ único
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Prova de hoje (06/12/2026)

**Causa raiz do que faltava.** O "Testar" já existia (`TalkXTemplateTestDialog`, gate `canTest`) e as RPCs
`duplicate_talkx_template` / `archive_talkx_template` / `delete_talkx_template` existem desde
`20261126213000`. O que realmente faltava era outra coisa:

1. O cartão do template mostrava **5 botões soltos** (Usar / Editar / Duplicar / Testar / Arquivar), enquanto
   o `RowActionsMenu` de `src/components/talkx/kit/table.tsx:49` já existia no kit e não era usado ali.
2. O editor tinha **select livre de status** (`TalkXTemplateEditor.tsx`, trecho antigo l. 618-623): qualquer
   pessoa marcava o próprio template como "approved" — autoaprovação. Não existiam `approved_by`,
   `approved_at` nem motivo de devolução.

**Banco — `supabase/migrations/20261206220000_x090_aprovacao_template.sql`.**

- `ALTER TABLE talkx_templates ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  approved_at timestamptz, rejection_reason text` (+ `COMMENT ON COLUMN` nos três).
- RPC `public.talkx_set_template_status(p_template_id uuid, p_status text, p_reason text DEFAULT NULL)`, `SECURITY DEFINER`
  com `SET search_path = public, pg_temp`:
  - exige `auth.role() = 'authenticated'` e `profiles.id` ativo;
  - valida status em `draft | review | approved` (senão `22023`);
  - `talkx_template_not_found` (P0002) para id inexistente/arquivado;
  - `talkx_template_not_authorized` (42501) quando não é dono nem admin/supervisor;
  - `talkx_template_approval_requires_role` quando quem não tem papel tenta sair de `review` para `approved`;
  - `talkx_template_rejection_reason_required` (22023) ao devolver template alheio sem motivo;
  - grava `approved_by`/`approved_at` só em `approved` e `rejection_reason` só em `draft`.
- `REVOKE ALL FROM PUBLIC, anon`; `GRANT EXECUTE TO authenticated`.

**Interface.**

- `src/components/talkx/TalkXTemplateApprovalControl.tsx` (novo) — bloco `role="group"` com nome "Aprovação do
  template", rótulo com o status atual e os botões "Enviar para revisão", "Aprovar" e "Devolver". Aprovar e
  Devolver só aparecem para admin/supervisor (`useUserRole`); o banco revalida. "Devolver" abre um campo
  obrigatório "Motivo da devolução" e o botão "Confirmar devolução" fica desabilitado sem texto. O rodapé
  mostra "Aprovado em <data>` (America/Sao_Paulo) ou "Devolvido: <motivo>".
- `src/components/talkx/TalkXTemplates.tsx` — cartão e linha da lista passam a usar `<RowActionsMenu>` com o
  mesmo conjunto de ações (Editar, Usar em campanha, Duplicar, Testar quando `canTest`, Arquivar/Desarquivar,
  Excluir). A função `templateActionsMenu()` é exportada e testada isoladamente.
- `src/components/talkx/TalkXTemplateEditor.tsx` — o select de status deu lugar ao controle de aprovação; o
  editor recebe `onApprovalStatus` e repassa para `setTemplateStatus`.
- `src/hooks/integrations/useTalkXTemplates.ts` — tipo com `approved_by` / `approved_at` / `rejection_reason` e
  a mutation `setTemplateStatus`.

**Verificação rodada.** `npx vitest run src/components/talkx src/hooks/integrations` → **262 arquivos, 2.351
testes verdes** (+4 `expected fail` herdados); `npx tsc --noEmit` limpo; `npx eslint` nos 4 arquivos → 0 erros
(só 1 warning herdado de `react-refresh` em `TalkXTemplates.tsx`). Testes novos em
`src/components/talkx/__tests__/TalkXTemplateActions.test.tsx` (7 casos: menu unificado, Editar/Testar pelo menu,
"Enviar para revisão", "Aprovar" só para privilegiado, "Devolver" exigindo motivo). Os testes herdados do
editor passaram a mockar `useUserRole`.

**NÃO VERIFICADO.** A migration não foi aplicada em nenhum banco: `supabase db push` para o projeto
`tnnnlkbymytvtqngbbqh` continua sendo decisão do dono (regra 8).
