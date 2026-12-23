# IA-017 — Allowlist de segredos por provedor

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3502
  - `_shared/ai-provider-egress.ts` ganhou `AI_PROVIDER_SECRET_HOSTS` (secret → hosts) e `validateAiProviderSecretBinding` (hostname exato, https, fail-closed). `ai-generate.ts` e `ai-proxy/index.ts` só leem a chave se o host do endpoint for o do provedor da chave — também no `custom_webhook`/`custom_agent` e no lovable (endpoint fixo).
  - Conferido em produção (só leitura, 01/12): os 3 provedores ativos (GLM `api.z.ai`, OpenRouter `openrouter.ai`, DeepSeek `api.deepseek.com`) casam com o mapa; nenhum `custom_webhook` cadastrado.
  - Fora: vínculo também no banco (CHECK nome↔host) seria DDL; provedor novo exige acrescentar o host no mapa (comentário no código).
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Allowlist de segredos por provedor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Só secrets aprovados vinculados ao destino
- **Existe hoje** (evidência da auditoria): requireSecret lê qualquer Deno.env pelo nome cadastrado (_shared/ai-generate.ts:483-489,565)
- **Falta**: Lista fechada nome↔destino
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Admin pode, por erro, mandar segredo de infraestrutura a terceiro

## Dependências

Nenhuma registrada.

## Critério de aceite

- Só secrets aprovados vinculados ao destino
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3502) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3502
