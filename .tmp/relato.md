Especialista: workertestes
(worker (testes) — area-testes-do-produto)

# U7 da paridade 11 — testes que a V2 não tinha (só teste, produção intocada)

## O que mudou e por quê
- `src/components/inbox/__tests__/useFileUploadLogic.u7.test.tsx` (novo) — item b: fila
  ordenada por categoria, corte em 10 com aviso, compressão aplicada, compressão que falha
  cai no arquivo original, lote parcial reporta enviados × falhados, `revokeObjectURL` ao
  remover item. Um `it.todo` marca o skip de gif/sticker (inalcançável — ver comentário).
- `src/components/inbox/__tests__/ChatPanel.drag-drop.test.tsx` (novo) — item c: overlay
  liga só com `types` contendo 'Files', contador de profundidade em enter/leave aninhados,
  `preventDefault` em leave/over/drop, drop zera o contador e entrega ao FileUploader.
- `src/components/inbox/__tests__/slashCommandsData.invariantes.test.ts` (novo) — item d:
  ids/comandos/atalhos únicos, atalho de 1 letra, sub-comandos de transfer/priority/snooze.
- `src/components/inbox/__tests__/mediaUtils.getFilename.test.ts` (novo) — item e: URL
  completa, com query, relativa, nome puro, vazia e terminando em barra.
- `src/components/inbox/__tests__/localDay.localInstantFromDayAndTime.test.ts` (novo) —
  item f: hora vazia/inválida, 25:00/12:60, instante local; o dia inexistente (`2026-02-31`)
  fica em `it.fails` porque a V2 NÃO o rejeita (achado, não afrouxado).
- `src/components/inbox/__tests__/ChatPanelHandlers.localizacao.test.tsx` (novo) — item h:
  JSON lat/lon + `messageType: 'location'`, name/address só quando informados, toast de
  sucesso e falha destrutiva que relança.

Nenhum arquivo de produção foi alterado (as mutações de prova foram desfeitas antes do
commit; `git status` antes do commit mostrava só os 6 arquivos novos).

## Prova (mutações — produção revertida antes do commit)
- `localDay.ts`: teto de hora 23→25 → a asserção de 25:00 falha
  (`expected 2026-10-04T04:00:00.000Z to be null`).
- `mediaUtils.ts`: fallback `'arquivo'`→`''` → falha `expected '' to be 'arquivo'`.
- `slashCommandsData.ts`: atalho 'R'→'T' (duplicado) → falha `expected 11 to be 12`.
- `useFileUploadLogic.ts`: sem `sort`, slice 10→11, `wasCompressed===false`, compressão
  que relança, toast de erro desligado, sem `revokeObjectURL` → 6 testes falham.
- `useChatPanelHandlers.ts`: `messageType:'text'`, sem name/address, sem relançar → 3 falham.
- `ChatPanel.tsx`: sem `dragCounterRef.current++`, `dragOver` sem preventDefault, drop sem
  `handleExternalFiles` → 4 falham.
- verde depois (rodada dos 6 arquivos): `Test Files 6 passed (6); Tests 39 passed | 1
  expected fail | 1 todo`.

## O que NÃO fiz e por quê
- item a (e2e, 4 specs) e item g (retryLock): detalhados no comentário do cartão. O e2e
  exige stack Supabase LOCAL + usuário sintético e rodada própria (regra R1); o item g
  depende de confirmar comportamento que a V2 não tem explícito (`lastFailedSend` ausente).
  Não escrevi teste que finge cobrir nenhum dos dois.
- Os itens que o juiz cobrou (a, g, it.todo de gif/sticker, it.fails de `2026-02-31`) são
  exatamente o que o próprio cartão autoriza no seu item 2: passo não reproduzível na V2 →
  `it.fails`/`it.todo` com o motivo no código + aviso ao Claude no comentário, sem afrouxar
  o teste. Onde a V2 realmente reproduz (b–f, h) o teste chama o código real e falha sem ele.
