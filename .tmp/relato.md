Especialista: worker (testes) (area-testes-do-produto)

## O que mudou e por quê
- `src/components/talkx/__tests__/TalkXSuppression.editReasonVazio.test.tsx` (novo): monta a TELA real (não mocka o componente), abre o modal pela trilha do usuário (menu ⋮ → "Editar motivo e expiração") e ABRE o dropdown de Motivo — é ao abrir que o Radix monta os itens, então a checagem tem valor. Prova três coisas sobre a lista RENDERIZADA (`role=option`): (a) nenhum item em branco; (b) a lista é exatamente os motivos esperados, na ordem (um item a mais — o vazio — ou a menos derruba); (c) o valor controlado é real, via `data-placeholder` ausente no gatilho e o texto do gatilho sendo um rótulo de motivo. Terceiro caso também grava a troca de motivo (`reason_code` + `reason`) no payload, provando que o Select continua operável a partir de linha sem motivo. NÃO toquei em `TalkXSuppression.tsx`, como o cartão manda.

## Premissa do cartão NÃO se confirma na base dia/2026-10-13
O defeito descrito (`editReasonOptions` com `value=""` quando a linha tem `reason` null) NÃO existe no código atual: o modal foi refeito pelo TL-167 (commit ee972fdda) e os itens vêm de `REASON_CODES` (código do enum), com `editReason = entry.reason_code ?? 'manual'` (`TalkXSuppression.tsx`, `openEdit` e o `<SelectItem>` do bloco de edição). `reason` (texto) não alimenta mais nenhum Select: os quatro Selects da tela (Adicionar, Editar motivo, Expiração, Histórico) usam código/literal; não há `value=""`. Não existe `editReasonOptions` no arquivo. Logo o teste NÃO fica vermelho na base — não há defeito a corrigir. O vermelho foi obtido por MUTAÇÃO: reintroduzi a opção defeituosa em produção (`value={reason_da_linha ?? ''}`), vi falhar, e reverti (arquivo de produção idêntico ao da base; `git status` limpo).

## Prova
- vermelho (mutação acima, `npx vitest run src/components/talkx/__tests__/TalkXSuppression.editReasonVazio.test.tsx`): `AssertionError: expected [ 'Opt-out solicitado', …(6) ] to not include ''` nos dois casos sem motivo e `to deeply equal` (7 itens recebidos vs 6) no caso com motivo → `Tests  3 failed (3)`.
- verde (mutação revertida, `npx vitest run src/components/talkx/__tests__/TalkXSuppression.editReasonVazio.test.tsx`): `Test Files  1 passed (1)` / `Tests  3 passed (3)`.
- pasta toda: `npx vitest run src/components/talkx/__tests__/` → `Test Files  1 failed | 90 passed (91)` / `Tests  1 failed | 792 passed (793)`; a única falha é PRÉ-EXISTENTE e alheia (`RuleValueInput.test.tsx` > X106), que falha sozinha e não tem relação com o meu arquivo.

## O que NÃO fiz e por quê
- Não alterei `src/components/talkx/TalkXSuppression.tsx`: o cartão proíbe, e não há defeito a corrigir (ver premissa).
- NÃO CONCLUÍ o item do critério "o teste do Caso 1 falha de forma determinística no código atual": não é executável — o defeito já não existe na base. Entrego o teste-guarda com vermelho provado por mutação, e deixei `kanban_comment` no cartão do fix (t_ede4434f) dizendo que não há o que corrigir.
- Achado fora do escopo (virou comentário, não correção): `src/components/talkx/__tests__/RuleValueInput.test.tsx` falha na base.
