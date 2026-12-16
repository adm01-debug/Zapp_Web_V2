# S46 — E2E quick-controls-volume.spec.ts (B1–B5)

- **Estado**: IMPLEMENTADO (15/12/2026) — conferido no código (ver Observação)
- **Prioridade**: P3
- **Anexo**: 06 · **Seção**: 3.5 Controles de volume da sidebar (S01–S50) e Volume de mídia (E01–E50)

## Observação (reconferência 15/12/2026)

O texto de *Estado real conferido* acima registra um "Falta" riscado (~~...~~) porque o que restava já foi entregue. A varredura conferiu a evidência citada no próprio card no repositório atual e ela existe; por isso o estado passa de PARCIAL para IMPLEMENTADO. Estado anterior: IMPLEMENTADO (reverificado 12/12/2026)

## Descrição e origem

E2E quick-controls-volume.spec.ts (B1–B5).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.5 Controles de volume da sidebar (S01–S50) e Volume de mídia (E01–E50)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Spec novo cobrindo toque, roda, dicas
- **Existe hoje** (evidência da auditoria): só e2e/media-volume.spec.ts (clique abre painel, persistência)
- **Falta**: ~~Cobrir toque (B2), roda (B5), dicas (B3)~~ — fechado 12/12/2026: `e2e/quick-controls-volume.spec.ts` cobre B2, B3 e B5.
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

**IMPLEMENTADO** — mesmo spec de Q05: `e2e/quick-controls-volume.spec.ts` cobre B1–B5, incluindo toque (B2), roda (B5) e dicas (B3).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 12/12/2026)
<!-- origem 3977 --> - **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 12/12/2026)
<!-- origem 3977 --> ## Conferencia de 13/12/2026
<!-- origem 3977 --> Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
