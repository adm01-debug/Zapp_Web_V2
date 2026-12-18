# L-14 — Métricas de satisfação
- **Estado**: PARCIAL
- **Em andamento**: PR #3879 + PR #3947 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P2
- **Anexo**: 08 · **Seção**: 3.3 Satisfação (CSAT/NPS)
## Descrição e origem
Métricas de satisfação.
> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.3 Satisfação (CSAT/NPS)).
## Estado real conferido
- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: IMPROVEMENT P3.5 ✅
- **Existe hoje** (evidência da auditoria): Telas existem (SatisfactionMetrics.tsx), alimentadas por tabelas sem coleta automática
- **Falta**: depende de L-12/L-13 (reverificado 10/12/2026 — a tela em si (`SatisfactionMetrics.tsx`) já está pronta ponta a ponta, sem mock. O gap é 100% upstream: L-12 (CSAT automático) tem PRs abertas #3761/#3782 não mergeadas, e mesmo após merge depende do dono ligar `csat_auto_config.is_enabled`; L-13 (NPS periódico) não tem nenhum job/cron — decisão de produto/custo sobre periodicidade e canal.)
- **Fechamento parcial (13/12/2026)**: na camada de UI nada falta — `SatisfactionMetrics.tsx` consome as tabelas reais. O item segue PARCIAL por dependencia upstream (L-12 com PRs #3761/#3782 abertas e flag `csat_auto_config.is_enabled`; L-13 sem job). Nao reimplementar a tela; seguir pelas PRs de L-12.
- **Estado real conferido no código (13/12/2026)**: `docs/pendencias/aba-variaa-a-es-a-b-x097.md` → IMPLEMENTADO; `disputa-bot-a-atendente-ia108.md` → furo coberto por #3900/#3896; `lixeira-30-dias-...-ct086.md`/`ct087` → lixeira implementada (#3948); `conversar-com-um-toque-ct061.md` → IMPLEMENTADO com teste (#3949); `cobertura-ala-m-de-src-lib-e-src-services-e07` e `camada-de-servia-os-completa-e11` → não são trabalho parcial: são métricas de engenharia (“subir cobertura”, “migrar tudo para src/services”) sem entrega pendente de outro agente; T76/T84 e DASH-094 dependem de SIP real e de credencial/múltiplos logins, bloqueios já registrados.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
## Camadas afetadas
banco, UI
## Regras de negócio aplicáveis
Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.
## Raio de impacto
Indicadores sem dado real
## Dependências
L-12
## Critério de aceite
- IMPROVEMENT P3.5 ✅
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3879 --> - **Falta**: só ligar a coleta (reverificado 12/12/2026 — a tela `SatisfactionMetrics.tsx` está pronta ponta a ponta, sem mock, e o upstream de L-12 **já está em produção**: crons `csat-dispatch-tick` e `csat-reply-capture-tick` ativos, trigger `trg_enqueue_csat_on_closure` ligado. O gap que resta é `csat_auto_config` vazia — decisão de custo do dono, não código. `csat_surveys` com 0 linhas é consequência direta disso. L-13 (NPS periódico) continua separado: não tem job/cron.)
<!-- origem 3970 --> - **Em andamento**: PR #3879 + PR #3947 (trata deste item; conferir o estado antes de refazer)
<main perdedor> - **Falta**: só ligar a coleta (reverificado 12/12/2026 — a tela `SatisfactionMetrics.tsx` está pronta ponta a ponta, sem mock, e o upstream de L-12 **já está em produção**: crons `csat-dispatch-tick` e `csat-reply-capture-tick` ativos, trigger `trg_enqueue_csat_on_closure` ligado. O gap que resta é `csat_auto_config` vazia — decisão de custo do dono, não código. `csat_surveys` com 0 linhas é consequência direta disso. L-13 (NPS periódico) continua separado: não tem job/cron.)
<!-- origem 4013 --> - **Falta**: só ligar a coleta (reverificado 12/12/2026 — a tela `SatisfactionMetrics.tsx` está pronta ponta a ponta, sem mock, e o upstream de L-12 **já está em produção**: crons `csat-dispatch-tick` e `csat-reply-capture-tick` ativos, trigger `trg_enqueue_csat_on_closure` ligado. O gap que resta é `csat_auto_config` vazia — decisão de custo do dono, não código. `csat_surveys` com 0 linhas é consequência direta disso. L-13 (NPS periódico) continua separado: não tem job/cron.)
