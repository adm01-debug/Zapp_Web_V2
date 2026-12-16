# L-07 — Mensagem de ausência / horário de atendimento

- **Estado**: IMPLEMENTADO (01/12/2026) — PR <a abrir>
  - 14/12/2026 — o selo canônico de horário (`BusinessHoursBadge`, fonte `useBusinessHoursCheck`) passou a aparecer também no cabeçalho da conversa (`src/components/inbox/chat/ChatPanelHeader.tsx`), não só no painel de detalhes do contato: quem atende pelo chat agora vê "Aberto"/"Fechado" da instância. Coberto por 3 casos em `__tests__/ChatPanelHeader.test.tsx` (aberto, fechado, sem configuração não inventa selo).
  - O envio fora do horário já existia: `sendAwayMessageIfNeeded` (supabase/functions/_shared/evolution-webhook-messages.ts:443, chamado em :1378) decide pela RPC `should_send_away_message` (migration 20261113170200, já aplicada) e registra em `record_away_message`.
  - Esta PR corrige só a tela (src/components/settings/MessagesSettings.tsx), que dizia "Nenhum executor versionado envia esta mensagem": agora descreve as travas reais (fora do horário da aba Horário, 1x/24 h por contato, nunca com atendente, dia sem horário cadastrado não dispara).
  - Fora: envio real NÃO VERIFICADO ponta a ponta — em produção nenhuma conexão tem a ausência ligada (triagem: `away_messages.is_enabled` = 0 linhas). Ligar numa conexão e testar com um número real fica com o dono.
- **Prioridade**: P1
- **Anexo**: 08 · **Seção**: 3.2 Automação, chatbot e atendimento automático

## Descrição e origem

Mensagem de ausência / horário de atendimento.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.2 Automação, chatbot e atendimento automático).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: CSF 23.2–23.3 ✅
- **Existe hoje** (evidência da auditoria): Config por conexão (src/hooks/business/useBusinessHours.ts:46,68); a própria tela admite "Nenhum executor versionado envia esta mensagem automaticamente hoje" (src/components/settings/MessagesSettings.tsx:40-42)
- **Falta**: envio automático fora do horário
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Cliente que escreve fora do expediente fica sem resposta

## Dependências

Nenhuma registrada.

## Critério de aceite

- CSF 23.2–23.3 ✅
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3977 --> - **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR <a abrir>
<!-- origem 3977 --> ## Conferencia de 13/12/2026
<!-- origem 3977 --> Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
