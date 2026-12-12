# SL-104 — UPDATE "marcar como lido" 551 ms

- **Estado**: NÃO IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 07 · **Seção**: 3.7 Segunda leva — CI/DevOps, Performance e seleção infra/segurança (status do TSV é de 07/10; abaixo o estado no código)

## Descrição e origem

UPDATE "marcar como lido" 551 ms.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.7 Segunda leva — CI/DevOps, Performance e seleção infra/segurança (status do TSV é de 07/10; abaixo o estado no código)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Remover REPLICA IDENTITY FULL de messages
- **Existe hoje** (evidência da auditoria): nenhuma migration altera messages (só email_messages/whisper/team_messages)
- **Falta**: Avaliar e ajustar (reverificado 10/12/2026 — confirmado: messages continua REPLICA IDENTITY FULL em produção. Decisão já foi tomada e fechada formalmente em 26/09/2026 (PR #814, docs/audits/slow-queries-2026-09.md) — manter FULL é necessário hoje porque o filtro server-side do Realtime (contact_id=eq... em useMessages.ts:350, sobre evento DELETE) só funciona com contact_id na replica identity, e contact_id não é a PK. Existe um 3º caminho técnico (REPLICA IDENTITY USING INDEX) não validado contra o Realtime real da Supabase (sandbox sem stack Realtime) — reverter a decisão de 26/09 sem essa validação arrisca quebrar a sincronização de exclusão de mensagens em produção. Caminho técnico documentado no diff_proposto desta investigação, não aplicado.)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Marcar conversa como lida lento

## Dependências

trilha de banco

## Critério de aceite

- Remover REPLICA IDENTITY FULL de messages
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).