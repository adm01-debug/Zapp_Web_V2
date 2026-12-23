# X121 — 3 confirmações gravadas + quem lançou

- **Estado**: ENTREGUE — IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)

## Descrição e origem

3 confirmações gravadas + quem lançou.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: launch_confirmations + RPC
- **Existe hoje** (evidência da auditoria): launched_by gravado no start (20261003172707…:124); só consentimento persiste
- **Falta**: Migration
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Implementado (verificado no codigo e no banco local)

- **Banco (ja existia)** — `supabase/migrations/20261009230001_n099_talkx_confirm_launch.sql`: colunas `launch_confirmations`, `launch_confirmed_by`, `launch_confirmed_at` e RPC `confirm_talkx_campaign_launch(uuid, bigint, jsonb)`, que exige admin/supervisor + as tres confirmacoes + revisao atual.
- **O que faltava** — ninguem chamava a RPC. `confirm_content`/`confirm_suppression` viviam so no estado do React e nunca chegavam ao banco.
- **UI** — `src/components/talkx/useCampaignEditor.ts` (`confirmLaunch`): ao agendar ou lancar, grava as tres confirmacoes com o perfil do usuario ANTES de disparar. Se a gravacao falhar (campanha mudou = 40001), a campanha nao sai.

**Verificacao real (Postgres 16 local, N099 aplicada + stub de `auth.uid()`)**: confirmacao incompleta → `22023`; revisao velha → `40001`; caminho feliz grava `{"consent":true,"content":true,"suppression":true}` com `launch_confirmed_by` preenchido, `launch_confirmed_at` e `revision` 7→8. `useCampaignEditor.test.tsx`: 88 testes verdes, incluindo os 2 novos (grava as tres / nao inicia se a gravacao falhar).

## Camadas afetadas

banco, functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sem trilha de quem confirmou o quê

## Dependências

X120

## Critério de aceite

- launch_confirmations + RPC
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO
