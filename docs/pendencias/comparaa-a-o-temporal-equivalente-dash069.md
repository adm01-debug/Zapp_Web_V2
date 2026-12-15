# DASH-069 — Comparação temporal equivalente

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes

## Descrição e origem

Comparação temporal equivalente.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.4 Plano Dashboard 100 etapas (vigente) — itens pendentes).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`NÃO IMPLEMENTADO`) vinha da auditoria de 12/10/2026 e **não foi
reverificado desde então**. A entrega foi feita depois, por outra sessão, e o documento
ficou para trás.

- **Lacuna que o documento declarava**: Calendário completo (existia: metades dos dias com registro, SentimentTrendChart.tsx:43-52)
- **Prova de hoje**: A comparação por metades foi substituída por janelas reais de calendário: /home/user/Zapp_Web_V2/src/components/dashboard/SentimentTrendChart.tsx:39-48 ("Período atual × período anterior de mesmo tamanho… (antes: metades do mesmo período, média simples)") usa `previous` de /home/user/Zapp_Web_V2/src/hooks/dashboard/useSentimentTrend.ts:152-175, que pede 2×days à RPC e corta em splitWindows (linhas 128-138: "a RPC devolve um balde por dia de calendário, inclusive os vazios (generate_series), então o corte por posição coincide com o corte por data"). No banco oficial a RPC existe e confere: sentiment_trend(p_days integer), pg_get_functiondef contém generate_series. Está ligada ponta a ponta: /home/user/Zapp_Web_V2/src/components/dashboard/DashboardView.tsx:18 e :365 renderizam o componente. Teste cobrindo: /home/user/Zapp_Web_V2/src/components/dashboard/__tests__/SentimentHelpers.vocabulario.test.tsx:158-165 (separação atual/anterior) e :188-190 (hook devolve o período anterior separado).

Conferido com refutação adversarial: a afirmação "já está pronto" foi submetida a lentes
independentes (ligação ponta a ponta e cobertura do critério de aceite) e **nenhuma
conseguiu derrubá-la** (? voto(s), 0 refutação(ões)). Um item cujo componente
existisse sem estar ligado, ou cuja entrega cobrisse só parte do critério, teria voltado
para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Janelas reais
- **Existe hoje** (evidência da auditoria): Metades dos dias com registro (SentimentTrendChart.tsx:43-52)
- **Falta**: Calendário completo
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Tendência falsa

## Dependências

Nenhuma registrada.

## Critério de aceite

- Janelas reais
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
- [r4062] conseguiu derrubá-la** (é voto(s), 0 refutação(ões)). Um item cujo componente
