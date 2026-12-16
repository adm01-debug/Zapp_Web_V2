# IA-059 — Retirar dado sensível dos logs

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Retirar dado sensível dos logs.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Redigir tokens, prompts, trechos de conversa
- **Existe hoje** (evidência da auditoria): tests/contracts/log-injection-sanitizacao.contract.test.ts (só injeção); nenhuma redação de PII/CPF em _shared/ai-/ai-proxy
- **Falta**: Redação + retenção + captura excepcional
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Risco LGPD em telemetria

## Dependências

Nenhuma registrada.

## Critério de aceite

- Redigir tokens, prompts, trechos de conversa
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Veredicto — 05/12/2026

**✅ IMPLEMENTADO.**

- **Já existia** (confirmado no código): `_shared/redact-pii.ts` mascarando CPF, CNPJ e cartão; aplicado a **todo** log das edges via `Logger` (`_shared/validation.ts:89`, `JSON.stringify(redactDocumentosValue(entry))`) e ao texto enviado ao provedor (`redactAiMessages`, L-40). Teste de contrato `_shared/redact-pii.test.ts`.
- **Lacuna fechada nesta rodada**: nenhuma redação de **credencial**. Nova `redactSegredos()`, aplicada dentro de `redactDocumentos()` — logo, vale para log, erro de provedor e payload de IA:
  - `Authorization: Bearer <token>`;
  - chave de provedor `sk-…`/`sk-proj-…`/`sk-ant-…`/`rk-…`/`pk-…`;
  - JWT do Supabase (`eyJ…`);
  - `token=…`/`password: …`/`api_key=…`/`secret=…`, em query e em JSON (`"token":"…"`).
- **Testes novos** (`redact-pii.test.ts`): vetores de cada padrão, log comum intacto (sem falso positivo), e um teste de `Logger` provando que bearer, chave e CPF não chegam ao console.

**Não implementado de propósito** — o critério "retenção" depende de política do dono, não de código: quanto tempo os logs do Supabase ficam guardados. A redação já cobre prompt/conversa; reter menos é uma decisão de negócio.

**Validação**: `deno test supabase/functions/_shared/` → **1102 passed, 0 failed**.

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO
