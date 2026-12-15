# F78 - autosave do rascunho do Multiplix: variantes nao commitadas

Duas worktrees de outro agente tinham a F78 implementada direto no componente,
sem commit e sem PR. A PR #3850 (claude/feat-f78-autosave-multiplix-261212-0439)
entrega a MESMA feature por um hook dedicado `useMultiplixDraftAutosave`, que e
a versao superior: separa a regra da tela e tem teste proprio.

Estas variantes ficam arquivadas para consulta - nada foi descartado. O unico
item delas que a #3850 nao tem e o refinamento de acessibilidade do status de
autosave: bloco separado com role="status", aria-live="polite" e cor de erro
(text-destructive) em vez de um unico paragrafo, alem do texto de erro citando
"Atualizar rascunho". Vale levar para a #3850.

## Hashes

```
eecf47063df8194152af2f84c7fd41aaa8c137d0fd1c622d8eb02b57237dfd80  _arquivo-agentes/2026-12-15/f78-autosave-copilot/MultiplixView.autosave-261215-0640.tsx
969e2bfcfbc10f3a01d8cd50115ccc673571afd8e9f5d9ac014ac7ffe4feb5c9  _arquivo-agentes/2026-12-15/f78-autosave-copilot/MultiplixView.autosave-261215-0900.tsx
```

Origem:
- `_worktrees/Zapp_Web_V2/autosave-f78-261215-0900` (branch copilot/feat-autosave-rascunho-multiplix-f78-261215-0900)
- `_worktrees/Zapp_Web_V2/f78-autosave-multiplix` (branch copilot/feat-autosave-rascunho-multiplix-f78-261215-0640)
