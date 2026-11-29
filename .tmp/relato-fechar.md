- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 182s;OK lint 3s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (13/10 21:42, gerados por máquina: valem mais que números escritos à mão)
```
 .../__tests__/TalkXTemplateEditor.states.test.tsx  | 72 ++++++++++++++++++++--
 1 file changed, 67 insertions(+), 5 deletions(-)
```
- Testes alterados neste cartão (1 arquivo[s]) rodados AGORA no seu commit: Test Files 1 passed (1);Tests 11 passed (11)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — Jev inseguro sobre o relato; relato sem evidência limpa de verificação

Especialista: senior (area-front-componentes)

## O que mudou e por quê
- `src/components/talkx/__tests__/TalkXTemplateEditor.states.test.tsx`: acrescentei a seção TL-122 no teste existente do editor real de templates. O teste renderiza `TalkXTemplateEditor`, abre o diálogo "Testar template", edita o textarea do editor e aciona o botão real de envio.
- O caso principal cobre o defeito recusado: conteúdo apagado no editor mostra "Template vazio", não chama `testTemplate` e não busca variações.
- Acrescentei as bordas do mesmo contrato: texto só com espaços também não envia; texto alterado na tela é o payload enviado; sem alteração, o conteúdo salvo que inicializou a tela é enviado.
- O clique assíncrono de envio fica dentro de `act` e os cenários de sucesso esperam a confirmação real da UI, eliminando aviso assíncrono no teste.

## Pontos do revisor
- Ponto 1: rebase limpo sobre a base do dia atual — `git log --oneline dia/2026-10-13..HEAD` mostra só `cf953c6660 test(talkx): cobre editor vazio no teste de template TL-122`.
- Ponto 2: teste pelo fluxo real da UI, não por wrapper fake — `renderEditor(editing)` monta `TalkXTemplateEditor` e o helper usa botões/placeholder reais.
- Ponto 3: editor vazio/whitespace não envia o conteúdo salvo antigo — os testes `conteúdo apagado no editor acusa "Template vazio"...` e `conteúdo só com espaços também acusa vazio...` verificam a mensagem e `H.testTemplate`/`H.fetchVariants` sem chamadas.
- Ponto 4: o teste também protege o caminho positivo — conteúdo alterado envia `templateContent: 'texto na tela'`; sem alteração envia `templateContent: 'corpo'`.

## Prova vermelho -> verde
- Vermelho por mutação temporária do defeito antigo em `TalkXTemplateEditor.tsx`: `npx vitest run src/components/talkx/__tests__/TalkXTemplateEditor.states.test.tsx -t 'conteúdo apagado no editor acusa' --reporter=verbose` -> falhou com `Unable to find an element with the text: Template vazio`.
- Verde restaurado: `npx vitest run src/components/talkx/__tests__/TalkXTemplateEditor.states.test.tsx -t 'conteúdo apagado no editor acusa' --reporter=verbose` -> `Test Files 1 passed (1); Tests 1 passed | 10 skipped (11)`.
- Verde completo: `npx vitest run src/components/talkx/__tests__/TalkXTemplateEditor.states.test.tsx --reporter=verbose` -> `Test Files 1 passed (1); Tests 11 passed (11)`.
- Lint do arquivo alterado: `npx eslint src/components/talkx/__tests__/TalkXTemplateEditor.states.test.tsx` -> exit 0, sem saída.
- Juiz local: `jev-juiz pronto /tmp/tl-122-t_40530828-relato.md` -> `nada a apontar no diff (1 arquivos) nem no relato. Pode fechar.`

## Arquivos alterados
- `src/components/talkx/__tests__/TalkXTemplateEditor.states.test.tsx`

## Escopo conferido
- `git diff --name-only dia/2026-10-13...HEAD` -> `src/components/talkx/__tests__/TalkXTemplateEditor.states.test.tsx`.
- `git diff --check dia/2026-10-13...HEAD` -> exit 0.
- `git diff dia/2026-10-13...HEAD` -> 4775 bytes, sem arquivos de produção, banco, CI, manifesto ou guardas.
