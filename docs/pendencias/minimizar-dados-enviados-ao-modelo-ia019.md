# IA-019 — Minimizar dados enviados ao modelo

- **Estado**: ENTREGUE — ? IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Minimizar dados enviados ao modelo.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Allowlist por finalidade, proteger notas internas, mascarar
- **Existe hoje** (evidência da auditoria): talkx-ai remove telefone/e-mail (talkx-ai/index.ts:13-15); ai-suggest-reply injeta notas internas e campos customizados no prompt (ai-suggest-reply/index.ts:95-113); nenhum mascaramento de CPF/cartão
- **Falta**: Allowlist + mascaramento por capacidade
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Risco LGPD: nota interna/dado pessoal vai a provedor externo

## Dependências

Nenhuma registrada.

## Critério de aceite

- Allowlist por finalidade, proteger notas internas, mascarar
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Entregue (05/12/2026)

O mascaramento (CPF/CNPJ/cartao/credencial) ja existia em `_shared/redact-pii.ts`, aplicado ao que
sai para o provedor em `_shared/ai-generate.ts` (`redactAiMessages`) e no `ai-proxy`. A metade que faltava
? a decisao de QUAL fonte de contexto entrava no prompt ? foi entregue aqui:

- Novo modulo `supabase/functions/_shared/ai-contexto-contato.ts` com a **allowlist por finalidade**
  (`suggest_reply`, `analyze_conversation`, `route_conversation`, `summarize`); finalidade desconhecida
  nao leva contexto de contato (falha fechada).
- **Protecao da nota interna**: `promise` (compromisso/tarefa da equipe) e nota concluida nao vao ao
  modelo; `note`/`fact`/`objection` continuam indo (nada do atendimento foi perdido). `is_pinned` nao
  serve de marca de privacidade ? na tela ele significa "fixada no topo" (`ContactNotes.tsx:29`).
- **Campo personalizado**: bloqueio pelo NOME para dado cadastral/sensivel (CPF/CNPJ/documento, cartao,
  endereco, CEP, nascimento, saude, salario/renda, banco/conta/PIX); valor sempre mascarado.
- `ai-suggest-reply` passou a consultar o banco SO o que a finalidade permite e monta o bloco via
  `blocoContextoContato` (antes buscava e enviava tudo).

Prova: `supabase/functions/ai-suggest-reply/index.test.ts` (bloco IA-019) ? handler real, banco e
provedor falsos: 23/23 casos verdes (`deno test`).

## Conferencia de 13/12/2026
Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.
<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ? IMPLEMENTADO
<!-- origem 4062 --> - **Estado**: é IMPLEMENTADO
<!-- origem 4062 --> é a decisao de QUAL fonte de contexto entrava no prompt é foi entregue aqui:
<!-- origem 4062 -->   serve de marca de privacidade é na tela ele significa "fixada no topo" (`ContactNotes.tsx:29`).
<!-- origem 4062 --> Prova: `supabase/functions/ai-suggest-reply/index.test.ts` (bloco IA-019) é handler real, banco e
