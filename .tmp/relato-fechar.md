Especialista: iris
- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 662s;OK lint 3s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (15/10 19:31, gerados por máquina: valem mais que números escritos à mão)
```
 src/components/team-chat/TeamMessageItem.tsx       |  64 +++++++-
 .../__tests__/TeamMessageItem.status.test.tsx      | 173 +++++++++++++++++++++
 2 files changed, 229 insertions(+), 8 deletions(-)
```
- Testes alterados neste cartão (1 arquivo[s]) rodados AGORA no seu commit: Test Files 1 passed (1);Tests 12 passed (12)
- Prova vermelho→verde dos testes alterados: falham na base e passam no seu commit (vermelho → verde)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — relato = concluiu_com_ressalva; Jev inseguro sobre o relato; relato sem evidência limpa de verificação

## O que mudou e por quê
- src/components/team-chat/TeamMessageItem.tsx: prop opcional `readBy?: string[]`; tooltip nativa (`title`) igual ao nome acessível; ícone do tick renderizado direto no wrapper (filho direto, o seletor `[&>svg]` agora alcança o svg); `opacity-70` restaurado no wrapper.
- src/components/team-chat/__tests__/TeamMessageItem.status.test.tsx: cobre tooltip e aria-label com nomes, o caso sem leitores e o svg como filho direto (`:scope > svg`).
## Prova
- vermelho antes: `bunx vitest run src/components/team-chat/__tests__/TeamMessageItem.status.test.tsx` → `Tests 5 failed | 7 passed (12)` (title null, `:scope > svg` null, nome "Lido por Ana, Beto" ausente)
- verde depois: mesmo comando → `Test Files 1 passed (1)` / `Tests 12 passed (12)`
- vizinhos: `TeamChatPanel.wiring + settings-wiring + n182-a11y` → `Tests 17 passed (17)`; `comprehensive + exhaustive-audit` → `Tests 163 passed (163)`; `tsc --noEmit` sem erros em team-chat
- juiz barato (1ª tentativa de fechar): apontou teste sem chamar o código real (o do token `--info`, que só lia o CSS); convertido para extrair a classe de cor do DOM real renderizado antes de conferir o token.
## Pontos do revisor
- Ponto 1: tooltip "Lido por X, Y" materializada como `title` nativo no wrapper do tick + prop opcional `readBy?: string[]`; aria-label lista os nomes quando presentes (`Lido por Ana, Beto`), com trim e descarte de vazios. Teste: "lido com leitores nomeados" (verde; vermelho: nome ausente).
- Ponto 2: tooltip e aria-label com nomes cobertos no teste acima + caso sem leitores ("lido sem leitores informados": `[]` e `['  ', '']` caem em "Lido por todos os participantes"), ambos com `title` afirmado.
- Ponto 3: cor do lido fortalecida — o teste afirma `el.querySelector(':scope > svg.lucide-check-check')` (filho direto, condição do `[&>svg]`); para isso o tick saiu do `MessageStatus` (svg aninhado em Tooltip > span, com classe de cor própria que o seletor nunca alcançava) para ícone lucide filho direto do wrapper. Testes "lido em grupo" e "entregue" com `:scope` (vermelhos antes, verdes depois).
- Ponto 4: captura de UI pendente explícito — sem meio de gerá-la neste ambiente (sem ambiente gráfico/mobile para foto real); nenhum arquivo de captura entregue e nenhum PNG sintético gerado.
## Fora de escopo neste cartão
- Ligação do `readBy` no hook/view do cartão-pai: exige mudança fora dos arquivos permitidos (só `TeamMessageItem.tsx` + testes). A prop está pronta; o preenchimento cabe ao cartão-pai/trilha de banco quando a view expuser os leitores. Sem `readBy`, o rótulo segue o genérico ("Lido por todos os participantes" no grupo, "Lido" no direto).
## Arquivos
- src/components/team-chat/TeamMessageItem.tsx
- src/components/team-chat/__tests__/TeamMessageItem.status.test.tsx
