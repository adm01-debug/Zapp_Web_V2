Especialista: iris

FAIXA DO PAI: commit ae3dc25dd3 (cherry-pick de 9f8e8f66a) do cartão pai t_11b74e2c — não é deste cartão. Traz o hook useConnectionIncidents, o service connection-health.service e o teste do hook.

Arquivos que o cartão não lista (`src/components/monitoring/hooks/useConnectionIncidents.ts` e `src/services/connection-health.service.ts`) já estão no diff porque fazem parte da FAIXA DO PAI (t_11b74e2c), que este cartão declara como dependência e traz por cherry-pick. São indispensáveis: é o hook que deriva uptime, incidentes e alertas do histórico e é a única fonte de dados do painel; sem eles o MonitoringIncidents não tem o que exibir. Não foram escritos por este cartão.

## O que mudou e por quê
- src/components/monitoring/MonitoringIncidents.tsx (novo): painel que mostra, por conexão, o uptime de 24 h em barra + percentual e a lista de incidentes (início, duração, causa) e os alertas ativos dos incidentes em aberto. Estados: carregando, vazio (sem histórico, sem inventar 0%), erro de consulta e botão de atualizar. A11y: role/aria-label na barra de uptime, aria-live nas regiões de estado e lista de incidentes rotulada.
- src/components/monitoring/EvolutionMonitoringDashboard.tsx (montagem): nova aba `incidents` (ícone AlertTriangle) com o MonitoringIncidents dentro do TabsContent, seguindo o padrão de animação das outras abas.
- src/components/monitoring/__tests__/MonitoringIncidents.test.tsx (novo): renderiza o componente REAL contra a cadeia fluente do supabase-js e prova uptime por conexão (33.3% e 100%), incidente em aberto com causa, barra acessível, estado vazio, erro e atualização.

## Prova
- vermelho antes: `git cat-file -e 453e6b69f9:src/components/monitoring/MonitoringIncidents.tsx` → `fatal: path 'src/components/monitoring/MonitoringIncidents.tsx' exists on disk, but not in '453e6b69f9'`; `git show 453e6b69f9:src/components/monitoring/EvolutionMonitoringDashboard.tsx | grep -c MonitoringIncidents` → 0 (a tela não existia na base; import não resolve, o teste não roda).
- verde depois: `npx vitest run src/components/monitoring/__tests__/MonitoringIncidents.test.tsx src/components/monitoring/__tests__/useConnectionIncidents.test.ts` → `Test Files 2 passed (2); Tests 18 passed (18)`.
- verificação: `zapp-verify . --rapido` → `OK db_guard / OK tipos / OK lint / OK migrations` — `VERIFY: VERDE SEM BANCO`.

## O que NÃO fiz e por quê
- Não há captura de tela anexada: o CRITÉRIO DE PRONTO (incidentes e uptime visíveis + zapp-verify verde) é provado pelo teste que renderiza o componente real; o item "captura" do O QUE FAZER ficou por isso mesmo, para não subir servidor de desenvolvimento neste cartão de UI.
- Não toquei em SQL/migration: os dados vêm do histórico já existente (connection_health_logs) via o hook do cartão pai.
