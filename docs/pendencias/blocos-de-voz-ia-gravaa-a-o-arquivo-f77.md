# F77 — Blocos de voz IA / gravação / arquivo

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

Blocos de voz IA / gravação / arquivo.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Player com asset real
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: Tudo (reverificado 10/12/2026 — `blockCount` fixo em 0/1 em `MultiplixView.tsx:419`, `blocks.upsert` sem chamador no front; depende de F65/F66, e F66 está 🔒 bloqueado por decisão de custo do dono — `docs/audits/backlog-reverificado-2026-12-05.md:1422-1424`)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sem áudio personalizado

## Dependências

F65

## Critério de aceite

- Player com asset real
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).