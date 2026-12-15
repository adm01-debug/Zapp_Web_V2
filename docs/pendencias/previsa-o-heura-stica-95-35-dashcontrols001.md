# DASH-CONTROLS-001 — Previsão heurística (95%, 35)

- **Estado**: ✅ PRONTO (02/12/2026) — a metade do "35" estava falsa; ver "Metade que faltava" abaixo
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.8 Resíduos/débitos do Dashboard e auditoria A11Y

## Descrição e origem

Previsão heurística (95%, 35).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.8 Resíduos/débitos do Dashboard e auditoria A11Y).

- **Estado**: ✅ JÁ PRONTO (29/11/2026)
- **Evidência (29/11/2026)**: `src/hooks/business/useDemandPrediction.ts:43-47` mostra que a faixa é
  `variance = max(2, round(predicted*0.2)) + i` — margem heurística de ±20% que cresce por hora à frente,
  **não** um intervalo de confiança estatístico. O texto da UI foi corrigido:
  `src/components/dashboard/DemandPrediction.tsx:74-76` (tooltip explica o método real),
  `:99` (`aria-label` diz "margem heurística de ±20%") e `:137` (legenda "Margem estimada (heurística)",
  antes "Intervalo de Confiança").

## Metade que faltava (02/12/2026)

O item tem duas promessas. A do texto ("95% de confiança" virou "margem heurística") estava
entregue. A outra — **"capacidade padrão de 35 (constante no código) removida"** — era falsa:

- `src/hooks/business/useDemandPrediction.ts:108` seguia com `currentCapacity = 35` e `:137`
  decidia `capacityRisk` com esse número.
- `src/components/dashboard/overview/VolumeChart.tsx:50` chamava `useDemandPrediction()` sem
  capacidade, ou seja com o 35 (só usa `.data`, então o 35 não aparecia na tela — mas a
  armadilha estava armada).
- Pior: o substituto não funcionava ao vivo. `useOnlineCapacity` lia a presença
  (`useAgentPresenceMap`, um `useSyncExternalStore`) **dentro** do `queryFn` do react-query,
  com `staleTime: 300_000` e sem a presença na `queryKey`. O valor capturado era o da
  montagem — quando o canal de presença ainda não respondeu e o mapa está vazio. O card
  "Capacidade" ficava preso em `0 atendentes online · Em Risco` e não se mexia quando alguém
  entrava.
- Nenhum teste cobria `useOnlineCapacity` nem o card.

### O que foi corrigido

- `useOnlineCapacity` passa a devolver `number | null` e a contar **fora** do `queryFn`: o
  react-query cuida só da lista de operacionais (dado remoto), e a contagem sai de um
  `useMemo` sobre a presença, que re-renderiza sozinha. `null` = sem referência (lista ainda
  não chegou, erro de leitura, ou canal de presença sem resposta) — nunca mais 0 por acidente.
- `useDemandPrediction` perdeu o default: `currentCapacity?: number` e
  `capacityRisk: boolean | null`, com `null` quando nenhuma capacidade foi informada.
- O card "Capacidade" ganhou o terceiro estado: "Sem referência" ·
  "aguardando a presença dos atendentes", sem ícone de alerta e sem borda vermelha.

### Testes (controle negativo conferido)

- `src/hooks/business/__tests__/useOnlineCapacity.test.tsx` (5 casos). Com o código de antes
  do patch, **3 dos 5 reprovam**, incluindo "presença que chega DEPOIS da montagem muda a
  contagem" — é o defeito medido, não a ausência dele.
- `src/components/dashboard/__tests__/DemandPrediction.capacidade.test.tsx` (5 casos): sem
  referência não acusa risco; não passa capacidade nenhuma ao hook (prova de que o 35 saiu);
  singular/plural; e `0` online é referência de verdade, diferente de `null`.

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: —
- **Existe hoje** (evidência da auditoria): Ver DASH-075/078
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- —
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

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- `useDemandPrediction` perdeu o default: `currentCapacityé: number` e  <!-- r4062 -->
