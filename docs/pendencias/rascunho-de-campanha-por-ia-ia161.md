# IA-161 — Rascunho de campanha por IA

- **Estado**: PARCIAL — banco, trilha e reescrita prontos; falta o rascunho completo de campanha
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Rascunho de campanha por IA.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): BLOQUEADO.
- **Planejado**: Gerar rascunho no editor
- **Existe hoje** (evidência da auditoria): Edge talkx-ai (supabase/functions/talkx-ai/index.ts:1-28) sem tabela talkx_ai_requests (ausente em migrations/types) e sem consumidor em src/
- **Entregue** (PR #3327, 22/11/2026): DDL de `talkx_ai_requests` + as 2 chaves de `talkx_settings` (`20261122200000_x076_talkx_ai_requests.sql`); hook consumidor `src/hooks/talkx/useTalkxAi.ts` com os 10 motivos de recusa traduzidos; botão “Variação por IA” no rodapé do editor do `TalkXCampaignWizard`, que só aplica a reescrita se todas as variáveis `{{...}}` sobreviverem.
- **Falta**: gerar rascunho completo de campanha (hoje a IA reescreve a mensagem, não monta a campanha inteira). A migration já está aplicada em produção e reconciliada no ledger (evidência em X076). (reverificado 10/12/2026 — confirmado: talkx-ai só tem 3 kinds (insight_text/message_variation/segment_suggestion), message_variation reescreve texto sem mudar sentido, nenhum monta campanha completa (segmento+mensagem+mídia+agendamento). Reauditoria de 28/11/2026 já registrava o mesmo gap. Decisão do dono: desenhar o novo kind de geração de campanha (schema do pedido em linguagem natural, como popular segmento/mídia/agendamento a partir dele).)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Recurso existe só no backend, inoperante

## Dependências

DDL da "trilha de banco" do TalkX

## Critério de aceite

- Gerar rascunho no editor
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).