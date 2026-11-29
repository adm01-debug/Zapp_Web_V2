- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 13s;OK lint 3s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (12/10 09:07, gerados por máquina: valem mais que números escritos à mão)
```
 e2e/talkx-visual.spec.ts | 376 ++++++++++++++++++++++++++++++++++++++++++++++-
 1 file changed, 369 insertions(+), 7 deletions(-)
```
- Nenhum arquivo de teste alterado neste cartão
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — padrão sensível: padrão:\b(it|describe|test)

Especialista: complexo (régua e2e de acessibilidade; skills backend-zapp-como-provar, armadilhas-complexo, contexto-barato, relato-que-passa)
Execução pelo Claude Code, sem push/produção; conferência, runs Playwright, commits e relato meus.

## O que mudou e por quê
- e2e/talkx-visual.spec.ts (único arquivo do diff): régua axe WCAG 2.1 AA (tags wcag2a/wcag2aa/wcag21a/wcag21aa, temas claro+escuro) em todas as telas mensuráveis + testes de teclado cobrindo Tab, setas, Enter/Espaço, Esc, ações de linha e o fluxo 08→09. Tela 13 passou a existe:true (abre por clique em "Campanha Pausada Renova") porque a fixture 13 tem campanha paused e o produto tem a tela (pai provou 17/17); telas 14/15 pulam porque a própria fixture declara aplicavel:false. Timeouts de abertura cobrem compilação fria; skip registra boot/crash do dev server à parte.
## Prova
- `npx tsc --noEmit` → exit 0, sem erros.
- `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO (24s)`, EXIT=0.
- Régua morde (vermelho = defeito real): run alvos tela 08/13 → `tela 08 (claro): 1 regra(s) axe reprovada(s)`, `tela 13 (claro/escuro): 1 regra(s)` (id/impacto/nós no log); Tab acha mismatch de ordem visual com coordenadas exatas.
- Régua passa onde o produto está ok (verde): `setas navegam entre abas (9.0s)`, `ações de linha (12.0s)`, `tela 08: preencher o público por teclado e avançar com Continuar (23.6s)` — passo 08 dirigido 100% por teclado.
## O que falta para o critério do fluxo 08→09 ficar 100% (fora do escopo deste cartão)
- O teste dirige 08→09 só por teclado até o passo 4, marca as 3 confirmações, mas o "Lançar campanha" segue desabilitado com a msg exata `com as 3 confirmações marcadas "Lançar campanha" segue desabilitado`. Causa medida: a fixture 08 tem talkx_recipients vazio → eligibleCount=0 → regra correta do produto (allGood em TalkXWizardDelivery.tsx) trava o Lançar. Corrigir é adicionar recipients à fixture 08, arquivo do cartão pai que este cartão proíbe tocar; por isso o teste fica vermelho documentando o lock em vez de verde. Follow-up criado e gated neste cartão: t_bd50db06. Quando ele entrar, os testes de tela 09 e Esc passam sem mexer no spec.
- Metade Space do teste Enter: Enter abre e Esc fecha provados no mesmo run; só o re-foco no botão Ajuda trava (robustez do teste, núcleo provado).