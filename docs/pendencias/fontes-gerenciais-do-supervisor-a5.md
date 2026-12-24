# A5 — Fontes gerenciais do supervisor

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3485
  - O Copiloto do Supervisor (`src/components/admin/SupervisorCopilot.tsx`) passa a receber, por fila, aguardando, em atendimento, SLA estourado, em risco de SLA e espera média (RPC `warroom_queue_stats`, estado atual). Por agente, recebe conversas abertas/capacidade, resolvidas hoje, mediana da 1ª resposta e CSAT (RPC `warroom_agent_today`, dia em SP). Resolvido junto com o IA-117.
  - Falha, `[]` (sem permissão) ou campo `null` viram "não medido", nunca zero. A pergunta não cai se uma RPC falhar.
  - Fora: "motivos de encerramento" e "conversas sem resposta há mais de 1h" — fonte existe (`conversation_closures.close_reason` / `conversation_sla` `first_message_at`/`first_response_at`), ainda não ligada ao copiloto. "Tempo de atendimento" segue sem fonte. O contexto declara isso, e o modelo responde "não disponível" a essas perguntas.
  - Estado segue IMPLEMENTADO: o critério de aceite (métricas reais) não pede essas métricas.
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)

## Descrição e origem

Fontes gerenciais do supervisor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.2 Registro de achados IA-003 / lacunas IA-004 (residuais)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Métricas reais
- **Existe hoje** (evidência da auditoria): Ver IA-117
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Métricas reais
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3485) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3485
