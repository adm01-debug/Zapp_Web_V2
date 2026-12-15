# X108 — Resumo do segmento com números do servidor

- **Estado**: ✅ ENTREGUE
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)

## Descrição e origem

Resumo do segmento com números do servidor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.10 Talk X — Fase 9 · Segmentos (X099–X117: 1 concluído, 18 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Estimativa/variação
- **Existe hoje** (evidência da auditoria): Resumo legado
- **Falta**: Fonte servidor
- **Verificação byte-a-byte**: conferida em 07/12/2026 — o rail (`TalkXSegments.tsx`, `SegmentDetailRail`) mostrava só `estimated_count` gravado no segmento, que é uma foto do último clique em "Contar público". Não havia variação: número sem série é número sem contexto.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

- O número de hoje vem da série do servidor (X103), não da estimativa gravada no segmento — estimativa pode estar velha ou nunca ter sido calculada.
- A variação é calculada no banco (`last - first` da janela), não na tela: soma de série longa no cliente perde ponto e divergiria do que o banco tem.
- Com um ponto só não existe variação: o bloco diz "a variação aparece a partir da segunda medição" em vez de mostrar 0%, que sugeriria estabilidade.

## Raio de impacto

—

## Dependências

X103

## Critério de aceite

- Estimativa/variação ✓
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5) ✓

## Entregue em 07/12/2026

| Peça | Onde | O que faz |
|---|---|---|
| Linha "Público estimado" no rail | `src/components/talkx/TalkXSegments.tsx` (`SegmentDetailRail`) | mostra a estimativa gravada e, ao lado, a contagem de hoje + variação da janela vindas da série (`useSegmentCountTrend`) |
| Bloco "Público dia a dia" | `src/components/talkx/segments/SegmentCountTrendBlock.tsx` | mini-barras por dia, número de hoje, delta colorido, aviso quando há um ponto só |
| Teste | `src/components/talkx/__tests__/SegmentCountTrendBlock.test.tsx` (5/5) | queda mostra "−60 em 30 dias"; um ponto não inventa variação; vazio explica a rotina |

Verificação: `npx vitest run src/components/talkx src/hooks/integrations` → 286 arquivos / 2508 testes verdes; `npx tsc --noEmit` → 0 erros.
