# IA-094 — Compromisso aprovado → tarefa

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR 3504
  - Cada promessa salva em "Memória da conversa" ganhou o botão "Criar tarefa": abre um rascunho (título = texto da promessa, editável; prazo opcional) e cria a tarefa em Meu trabalho (`PromessaTarefaRascunho.tsx`).
  - Chave idempotente determinística por contato + texto da promessa (`src/lib/tasks/promiseTaskKey.ts`, UUID v5): a mesma promessa não vira duas tarefas do mesmo atendente, nem em outra sessão; o 2º envio avisa "Já existe uma tarefa desta promessa (pode ter sido cancelada)" — a mensagem cita o cancelamento porque a tarefa cancelada some de Meu trabalho e o índice continua barrando.
  - Fora: o cartão "Próxima melhor ação" do CRM 360 segue com a chave por sessão; tarefa cancelada não pode ser recriada da mesma promessa pelo mesmo atendente (o índice não filtra status); dono/vencimento estruturados (IA-093) não entram.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Compromisso aprovado → tarefa.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Rascunho de tarefa deduplicado
- **Existe hoje** (evidência da auditoria): conversation_tasks.client_task_id (IA-047) existe, sem ligação
- **Falta**: Fluxo
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Follow-up manual

## Dependências

IA-093

## Critério de aceite

- Rascunho de tarefa deduplicado
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Complemento (2026-12-05) — ✅ IMPLEMENTADO também a partir da aba Notas

O fluxo da PR 3504 existia só na **Memória da conversa** (`ConversationMemorySection`).
A promessa registrada manualmente em **Notas → Promessas feitas** (que é onde a maior parte
das promessas nasce) não tinha o botão — a mesma promessa tinha dois comportamentos.

- `PromiseItem` ganhou a ação "Criar tarefa desta promessa" (ícone `CheckSquare`).
- Reusa o mesmo `PromessaTarefaRascunho` da PR 3504 — mesma chave idempotente
  `promiseTaskKey(contato, texto da promessa)`, mesmo aviso de duplicidade, mesma tarefa em
  Meu trabalho. Nenhum caminho novo de escrita de tarefa foi criado.
- O rascunho só monta depois do clique e para a nota clicada (um por vez).

**Evidência**: `tsc -b --noEmit` e `eslint` limpos; testes de aba Notas, painel do contato,
`promiseTaskKey` e rascunho: 293/293.

**Continua fora**: ligar o responsável/vencimento estruturados do IA-093 ao dono/prazo da
tarefa criada (hoje a tarefa nasce sem responsável, como na PR 3504).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR 3504
