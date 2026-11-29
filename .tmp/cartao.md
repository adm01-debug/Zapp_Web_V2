# t_1cd59d34 — TL-175D-c Talk X régua axe WCAG e teclado sem fixtures no mesmo diff

· área testes ·

Origem: decisão do sensor t_a895cced sobre o bloqueio de t_aeb3074d. Segunda fatia do cartão grande; depende de t_2d452978 (fixtures sintéticas) e t_45f49634 (contraste do Badge da tela 08). As duas entregas JÁ estão no código do dia (verificado: fixtures 02-17 presentes via e39336cad; Badge variant="subtle" presente via b9ec40791).

PROBLEMA
`t_aeb3074d` tentou entregar régua e fixtures juntas e o diff passou de 90 mil caracteres. A régua deve ser entregue em uma fatia separada, tocando só `e2e/talkx-visual.spec.ts`, para medir as 17 telas do Talk X com axe WCAG 2.1 AA e teclado sem carregar os JSONs grandes no mesmo diff.

ARQUIVOS QUE PODE TOCAR
- e2e/talkx-visual.spec.ts
Fora desta lista: não tocar. Achado em outro arquivo vira comentário no cartão (não corrija).

CRITÉRIO DE PRONTO
1. `e2e/talkx-visual.spec.ts` executa axe com tags `wcag2a`, `wcag2aa`, `wcag21a` e `wcag21aa` nas 17 telas e nos temas claro e escuro, pulando somente quando a própria fixture declarar estado não aplicável.
2. O teste de teclado cobre Tab na ordem visual dentro do módulo, Esc fechando modal/painel com devolução de foco, Enter/Espaço acionando controles, setas navegando abas e ações de linha alcançáveis sem mouse quando a tela tiver esses elementos.
3. O fluxo criar campanha → revisar → confirmar é acionável sem mouse nas telas 08 e 09 quando as fixtures do cartão t_2d452978 estiverem presentes (estão).
4. A régua fica vermelha no código do dia sem as correções de acessibilidade já mapeadas e verde com as correções concluídas, incluindo t_45f49634; falha de boot do servidor de desenvolvimento deve ser registrada separadamente e não mascarada como falha de produto.
5. `zapp-verify . --rapido` verde.

Contexto dos pais (não reabrir): t_2d452978 mediu 30 falhas axe/teclado = defeitos de produto já mapeados + 1 flake de boot do dev server sob carga. t_45f49634: após o fix, tela 08 clara ainda tem 4 violações restantes (text-foreground-secondary 1,76:1 e faixa de erro SIP) e a escura 0. A régua deve REPORTAR essas violações (vermelho onde há defeito real), não escondê-las; boot failure do dev server = skip/registro separado, nunca falha de produto.
