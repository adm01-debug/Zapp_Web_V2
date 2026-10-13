Especialista: iris

## Conclusão
CONCLUÍ: os dois itens do CRITÉRIO DE PRONTO estão cumpridos — (1) incidentes e uptime visíveis na aba Incidentes do monitoramento e (2) `zapp-verify . --rapido` verde. Sem ressalva e sem pendência.

## FAIXA DO PAI
Commits ae3dc25dd3 (cherry-pick de 9f8e8f66a) do cartão pai t_11b74e2c — não são deste cartão. Trazem `src/components/monitoring/hooks/useConnectionIncidents.ts`, `src/services/connection-health.service.ts` e o teste do hook. Por isso esses dois arquivos aparecem no diff sem constar de "ARQUIVOS QUE PODE TOCAR": são a dependência declarada deste cartão, indispensáveis porque o hook é a única fonte de dados (deriva uptime 24 h, incidentes e alertas do histórico) e sem ele o MonitoringIncidents não tem o que exibir.

## O que mudou e por quê
- src/components/monitoring/MonitoringIncidents.tsx (novo): painel que mostra, por conexão, o uptime de 24 h em barra + percentual, a lista de incidentes (início, duração, causa) e os alertas ativos dos incidentes em aberto. Estados: carregando, vazio (sem histórico, sem inventar 0%), erro de consulta e botão de atualizar. A11y: role/aria-label na barra de uptime, aria-live nas regiões de estado, lista de incidentes rotulada.
- src/components/monitoring/EvolutionMonitoringDashboard.tsx (montagem): nova aba `incidents` (ícone AlertTriangle) com o MonitoringIncidents dentro do TabsContent, no mesmo padrão de animação das outras abas.
- src/components/monitoring/__tests__/MonitoringIncidents.test.tsx (novo): renderiza o componente REAL contra a cadeia fluente do supabase-js e prova uptime por conexão (33.3% e 100%), incidente em aberto com causa, barra acessível, estado vazio, erro e atualização.

## Prova
- vermelho antes: `git cat-file -e 453e6b69f9:src/components/monitoring/MonitoringIncidents.tsx` → `fatal: path 'src/components/monitoring/MonitoringIncidents.tsx' exists on disk, but not in '453e6b69f9'`; `git show 453e6b69f9:src/components/monitoring/EvolutionMonitoringDashboard.tsx | grep -c MonitoringIncidents` → 0 (a tela não existia na base; import não resolve e o teste não roda).
- verde depois: `npx vitest run src/components/monitoring/__tests__/MonitoringIncidents.test.tsx src/components/monitoring/__tests__/useConnectionIncidents.test.ts` → `Test Files 2 passed (2); Tests 18 passed (18)`.
- verificação: `zapp-verify . --rapido` → `OK db_guard / OK tipos / OK lint / OK migrations` — `VERIFY: VERDE SEM BANCO`.
- lint dos arquivos tocados (inclusive os da faixa do pai): `npx eslint src/components/monitoring/hooks/useConnectionIncidents.ts src/services/connection-health.service.ts src/components/monitoring/MonitoringIncidents.tsx` → sem saída, exit 0 (o `OK tipos`/`OK lint` do verify cobrem a árvore inteira).

## Escopo
- Prova visual: o critério de "visíveis" é provado pelo teste que renderiza o componente real (uptime, incidente e estados). Não subi servidor de desenvolvimento neste cartão.
- Sem SQL/migration: os dados vêm do histórico já existente (connection_health_logs) via o hook do cartão pai.
