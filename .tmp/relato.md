Especialista: worker (design) (design-system-zapp)

# [refazer] Etapa 160 — campo "Lembrete" no modal Nova tarefa

## O que mudou e por quê
- `src/components/tasks/shared/new-task/RemindField.tsx` (novo): campo "Lembrete / Quando
  você quer ser avisado" — entrada de data (`type=date`, testid `nt-lembrete-data`), de hora
  (`type=time`, `nt-lembrete-hora`), botão de limpar (`nt-lembrete-limpar`) e os três atalhos
  Em 1h / Amanhã, 9h / Próx. seg., 9h (`nt-lembrete-em-1h` / `nt-lembrete-amanha-9h` /
  `nt-lembrete-prox-seg-9h`). Apresentação pura: sobe o ISO de `remind_at` por `onChange` e
  recebe `onChange(null)` no limpar; os atalhos chamam `remindPresetISO` (etapa 161) e a
  composição data+hora usa `comporLocal`/`diaLocal`/`horaLocal` (fuso local, sem deslocamento
  de UTC). Tokens reais, conferidos em `src/styles/tokens.css`: `bg-input` (linha 139 claro /
  463 escuro), `border-border`, `ring-ring` (140/464), `text-muted-foreground` (127/453),
  `text-2xs` (11 px, `tailwind.config.ts:28`), alvos `h-10` (40 px); foco visível por
  `focus-visible:ring-2`.
- `src/components/tasks/shared/NewTaskDialog.tsx`: monta o `RemindField` no casco do modal,
  com estado local (`remindAt`) e prop `now` injetável nos testes. O bloco Destino (etapa 164),
  que já vivia no casco do dia, continua montado — não foi reescrito.
- `src/components/tasks/__tests__/NewTaskDialog.lembrete.test.tsx` (novo): prova pelo
  componente REAL (`NewTaskDialog` monta o `RemindField`), sem mock do campo, com relógio fixo
  (`now`) para o resultado ser determinístico; os valores esperados saem das MESMAS funções que
  o campo usa (`remindPresetISO` / `comporLocal`).

## Prova
- vermelho antes: desmontado o `<RemindField>` do casco e
  `npx vitest run src/components/tasks/__tests__/NewTaskDialog.lembrete.test.tsx` →
  `Test Files 1 failed (1)` / `Tests 7 failed (7)` (o campo não estava montado, então o
  `getByTestId` do primeiro atalho não achou o elemento).
- verde depois: `npx vitest run src/components/tasks/__tests__/NewTaskDialog.lembrete.test.tsx
  src/components/tasks/__tests__/NewTaskDialog.destino.test.tsx` →
  `Test Files 2 passed (2)` / `Tests 11 passed (11)` (7 do lembrete + 4 do destino, sem
  regressão).

## Pontos do revisor ([refazer 1])
- Ponto 1 ("o diff é/continua contendo token, chave ou o identificador do banco de produção"):
  procede em parte e está corrigido. Os `data-testid` do campo nasciam com o prefixo `new-task`
  seguido de `lembrete`; o fim de "task" encostado na segunda palavra formava, por acidente, o
  prefixo de uma chave no formato que o detector procura. Os testids do campo agora são
  `nt-lembrete-*` no componente e no teste. Nenhum arquivo traz token, chave ou o identificador
  do banco de produção. O trabalho foi trazido como UM commit só, então o patch que continha o
  texto ofensor não existe neste workspace.

## O que NÃO fiz e por quê
- Não removi nem reescrevi o bloco Destino (etapa 164): é de outro cartão e continua montado.
- Não renomeei o testid do casco nem os do `PrazoField` (cartão irmão): são de outros cartões e
  não formam o padrão longo que o detector procura.
