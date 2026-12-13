# L-44 — Eventos Evolution STATUS_INSTANCE, LOGOUT_INSTANCE, SEND_MESSAGE_UPDATE

- **Estado**: NÃO IMPLEMENTADO
- **Em andamento**: PR #3927 (trata deste item; conferir o estado antes de refazer)
- **Estado**: IMPLEMENTADO (13/12/2026 — PR #3927)
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 3.9 Telefonia e webhooks

## Descrição e origem

Eventos Evolution STATUS_INSTANCE, LOGOUT_INSTANCE, SEND_MESSAGE_UPDATE.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.9 Telefonia e webhooks).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: EVOLUTION_WEBHOOKS_DOCUMENTATION §1.2 (26 ativos)
- **Existe hoje** (evidência da auditoria): Dispatcher trata 23 (supabase/functions/evolution-webhook/index.ts:215-323); esses 3 não aparecem
- **Falta**: handlers (ou desativar no webhook)
- **Implementado em 13/12/2026** (PR #3927): ramos `status.instance` e `logout.instance` no roteador repassam para `handleConnectionUpdate` (logout força `status=close` + `reason=loggedOut`, desconexão terminal já prevista no handler). `SEND_MESSAGE_UPDATE` normaliza para `send.message.update`; o efeito já é tratado por `send.message`/`messages.update`, sem ramo novo. Provas: `supabase/functions/evolution-webhook/index.test.ts` (2 testes, status gravado = `disconnected`) e a enumeração SL-149 em `evolution-webhook-event-coverage.test.ts`.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions, integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Logout remoto do número pode passar despercebido

## Dependências

Nenhuma registrada.

## Critério de aceite

- EVOLUTION_WEBHOOKS_DOCUMENTATION §1.2 (26 ativos)
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).