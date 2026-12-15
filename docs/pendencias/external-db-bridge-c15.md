# C-15 — external-db-bridge

- **Estado**: PARCIAL
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 5. Achados fora dos planos (varredura de código)

## Descrição e origem

external-db-bridge.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (5. Achados fora dos planos (varredura de código)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: —
- **Existe hoje** (evidência da auditoria): Edge com allowlist de tabelas, sem nenhum chamador (o front usa external-db-proxy, src/lib/externalProxy.ts:33)
- **Falta**: remover ou usar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Superfície com service role sem uso

## Dependências

Nenhuma registrada.

## Critério de aceite

- —
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reverificacao (13/12/2026)

`grep` por `external-db-bridge` fora da propria pasta retorna zero chamadores: o front usa `external-db-proxy` (`src/lib/externalProxy.ts:33`), e o proxy nao invoca o bridge.

**Nao remover sem antes confirmar chamador externo.** A funcao e `service_role` com allowlist de tabelas (`TABLE_ALLOWLIST`) e de RPCs (`RPC_ALLOWLIST`) em `supabase/functions/external-db-bridge/index.ts:6-20`, o que a torna um ponto de acesso plausivel para automacoes externas (n8n/CRM). O card continua aberto apenas pela decisao "remover ou usar": a resposta correta hoje e **manter e declarar como bridge de terceiros**, nao apagar.
