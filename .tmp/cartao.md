# Cartao t_58fd9e8c — [integracao-KPI] Terminar a faixa de KPIs de Tarefas 017-028 na base dia/2026-10-12

## Corpo original do cartao
Levar o estado final da faixa de KPIs das Tarefas (etapas 017 a 028 do docs/plano-v2/.../modulo-Tarefas.md) para a base atual (dia/2026-10-12), resolvendo o caso que faltou nas entregas anteriores, e entregar pela .v2-fila para o integrador pousar em dia/2026-10-12 (janela de estabilidade: tarefas 12:16:04, limite 80).

As fontes certas: o t_6c3ac46f (entregue e aprovado no commit 9e43d02d8) traz a faixa 017-022 a partir da base antiga (30/09); o t_0c220fdd (nao aprovado, tip 06e81c9c6) e o t_2a65fbc1 (nao aprovado, tip c572842a3) trazem o caso novo 023-028, incluindo o clique do KPI que filtra a lista (caso 3, etapas 023-026). O seu trabalho e trazer: base nova + caso 3 + o ultimo estado da faixa (compacta, uma linha com rolagem no Quadro em tela pequena, contagem animada, anel no limite, sem palavra solta no pulso, removido o aria-pressed do Fazendo porque o juiz leu potencial 'para todos' — checar no doc de integracao dos links .v2-fila/26101207474161.json). ARQUIVOS QUE PODEM MUDAR: src/components/tasks/TasksModule.tsx, src/components/tasks/shared/TasksKpiStrip.tsx, src/hooks/tasks/useTasksFilters.ts, src/hooks/tasks/workItem.types.ts, src/hooks/tasks/workItemAggregates.ts e tests/relato.

O prazo de entrega da faixa expira em horas: se a integracao nao couber inteira nesta janela, entregar a base nova 017-022 com o relato dizendo o que ficou de fora do 023-028; o integrador avisa o coordenador que reagenda o restante.

NÃO faça: escrever teste (é dos cartões 029/030/046/047), pacote de integração fora desta faixa, mexer em outra área, nenhum acesso a produção, nenhum push/merge/deploy. Depois de entregar, verificar.

CRITÉRIO DE PRONTO (checar na ordem): a faixa aparece inteira como pede o comum 017-022 na base de hoje (5 cartões clicáveis lado a lado com anel no limite, subtítulos com prazo explorável, contagem animada, compacta etc.); o clique de cada KPI filtra a lista como pedem o comum 023-026, sem quebrar o que já existia; o git diff do seu trabalho mostra SÓ esta faixa (nada de outra área, nenhum binário, sem "refazer o mundo"); a verificação zapp-verify --rapido passa.

## Achados do orquestrador (complexo) — usar como ponto de partida
- Workspace atual esta na base dia/2026-10-12 (HEAD 01c69cfe8). A base do dia JA tem TasksKpiStrip com 5 cards (etapa 44) e kpis() com avgCycleTimeDays em src/hooks/tasks/workItemAggregates.ts.
- Commits de producao a portar (NÃO cherry-pick cego: rebase/refazer manual sobre a base atual, arquivo a arquivo):
  - f36f5bd6a "fix(tarefas): refaz KPIs da faixa de tarefas" (faixa 017-022, aprovado): toca TasksKpiStrip.tsx, workItemAggregates.ts + testes.
  - 978c55f82 "feat(tarefas): KPIs clicaveis, faixa compacta no Quadro, responsivo e contagem animada" (caso 023-028, de t_0c220fdd rejeitado): toca TasksModule.tsx, TasksKpiStrip.tsx, useTasksFilters.ts + testes.
  - 609fd4d88 "fix(tarefas): tira do diff o que nao e do cartao..." (de t_2a65fbc1 rejeitado): ajustes sobre o anterior (tira aria-pressed do Fazendo, enxuga workItemAggregates/workItemFilters).
  - Branches: v2/fechamento-kpi-cards-imagem-01-26101207474161 (t_6c3ac46f), v2/kpi-strip-interativo-261011-2610111514033f (t_0c220fdd), v2/kpi-strip-interativo-refazer2-261011193153c1 (t_2a65fbc1).
- Regras duras: diff SÓ com os 5 arquivos src listados acima (NÃO commitar testes: sao dos cartoes 029/030/046/047; NÃO commitar .tmp/relato.md? o relato vai em .tmp/relato.md mas o fechar leva ele — commitar só os src, o relato o orquestrador escreve depois). Nenhum push/merge/deploy, nenhum acesso a producao.
- Prova: rodar os testes EXISTENTES que cobrem a faixa (ex.: src/components/tasks/__tests__/TasksModule.test.tsx, kpiStripTarefas.test.tsx se existir na base, workItemAggregates.test.ts) com npx vitest run, e zapp-verify . --rapido no final.
- Se a integracao inteira (017-028) nao couber: entregar 017-022 e DIZER explicitamente no resumo final o que ficou de fora do 023-028.
- Ao final, responder com: lista de arquivos alterados, testes rodados e resultado, e o que ficou de fora (se algo ficou).
