# IA-100 — Passagem de atendimento com evidências

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3492
  - O diálogo "Transferir" do painel do contato (HandoffDialog) monta um briefing automático com a `conversation_memory` (resumo, promessas, pendências, fatos e objeções, até 5 itens por lista). Tem os estados carregando, erro com nova tentativa e vazio, e o checkbox "Anexar briefing à nota", que vem ligado.
  - O briefing vai para a nota interna (`contact_notes`) junto com o comentário. Sem comentário, a nota fica "Transferido." + briefing. A RPC `transfer_conversation` continua recebendo só o comentário.
  - TransferDialog do chat **também** passa a anexar o briefing (fechado em 06/12/2026):
    recebe `contactId`, lê a `conversation_memory` só com o diálogo aberto e só em conversa única
    (`scope='single'`; no lote não existe contato único), mostra o texto com os estados
    carregando/sem memória/erro e o checkbox "Anexar briefing à nota". O texto entra no `p_note`
    da RPC `transfer_conversation`, abaixo da mensagem do atendente. Sem memória e sem mensagem,
    a RPC recebe `undefined` — nada de nota em branco.
  - Continua de fora: a evidência por mensagem e o dono/prazo dos compromissos dependem do IA-093.
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Passagem de atendimento com evidências.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Briefing automático na transferência
- **Existe hoje** (evidência da auditoria): HandoffDialog só tem comentário livre (src/components/inbox/collaboration/HandoffDialog.tsx:17)
- **Falta**: Gerar briefing na transferência
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Novo atendente começa sem contexto

## Dependências

IA-093

## Critério de aceite

- Briefing automático na transferência
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3492) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3492
