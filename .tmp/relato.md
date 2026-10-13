Especialista: Íris (area-front-componentes)

## Como resolvi o motivo da retomada (conflito com dia/2026-10-12)
Não deu cherry-pick: os dois arquivos do cartão JÁ estavam na ponta atual (dia/2026-10-13), numa
versão X106 mais ampla (ramo de lista/enum + atalhos de período), e a parte de VALIDAÇÃO POR TIPO
tinha ficado de fora — o commit da branch antiga (b62e03171) não é ancestral da ponta
(`git merge-base --is-ancestor b62e03171 HEAD` → NÃO está). Em vez de sobrepor a versão antiga
inteira (que apagaria o enum/atalhos já integrados), reapliquei SÓ a peça que faltava sobre a ponta
atual, preservando o que já havia entrado. Nenhum commit de outro cartão foi trazido.

Defeito ainda existente na ponta (conferido antes de mexer):
- número (lead_score/risk_score): `onChange={(e) => onChange(e.target.value)}` — aceitava texto livre (digitava-se `abc`);
- período (in_last_days/not_in_last_days): `replace(/\D/g,'')` sem tirar o zero à esquerda — aceitava `0`/`00` no campo.

## O que mudou e por quê
- src/components/talkx/segments/RuleValueInput.tsx: portei `sanitizeDays` (só dígito e sem zero à
  esquerda → nunca guarda `0`, `00`, `-3` nem texto) e `sanitizeNumber` (dígito, um ponto decimal e
  sinal → `8a0` vira `80`, `1.2.3` vira `1.23`; texto puro fica vazio), ligados aos ramos data e
  número. Ramo de lista/enum, atalhos 7/30/60/90/180 e ramo de texto ficaram intocados.
- src/components/talkx/__tests__/RuleValueInput.test.tsx: 4 testes novos (harness com `RuleRow`
  real + `isRuleComplete` real) provando o que a tela deixa digitar e o que fica incompleto.
- RuleRow.tsx não precisou mudar: a ponta atual já usa `RuleValueInput` para os dois tipos.

## Critério de pronto
1. Período: campo só aceita dígito e sem zero à esquerda; `0`/texto deixam a regra incompleta por
   `isRuleComplete` (data: dias finitos > 0) — prova nos testes "só aceita dígitos" e "texto ou dia <= 0".
2. Número: aceita decimal, descarta texto; `abc` esvazia o campo e a regra segue incompleta
   (`isRuleComplete`: não-NaN) — prova nos testes do bloco "número".
3. Testes novos: falhavam ANTES (4 failed | 6 passed) e passam DEPOIS (10 passed).
4. Sem `motion-*` sem `motion-safe`, sem DDL/RPC/migration (diff é só o componente + o teste).

## Prova
- vermelho antes: `npx vitest run src/components/talkx/__tests__/RuleValueInput.test.tsx` →
  `Tests 4 failed | 6 passed (10)` — `AssertionError: expected 'abc' to be ''` e `expected '0x'/'00' ...`.
- verde depois: mesmo comando → `Test Files 1 passed (1); Tests 10 passed (10)`.

## O que NÃO fiz e por quê
- Não criei ramo `in`/`not_in`, moeda nem sim/não (fora do escopo do cartão; exigem RPC/DDL).
- Não mexi em hook, RPC, migration nem em outro componente.
