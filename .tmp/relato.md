Especialista: worker (geral) (area-front-hooks; cartão de área hugo reencaminhado ao worker pelo roteador em 12/10 — assino como worker (geral), não sou o hugo)

## O que mudou e por quê
- src/hooks/dashboard/useDashboardKpi.ts — `useDashboardKpi` passa a receber o período do filtro (`from`/`until`) e a mandá-lo à RPC como `p_from`/`p_until`, na janela [from, until) com fim EXCLUSIVO (mesmo contrato que o cartão pai t_969a17db aplicou no banco). Antes o hook mandava só `p_since`, com as janelas fixas em hoje/ontem: o período do topo era ignorado (E34). `from`/`until` entraram também na queryKey, então trocar o período invalida o cache. `from`/`until` nulos = janela aberta (a RPC cai no dia atual em America/Sao_Paulo). Comentários de tipo e de agregação atualizados: `resolvedYesterday`/`answeredYesterdayCount` agora são o período ANTERIOR de mesmo tamanho devolvido pela RPC, não mais "ontem"; o guard de amostra mínima (E19, `MIN_SAMPLE_FOR_DELTA = 5`) fica igual e é sobre esses campos — é ele que segura o "-100%".
- src/components/dashboard/DashboardView.tsx — passa `filters.dateRange.from`/`.to` para `useDashboardKpi`; removido o aviso `dash-kpis-period-notice` ("...são sempre do dia atual..."), que só existia porque os KPIs ignoravam o período; o comentário E34 foi reescrito para o comportamento novo. O rótulo da zona passou a acompanhar o período: "Números de hoje" só quando o período é hoje, senão "Números do período" — sem isso o rótulo contradiria os números exibidos.

## Prova
- vermelho antes: `npx vitest run src/hooks/dashboard/__tests__/useDashboardKpi.periodo.test.tsx` com o hook revertido ao payload antigo (`p_since`, sem `p_until`) → `Test Files 1 failed (1); Tests 3 failed | 2 passed (5)` (a chamada não levava `p_from`/`p_until`).
- verde depois: `npx vitest run src/hooks/dashboard/__tests__/useDashboardKpi.periodo.test.tsx src/components/dashboard/__tests__/DashboardView.test.tsx` → `Test Files 2 passed (2); Tests 12 passed (12)`. Somando o arquivo de agregado existente (`useDashboardKpi.test.ts`, 10 testes) → `Test Files 3 passed (3); Tests 22 passed (22)`.
- verificação do cartão: `zapp-verify . --rapido` no `hermes-tarefa-fechar`.

## Que teste prova o quê
- src/hooks/dashboard/__tests__/useDashboardKpi.periodo.test.tsx (NOVO, chama o hook real com a RPC mockada): o período vira `p_from`/`p_until` com o ISO exato; sem período, `p_from`/`p_until` nulos; delta contra o período anterior (10 x 8 = 25%; resposta 100 x 120 = -17%); trocar o período muda a chave e refaz a consulta; erro da RPC vira erro da query, não é engolido nem vira zero.
- src/components/dashboard/__tests__/DashboardView.test.tsx: com `?period=week` o DashboardView passa `from`/`until` de verdade ao hook e o aviso não existe mais; "hoje" mantém "Números de hoje" e outro período usa "Números do período".

## O que NÃO fiz e por quê
- Não alterei o banco nem `supabase/schema-manifest.json`: o DDL veio pronto do cartão pai t_969a17db (migration `20261013235902_dashboard_kpi_periodo.sql`, na fila do integrador). A assinatura no manifesto segue desatualizada e a regeneração exige banco oficial — só com autorização do Joaquim (o próprio cartão pai registra essa pendência).
- Não toquei em `DashboardKpiRow.tsx`: o shape de saída (10 chaves) foi mantido, então os cards não mudam.
- Esta branch (base de 12/10) não tem a migration do cartão pai; meus testes mockam a RPC, então não dependem do banco. A integração precisa juntar as duas branches para o front e a RPC ficarem coerentes em runtime.
