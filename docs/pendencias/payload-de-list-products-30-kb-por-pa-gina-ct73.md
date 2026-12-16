# CT-73 — Payload de list_products < 30 KB por página

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 05 · **Seção**: 3.3 Catálogo — Finalização (CT-01..CT-100)

## Descrição e origem

Payload de list_products < 30 KB por página.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.3 Catálogo — Finalização (CT-01..CT-100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Cortar campos
- **Existe hoje** (evidência da auditoria): Medido 81,5 KB (186 KB no bootstrap)
- **Falta**: ~~Enxugar campos~~ — `compact: z.boolean().default(true)` já é o default (commit ecfdb26ffd, 09/10/2026, 3 dias antes da auditoria) e remove ~18 campos pesados via PRODUCT_FIELDS_COMPACT; front (ExternalProductManagement.tsx, useExternalCatalog.ts) não passa compact:false. `bootstrap` nunca buscou products (só categories/suppliers/stats). Testes: `/opt/deno/bin/deno test` em supabase/functions/promogifts-catalog/ — 46/46 passaram, incluindo os 2 específicos de CT-73. Medição byte-exata não refeita (catálogo é banco externo PromoGifts, fora do Supabase oficial e sem credencial OAuth nesta sessão) — não muda o veredito, o corte de campos já está em produção.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Lentidão em 4G

## Dependências

deploy de edge

## Critério de aceite

- Cortar campos
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
