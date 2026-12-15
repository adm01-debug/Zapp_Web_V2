# CT-69 — Contraste dos badges Novo/Top/Promo ≥ 4,5:1

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR 3516
  - O card já usava os tokens; faltava o diálogo de detalhe. `ProductDetailDialog.tsx` trocou `bg-emerald-500`/`bg-orange-500` × `text-primary-foreground` por `bg-success`×`text-success-foreground` (Novo) e `bg-warning`×`text-warning-foreground` (Top), com `hover:bg-*` próprio para o hover do Badge não voltar ao primary.
  - Teste novo `src/components/catalog/__tests__/CT69_contrasteBadgesDetalhe.test.tsx` renderiza o diálogo real e mede ≥4,5:1 nos 4 temas; falha no código antigo.
  - Fora: o diálogo não tem badge Promo (o card tem). Medida por token, não por pixel; sem conferência visual em navegador.
- **Prioridade**: P2
- **Anexo**: 05 · **Seção**: 3.3 Catálogo — Finalização (CT-01..CT-100)

## Descrição e origem

Contraste dos badges Novo/Top/Promo ≥ 4,5:1.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.3 Catálogo — Finalização (CT-01..CT-100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Tokens que sigam os 4 temas
- **Existe hoje** (evidência da auditoria): alt feito; 13 de 24 pares abaixo de 4,5:1 (docs/catalogo/CONTRASTE.md; DEC-2 / SL-038)
- **Falta**: Decisão de cor
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Badges ilegíveis para baixa visão

## Dependências

decisão de produto

## Critério de aceite

- Tokens que sigam os 4 temas
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR 3516
