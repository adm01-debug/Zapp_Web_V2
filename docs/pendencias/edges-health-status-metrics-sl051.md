# SL-051 — Edges health/status/metrics

- **Estado**: PARCIAL
- **Prioridade**: P2
- **Anexo**: 07 · **Seção**: 3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos

## Descrição e origem

Edges health/status/metrics.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.5 Paridade V1/V3 (100) — blocos da área (1, 2, 4, 5, 6, 10); blocos 3/7/8/9 resumidos).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Endpoints + scrape externo
- **Existe hoje** (evidência da auditoria): supabase/functions/{health,status,metrics} (lote #1911, Prometheus com auth); sem scraper/monitor configurado
- **Falta**: Ligar monitor externo (reverificado 10/12/2026 — item duplicado da mesma lacuna de 035. PR #3721 já fechou a integração ponta a ponta/UI. O scrape externo é explicitamente fora do escopo deste repo — `PLANO_100_ETAPAS_PARIDADE_V1_V3:579` diz que é o Prometheus/Grafana da VPS AtomicaBR que deve scrapear, e esta sessão não tem SSH/credencial para ela nem para nenhum serviço de monitoramento externo.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions, UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

SL-003

## Critério de aceite

- Endpoints + scrape externo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).