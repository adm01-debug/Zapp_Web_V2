# 182 — Testes reais, contratos de provedor, isolamento, concorrência

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3509
  - `tests/contracts/ai-provider-matrix.contract.test.ts` (180 casos, sem rede): os 3 adaptadores × 9 status × 3 corpos (válido, sem `choices`, não-JSON), com e sem prazo, provam repasse fiel + classe de `classifyFailure`; o despacho `generateWithRouting` é provado em sucesso, 200 não-JSON, 200 sem `choices`, 4xx (`request_error`, sem retry), 5xx/408/429 (`error`, 3 tentativas), rede (502) e prazo (504/`TIMEOUT`), com orçamento liberado/liquidado e `fallbackUsed`/`model_substituted` falsos.
  - Fora: fallback com `allow_fallback` e troca de modelo pela allowlist já tinham contrato próprio (`ai-fallback-and-test`, `ai-routing`); "200 sem `choices`" fica fixado como `ok:true` (quem decide é o consumidor) — mudar isso altera todos os consumidores.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Testes reais, contratos de provedor, isolamento, concorrência.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## O teste estava VERMELHO e nenhum CI rodava (corrigido em 02/12/2026)

O arquivo `tests/contracts/ai-provider-matrix.contract.test.ts` existe desde o #3509, mas na
`main` de 02/12/2026 ele reprovava: **14 falharam, 166 passaram**. Todo o bloco "(B)
generateWithRouting: desfecho do provedor" caía porque o provedor dublado usava
`api_key_secret_name: 'OPENAI_API_KEY'` com `api_endpoint: 'https://provedor.teste/...'`, e o
vínculo credencial↔host do IA-017 (`a31a563c3`, #3502, 01/12 04:29 — **antes** do merge deste
teste em `efa252dc4`, #3509, 01/12 06:07) faz `requireSecret` (`ai-generate.ts:574-577`) lançar
`ProviderConfigError` antes do despacho. Os 14 casos mediam a recusa de configuração, não o
desfecho do provedor: status 500 onde se esperava 400/401/404/422/408/429/503/502/504, e 0
tentativas onde se esperava 3.

A quebra passou em silêncio porque **nenhum job de CI roda `tests/contracts`**: o `unit-tests`
(`ci.yml:109`) usa o config padrão do vitest, que não cobre `vitest.contracts.config.ts`, e o
`edge-contracts` roda `deno test` só em `supabase/functions`. A suíte inteira — **101 arquivos,
1.690 testes** — era invisível, e tinha 19 testes vermelhos em 13 arquivos.

- Dublê corrigido e suíte toda verde: PR #3541 (101 arquivos, 1.690 testes, 0 falhas).
- Job de CI que passa a rodar a suíte: PR #3542 (**aguardando o dono**, mexe em workflow).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Matriz completa
- **Existe hoje** (evidência da auditoria): Muitos contratos em tests/contracts/ai-.ts
- **Falta**: Completar matriz
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

Nenhuma registrada.

## Critério de aceite

- Matriz completa
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3509) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3509
