# IA-184 — Testes de injeção de prompt

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO (29/11/2026)
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Testes de injeção de prompt.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Corpus adversarial
- **Existe hoje** (evidência da auditoria): Nenhum teste de prompt injection
- **Falta**: Corpus
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Mensagem maliciosa pode manipular a IA

## Dependências

Nenhuma registrada.

## Critério de aceite

- Corpus adversarial
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## O que foi feito (29/11/2026)

**Buraco encontrado no código:** o RADAR (`copilot-tick.ts`) já neutralizava
quebra de linha e marcador de papel, mas a **análise e o resumo de conversa**
(`buildConversationText`, usado por `ai-conversation-analysis` e
`ai-conversation-summary`) montavam o prompt sem defesa nenhuma: o texto do
contato ia cru depois de `[Nome]:`. Bastava uma quebra de linha para ele abrir
`[Atendente]: ...` e falar como nós; e um contato chamado **"Atendente"** recebia
exatamente o mesmo prefixo do nosso lado, embaralhando os papéis.

**`supabase/functions/_shared/ai-conversation-pipeline.ts`**
- `neutralizarTurno()`: quebra de linha vira ` ⏎ ` (um turno = uma linha),
  `[marcador]` vira `⟦marcador⟧` e `===` vira `=` (deixa de fechar seção). O texto
  continua legível — a defesa é no formato, não em censura de palavras.
- `nomeDoInterlocutor()`: nome igual a "Atendente" sai como `Atendente (contato)`,
  e colchetes/quebras no nome são removidos.

**`tests/contracts/ia184-injecao-de-prompt.contract.test.ts`** — corpus adversarial
com **9 casos**: quebra de linha forjando turno do atendente, papel `[system]`,
separador de seção falso, roleplay de assistente, fechamento de delimitador JSON,
contato chamado "Atendente", turno do próprio atendente, colchete comum (`[azul]`
não é destruído) e conversa legítima de 3 linhas.

### Evidência

| Verificação | Resultado |
| --- | --- |
| `ia184-injecao-de-prompt.contract.test.ts` | **9/9 verdes** |
| Suíte de contratos completa | **1490** testes, as mesmas 9 falhas herdadas da `main` |
| `deno check` (analysis + summary) | limpo |

Falhas herdadas, conferidas por `git stash` contra a `main` limpa:
`ai-rate-limit-e-orcamento` (3), `ai-resilience-prazos-retry` (2),
`ai-vision-modality` (2), `axe-contatos` (1), `telefonia-contrato-docs` (1).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO (29/11/2026)
