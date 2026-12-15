# IA-016 — Restringir destinos de rede

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3502 (parcial: texto + redirect)
  - O dispatch (`ai-generate.ts`, `ai-proxy/index.ts`) valida `api_endpoint` com `validateAiProviderEndpoint` (https, sem credencial, sem IP literal/privado, porta padrão, sem host interno) e falha como `ProviderConfigError` antes de qualquer fetch; os adaptadores `callOpenAICompatible`/`callCustomWebhook` repetem a guarda e usam `redirect: "manual"` (3xx volta como erro permanente, sem seguir nem repassar a chave).
  - Fora: validação por DNS resolvido/rede privada por resolução (`validatedAiFetch`) continua desligada até haver prova de `Deno.resolveDns` no Edge Runtime.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Restringir destinos de rede.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Camada de DNS: parada de propósito, não esquecida (conferido em 02/12/2026)

Uma auditoria apontou `validatedAiFetch` (`supabase/functions/_shared/ai-provider-egress.ts:370`)
como função órfã — o que é verdade: `grep` fora de `__tests__` acha só a definição. Mas **não é
trabalho esquecido**, e o motivo está escrito no próprio módulo, `ai-provider-egress.ts:100-109`:

> *"Texto apenas (sem DNS): é o mesmo nível de verificação que `media-egress` usa em produção, e
> não depende de `Deno.resolveDns` — API INSTÁVEL do Deno que o Supabase Edge Runtime não expõe
> por flag, onde a checagem por DNS falharia em toda chamada e derrubaria a IA inteira
> (fail-closed). A validação por DNS resolvido (`validatedAiFetch`) fica pronta no módulo e entra
> quando houver prova de `Deno.resolveDns` no runtime."*

Ou seja: ligar a guarda hoje **quebraria toda a IA em produção**, porque `Deno.resolveDns` não
existe no Edge Runtime e a guarda é fail-closed. A função fica pronta no módulo, com teste
próprio (`_shared/__tests__/ai-provider-egress.test.ts`), esperando a condição declarada.

O que ESTÁ ativo e cobre o risco principal por texto, sem DNS:
`validateAiProviderEndpoint` + `assertAiProviderEndpoint` (https obrigatório, sem credencial na
URL, sem IP literal nem rede privada, porta padrão, sem host interno) em
`ai-generate.ts:556-562`, `:627`, `:654`, `ai-proxy/index.ts:118`, `ai-providers.ts:134` e `:191`,
com `redirect: "manual"` em `:169` e `:218`. E o vínculo credencial↔host do IA-017
(`AI_PROVIDER_SECRET_HOSTS`), que impede a chave de um provedor de sair para o endpoint de outro.

**Condição para reabrir**: prova de que `Deno.resolveDns` responde no Supabase Edge Runtime. Até
lá, "ligar o `validatedAiFetch`" não é pendência — é regressão.

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Política de egress (HTTPS, DNS, redirect, rede privada) em toda chamada
- **Existe hoje** (evidência da auditoria): _shared/media-egress.ts (mídia de webhook); adaptadores de IA fazem fetch(params.endpoint) sem política (_shared/ai-providers.ts:157,201)
- **Falta**: Egress nos adaptadores de provedor
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions, integrações, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Config errada de provedor pode enviar dados/chave a host interno

## Dependências

Nenhuma registrada.

## Critério de aceite

- Política de egress (HTTPS, DNS, redirect, rede privada) em toda chamada
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3502) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3502 (parcial: texto + redirect)
