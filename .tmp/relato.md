Especialista: workertestes

## O que mudou e por quê
- `src/components/inbox/__tests__/swipeActions.test.ts`, `linkPreviewUtils.test.ts`, `emojiConstants.test.ts`, `template-utils.test.ts`: primeiros testes desses 4 utilitários (nenhum arquivo `.test.*` os importava), portados da V3 e ajustados à V2. Divergência confirmada no código atual: `getFavicon` da V2 devolve `<origin>/favicon.ico` para QUALQUER domínio (a V3 tem lista de domínios permitidos), então o teste prova o comportamento da V2.
- `src/components/inbox/__tests__/GlobalSearchFilters.test.tsx`: tipos (Ações/Textos/Transcrições/Contatos), mídia (Imagens/Vídeos/Áudios/Documentos/Links, com alternar), "Limpar filtros" só quando há filtro ativo e o botão de CRM só quando a integração está ligada.
- `src/components/inbox/__tests__/GlobalSearchResults.test.tsx`: contagem singular/plural, rótulo por tipo/`messageType`, seleção por clique, estado vazio só com busca ≥ 2 caracteres e `null` quando há sugestões de tag.
- `src/components/inbox/__tests__/QuickReplyCardList.test.tsx`: carregando (3 esqueletos), vazio (favoritos/busca/sem nada), agrupamento por categoria com contagem, data em pt-BR e as ações do cartão — favoritar/copiar/editar/excluir NÃO selecionam o template (stopPropagation).
- `src/components/inbox/__tests__/TemplateEditorDialog.test.tsx`: título "Novo" x "Editar" com preenchimento, variáveis detectadas, inserir variável no texto, atalho sanitizado, e a gravação (sem título/conteúdo não grava e avisa; com o formulário cheio grava o payload exato e fecha).
- `src/components/inbox/__tests__/useSummaryTts.test.ts` e `SummaryResult.test.tsx`: narração (início, segunda chamada interrompe, fim da promise), autoplay bloqueado com retry e dispensa, erro comum x `AUTOPLAY_BLOCKED`, reset ao trocar de contato; e no componente a narração por trecho ("Ouvir Tudo", resumo, pontos-chave) com os estados tocando/parado.
- `src/components/inbox/__tests__/useInteractiveMessage.test.ts`: limites do WhatsApp (3 botões, 10 seções, 10 itens por seção), validação dos caminhos de erro (corpo, título, 20 caracteres, URL, telefone de 8 a 15 dígitos, seção/item/botão da lista), contagem de itens, montagem da mensagem e `resetForm`.
- `src/components/inbox/collaboration/__tests__/InternalNotesPanel.test.tsx`: leitura (vazio, nota com autor, menção `@nome` em destaque, "Anônimo", erro da consulta) e escrita (insert com `contact_id` + `author_id` do perfil, sucesso, nota vazia não grava, falha avisa).
- `src/components/inbox/collaboration/__tests__/ViewersIndicator.test.tsx`: presença (começa vazio, ignora o próprio usuário, "Agente" sem nome, sai do canal ao desmontar) e a pílula de espectadores (nada com 0, contagem e "Digitando...").

## Prova
- vermelho antes (mutei SÓ a produção e restaurei com `git restore`): `npx vitest run src/components/inbox/__tests__/linkPreviewUtils.test.ts src/components/inbox/__tests__/template-utils.test.ts src/components/inbox/__tests__/useInteractiveMessage.test.ts` → `Test Files 3 failed (3)`; `Tests 3 failed | 61 passed (64)` — "escapa os cinco caracteres perigosos" (`expected '&lt;a href=&quot;x&quot;&gt&amp;&#039;' to be '&lt;a href=&quot;x&quot;&gt;&amp;&#03…'`), "extrai várias, sem repetir e em minúsculas" (`expected [ 'Nome', 'empresa', 'nome' ] to deeply equal [ 'nome', 'empresa' ]`), "aceita 3 botões e recusa o 4º com aviso" (`expected [ …(4) ] to have a length of 3 but got 4`).
- verde depois: `npx vitest run src/components/inbox/__tests__ src/components/inbox/collaboration/__tests__` → `Test Files 89 passed (89)`; `Tests 658 passed (658)` — 3 rodadas com o mesmo resultado (uma tentativa intermediária foi morta pelo ambiente sob carga, sem rodar teste nenhum, e repetida).

## Dependência PE-01/PE-02 (por que a produção delas NÃO está no meu diff)
- Nenhum commit dos cartões pai entrou no branch: `git diff dia/2026-10-13...HEAD` = 13 arquivos, `1802` linhas adicionadas e `0` removidas, todas de teste. Os commits deles não estão na branch do dia (`dia/2026-10-13` ainda no `96dd72dc5`) e trazê-los por cherry-pick colocava 105.087 caracteres no meu diff — o `hermes-tarefa-fechar` recusou por regra (> 90.000) pedindo exatamente para não levar trabalho de outro cartão.
- Para o cartão não depender disso, o teste do `TemplateEditorDialog` foi escrito para valer ANTES e DEPOIS do PE-02: não afirmo o rótulo do preview, o aviso de atalho repetido nem o `onSave` que devolve `false` (as três coisas que o PE-02 muda no mesmo arquivo) — veja o comentário no topo do teste.
- `HandoffDialog` e `TemplatesWithVariables`: os testes deles vêm com os cartões PE-01/PE-02 e não existem na branch do dia; não os incluí pelo mesmo motivo acima.

## Defeitos relatados (não corrigidos: o cartão proíbe mexer em produção)
- `src/components/inbox/interactive-builder/useInteractiveMessage.ts:32` (e `:54`, `:76`): os ids saem de `Date.now()` (`btn_${Date.now()}`, `section_${Date.now()}`, `row_${Date.now()}`), então dois elementos criados no mesmo milissegundo recebem o MESMO id — chave React duplicada. Comentado no cartão.
- `src/components/inbox/linkPreviewUtils.ts:34`: `getFavicon` devolve `<origin>/favicon.ico` para qualquer domínio (a V3 restringe a domínios permitidos), o que faz o navegador buscar o favicon em sites de terceiros ao montar o preview. Comentado no cartão.

## O que NÃO fiz e por quê
- Não toquei em código de produção: o único diff de `src` no branch são os 13 arquivos de teste (`git show --stat` do commit `ef5f504c7`).
- Não escrevi teste que falha para os dois defeitos acima: o cartão pede suite verde e proíbe mudar produção — ficaram relatados no comentário do cartão.
