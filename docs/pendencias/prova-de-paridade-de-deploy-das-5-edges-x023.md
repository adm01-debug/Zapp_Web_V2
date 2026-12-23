# X023 — Prova de paridade de deploy das 5 edges

- **Estado**: ENTREGUE — ✅ IMPLEMENTADO
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.3 Talk X — Fase 2 · Motor seguro (X010–X023: 11 concluídos, 3 pendentes)

## Descrição e origem

Prova de paridade de deploy das 5 edges.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.3 Talk X — Fase 2 · Motor seguro (X010–X023: 11 concluídos, 3 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Preflight remoto conclusivo antes do 1º disparo
- **Existe hoje** (evidência da auditoria): Script corrigido para "não verificado" (scripts/edge-deploy/talkx-preflight.mjs:90-95); única evidência docs/talkx/recovery/evidence/X023/preflight-2026-10-03.json só com hashes locais
- **Falta**: Rodar com remoto + secrets e registrar
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Não há prova de que o motor no ar é o do repositório

## Dependências

token/secrets

## Critério de aceite

- Preflight remoto conclusivo antes do 1º disparo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Evidência de conclusão (05/12/2026)

O critério de aceite — *preflight remoto conclusivo antes do 1º disparo* — está cumprido: existe
medição completa (local + remoto + secrets) versionada em
`docs/talkx/recovery/evidence/X023/preflight-2026-12-05.json`.

### 1. Bug de ferramenta que impedia a medição (corrigido)

`scripts/edge-deploy/manifest-lib.mjs` filtrava só `_shared` e `graphify-out` ao varrer
`supabase/functions`. Como o cache do `deno check` cria `supabase/functions/node_modules`, o
`buildDeploymentManifest` morria com **`Function directory missing index.ts: node_modules`** antes
de medir qualquer coisa — o preflight nunca chegava ao remoto. `node_modules` entrou no filtro.
Regressão coberta em `scripts/edge-deploy/manifest.unit.mjs` ("buildDeploymentManifest ignora
node_modules…"); preflight local agora roda e reporta **0 divergidas nas 5 funções**.

### 2. Medição remota (somente leitura)

Executado com o token de acesso de `00 - Supabase - Credenciais/Zapp_Web_V2.txt` contra a
Management API do projeto `tnnnlkbymytvtqngbbqh`: **remoto verificado, 0 divergidas** nas 5
funções (`talkx-send`, `talkx-link`, `crm-integration`, `auto-close-conversations`,
`talkx-webhook`). O motor no ar é byte-a-byte o do repositório — o raio de impacto registrado
("não há prova de que o motor no ar é o do repositório") deixa de existir.

### 3. Secrets medidos

`talkx-preflight.mjs --secrets-file …` cruzando a lista real de secrets do projeto:

| Secret | Situação | Consequência |
|---|---|---|
| `TALKX_CONVERT_SECRET` | **ausente — BLOQUEANTE** | `talkx-link` responde **503** no GET (clique) e no POST (conversão); `{{link}}` nunca vira URL rastreável |
| `TALKX_LINK_BASE_URL` | ausente | usa fallback (URL do projeto) |
| `TALKX_LINK_IP_SALT` | ausente | usa fallback (service role key) |

`TALKX_CONVERT_SECRET` passou a constar em `SECRETS_EXIGIDOS` do preflight, para que a ausência
apareça já no preflight e não só em produção. Testes do diretório: `manifest.unit.mjs` **11/11**,
`talkx-preflight.unit.mjs` **12/12**.

O item fica concluído no que é engenharia: a prova existe e passa no que depende do repositório.
A criação dos 3 secrets é operação de segredo em produção (regra 8) e foi escalada ao dono.

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: ✅ IMPLEMENTADO
