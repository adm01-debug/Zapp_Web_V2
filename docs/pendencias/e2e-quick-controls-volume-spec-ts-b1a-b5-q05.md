# Q05 — E2E quick-controls-volume.spec.ts (B1–B5)

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 12/12/2026)
- **Prioridade**: P3
- **Anexo**: 06 · **Seção**: 3.5 Controles de volume da sidebar (S01–S50) e Volume de mídia (E01–E50)

## Descrição e origem

E2E quick-controls-volume.spec.ts (B1–B5).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.5 Controles de volume da sidebar (S01–S50) e Volume de mídia (E01–E50)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Spec novo cobrindo toque, roda, dicas
- **Existe hoje** (evidência da auditoria): só e2e/media-volume.spec.ts (clique abre painel, persistência)
- **Falta**: ~~Cobrir toque (B2), roda (B5), dicas (B3)~~ — fechado 12/12/2026: `e2e/quick-controls-volume.spec.ts` tem casos explícitos para B2, B3 e B5.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Regressão de usabilidade pode voltar

## Dependências

Nenhuma registrada.

## Critério de aceite

- Spec novo cobrindo toque, roda, dicas
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reverificação 12/12/2026

**IMPLEMENTADO** — `e2e/quick-controls-volume.spec.ts` cobre os cinco bugs: B1 mouse, B2 toque (`page.touchscreen` + `hasTouch`, "B2: no TOQUE o painel abre e NÃO fecha ao soltar o dedo"), B3 dicas nos 6 botões, B4 restauração do volume e B5 roda do mouse ("B5: a roda do mouse só ajusta o volume com o painel ABERTO").

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 12/12/2026)
