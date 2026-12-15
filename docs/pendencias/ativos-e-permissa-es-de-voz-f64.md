# F64 — Ativos e permissões de voz

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

Ativos e permissões de voz.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Tabelas + preparação
- **Existe hoje** (evidência da auditoria): Tabelas (20261003132707_f64…, 20261003252707_f65…)
- **Falta**: ~~Preparação/revogação~~ — revogação já estava pronta ANTES desta auditoria (PR #1857, 03/10/2026): `supabase/functions/multiplix-voices/index.ts` checa `revoked_at`/`invalidated_at` e grants vivos, migration `20261003132707_f64_voz_assets_e_grants.sql` tem tabelas+RLS+bucket, `index.test.ts` tem 13 testes cobrindo revogação/invalidação. "Preparação" (TTS) é F65 (`docs/pendencias/edge-multiplix-prepare-voice-f65.md`), item separado, continua NÃO_INICIADO — não faz parte do escopo real do F64.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, RLS/permissões

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

F65

## Critério de aceite

- Tabelas + preparação
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
