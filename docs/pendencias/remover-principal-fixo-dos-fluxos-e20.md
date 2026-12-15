# E20 — Remover 'PRINCIPAL' fixo dos fluxos

- **Estado**: PARCIAL
- **Em andamento**: PR #3909 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P2
- **Anexo**: 05 · **Seção**: 3.7 Multi-conexão Evolution GO (50)

## Descrição e origem

Remover 'PRINCIPAL' fixo dos fluxos.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.7 Multi-conexão Evolution GO (50)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: —
- **Existe hoje** (evidência da auditoria): Fallbacks pelo nome padrão ainda existem (evolution-send.ts:66-68)
- **Falta**: Limpeza após E16/E18/E23 (reverificado 10/12/2026 — confirmado PARCIAL: fallback para a instância PRINCIPAL ainda existe em evolution-send.ts:58-87 (comentário no próprio código confirma que é temporário até E21). Dependências E16/E23 já ✅ JÁ PRONTO; E18 (message-delivery) já corrigido (#2496), mas grep em evoFetch( mostra ~11 outros call-sites que ainda não passam instanceToken (webhook-messages, sync-actions, multiplix-send, workers de mídia, diagnostic, health). Decisão do dono: ordem/escopo de migração dos consumidores restantes antes de remover os secrets globais — remover agora sem auditar cada um quebra envios ativos pela conexão PRINCIPAL em produção (mesmo risco que o próprio E21 descreve como BLOCKED_TECHNICAL).)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

E16

## Critério de aceite

- —
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).