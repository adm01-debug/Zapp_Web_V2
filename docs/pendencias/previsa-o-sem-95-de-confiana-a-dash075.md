# DASH-075 — Previsão sem "95% de confiança"

- **Estado**: ✅ JÁ PRONTO (29/11/2026)
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Previsão sem "95% de confiança".

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

- **Estado**: ✅ JÁ PRONTO (29/11/2026)
- **Evidência (29/11/2026)**: `src/hooks/business/useDemandPrediction.ts:43-47` mostra que a faixa é
  `variance = max(2, round(predicted*0.2)) + i` — margem heurística de ±20% que cresce por hora à frente,
  **não** um intervalo de confiança estatístico. O texto da UI foi corrigido:
  `src/components/dashboard/DemandPrediction.tsx:74-76` (tooltip explica o método real),
  `:99` (`aria-label` diz "margem heurística de ±20%") e `:137` (legenda "Margem estimada (heurística)",
  antes "Intervalo de Confiança").

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Descrever método real
- **Existe hoje** (evidência da auditoria): Texto "intervalo de confiança de 95%" (DemandPrediction.tsx:75) sobre faixa heurística (useDemandPrediction.ts:43-45)
- **Falta**: Rótulo honesto
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Gestor confia em previsão sem base estatística

## Dependências

Nenhuma registrada.

## Critério de aceite

- Descrever método real
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

---

## Implementado (29/11/2026)

- `DemandPrediction.tsx`: o texto "intervalo de confiança de 95%" virou descrição
  honesta do método — repete a média por hora dos últimos 7 dias, com faixa de
  ±20% (mínimo 2 mensagens) que cresce 1 mensagem por hora de distância. O badge
  "IA" virou "Heurística", a legenda virou "Faixa estimada (±20%)" e o `aria-label`
  do gráfico acompanha.
- Capacidade padrão de 35 (constante no código) removida: agora vem de
  `profiles` (papel agent/supervisor, ativo) cruzado com `agent_presence`
  online, via `useOnlineCapacity()`; `currentCapacity` continua aceito como override.
  O card mostra quantos atendentes estão online.
- Validado: `tsc --noEmit` limpo; `vitest run src/components/dashboard` → **254/254**.
