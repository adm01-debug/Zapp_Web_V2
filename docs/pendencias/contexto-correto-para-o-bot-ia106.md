# IA-106 — Contexto correto para o bot

- **Estado**: ENTREGUE (reverificado em 14/12/2026)
- **Prioridade**: P3
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Contexto correto para o bot.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Histórico autorizado ordenado
- **Existe hoje** (evidência da auditoria): Últimas 15 mensagens por conexão (chatbot-l1/index.ts:133)
- **Falta**: Evidências verificáveis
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

- Histórico autorizado ordenado
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 14/12/2026

A lacuna ("evidencias verificaveis") nao existe mais:

- `supabase/functions/chatbot-l1/index.ts:225-238` — o historico e da CONEXAO da mensagem
  (`eq('whatsapp_connection_id', connectionId)`): o mesmo contato por numeros diferentes nao
  mistura conversa no prompt.
- `:240-250` — a mensagem de entrada ja gravada em `messages` e descartada da duplicacao
  (IA-106 explicito no comentario) e o historico vai em ordem cronologica ao modelo.
- `:203-218` — cada artigo da base entra com tag de citacao e VERSAO (`citationTag` +
  `updated_at` lido de `id`), entao a citacao e verificavel contra a versao vigente.

Nenhuma linha alterada: o codigo ja entregue cobre o criterio.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
