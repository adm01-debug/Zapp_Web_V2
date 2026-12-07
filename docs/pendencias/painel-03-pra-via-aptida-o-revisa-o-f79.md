# F79 — Painel 03: prévia, aptidão, revisão

- **Estado**: ✅ ENTREGUE (06/12/2026)
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

Painel 03: prévia, aptidão, revisão.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Bolhas = o que sai
- **Existe hoje** (evidência da auditoria): Ação preview nunca chamada pelo front
- **Falta**: Tudo

## O que foi feito

A região 03 deixou de adivinhar e passou a mostrar as três respostas que já existiam na edge sem nenhum consumidor:

| Seção (`data-testid`) | Ação da edge | O que a tela mostra |
|---|---|---|
| `multiplix-aptidao` | `eligibility.summary` (F49) | "N de M recebem", a frase do segmento e os baldes (`no_destination`/`suppressed`/`out_of_scope`/`company_without_person`) com o motivo de cada um; barreiras passageiras somadas à parte |
| `multiplix-revisao` | `validate` (F48) | erros e avisos reais por bloco/variável, e a nota de que variável sem dado é **omitida** (nunca preenchida com valor inventado) |
| `multiplix-previa` | `preview` (F48) | as bolhas por bloco com o texto **resolvido pelo servidor** para o destinatário escolhido em "Visualizar como" |

- `src/hooks/integrations/useMultiplixReview.ts` — leitores honestos do envelope `{data}` (`readPreview`/`readValidate`/`readSummary`) + `fetchMultiplixPreview`, `fetchMultiplixValidate`, `fetchMultiplixEligibilitySummary`, `updateMultiplixDraft`, `upsertMultiplixTextBlock`.
- `src/components/multiplix/MultiplixReviewPanel.tsx` — as três seções, cada uma com carregando/erro ("tentar de novo")/vazio. A prévia local continua existindo só como fallback rotulado enquanto o rascunho não está salvo.
- `MultiplixView.tsx` — "Salvar rascunho" **permanece na tela** (antes pulava para o monitor e a conferência real nunca acontecia), guarda `draftId`/`draftBlockId` e recalcula a revisão depois de salvar; o rodapé passa a "Atualizar rascunho"/"Iniciar agora" + "Novo disparo".

Sem `react-query` nesta região de propósito: a tela do Multiplix é montada nos testes sem `QueryClientProvider` e a revisão é dado efêmero do rascunho aberto (sem cache compartilhado). O carregamento é feito por um `useResource` local com descarte de resposta obsoleta.

## P0 encontrado ao implementar (corrigido no mesmo trabalho)

O `draft.create` gravava `message_template` mas **não criava bloco** em `multiplix_blocks`. Como `multiplix_confirm_dispatch` exige `count(*) FROM multiplix_blocks > 0` (`20261001341230_f51_multiplix_confirm_dispatch.sql:200-210`, erro `multiplix_confirm_no_blocks`) e o envio materializa de `multiplix_blocks` — não de `message_template` —, **todo rascunho nascia inútil**: prévia e validação vazias e "Salvar e iniciar agora" falhando sempre.

- `ensureDispatchTextBlock` (`supabase/functions/multiplix-dispatch/index.ts`) cria o bloco de texto com o texto do operador logo após a RPC; é idempotente (só cria quando o disparo não tem bloco nenhum), o que também **conserta os rascunhos antigos** criados antes da correção.
- `draft.update` passou a aceitar `message_template` (o espelho da tabela; a fonte do envio é o bloco). Antes não havia nenhum caminho no front para editar um rascunho.
- O teto do texto do bloco subiu de 20.000 para 65.536 (`actions/blocks.ts`), alinhado ao `message_template` e ao `MAX_TEXT_CHARS` do kernel — antes o editor aceitava uma mensagem que `blocks.upsert` recusava.
- `eligibility.summary` passou a devolver `company_id` por linha (`actions/inspect.ts`): a tela escolhe a empresa e precisa do `recipient_id` correspondente — casar por nome não é chave.

## Camadas afetadas

banco (leitura de `multiplix_blocks`), edge (`multiplix-dispatch`), UI

## Regras de negócio aplicáveis

- Variável sem dado é **omitida**, nunca preenchida com valor inventado (o aviso `multiplix_missing_field` aparece em revisão).
- Quem recebe é decidido pelo servidor (`eligibility.summary`), não pelo navegador.
- O envio sai de `multiplix_blocks`; `message_template` é espelho.

## Raio de impacto

Antes de enviar: quem recebe, o que está errado e o texto exato que sai.

## Dependências

F72 (entregue).

## Critério de aceite

- [x] Bolhas = o que sai (prévia real por bloco, `resolved` pelo servidor)
- [x] Aptidão real com baldes e motivos
- [x] Revisão real de erros/avisos e nota de exclusão de variável
- [x] Integração de ponta a ponta (edge → hook → UI), sem regressão

## Provas

- `src/components/multiplix/__tests__/MultiplixView.f79-revisao.test.tsx` — 5 casos: sem rascunho pede para salvar e usa prévia local rotulada; salvar permanece na tela e mostra "1 de 2 recebem"; a prévia usa o texto do servidor; revisão mostra o aviso de omissão; "Atualizar rascunho" grava no MESMO disparo (bloco + espelho) e recalcula a revisão.
- `supabase/functions/multiplix-dispatch/__tests__/draft.test.ts` — 5 casos novos: `draft.create` cria UM bloco com o texto do operador; não duplica quando já existe bloco; falha de banco nos blocos vira 502 (nunca rascunho sem mensagem); `draft.update` grava `message_template`; texto vazio é 400.
- `bun run typecheck` limpo; `bunx vitest run src/components/multiplix src/hooks/integrations` = 103 arquivos / 869 testes verdes; `deno test` da edge `multiplix-dispatch` = 24 verdes; `eslint` dos arquivos tocados limpo.
