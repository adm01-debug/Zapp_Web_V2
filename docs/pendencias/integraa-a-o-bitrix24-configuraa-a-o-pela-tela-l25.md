# L-25 — Integração Bitrix24 (configuração pela tela)

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3519
  - Saída escolhida: "retirar os campos". A tela não pede mais URL/domínio (eram ignorados); o card virou "Configuração no servidor" e explica que a URL é guardada no servidor (segredo `BITRIX_WEBHOOK_URL` da edge) e cadastrada pelo administrador.
  - "Testar Conexão" fica sempre habilitado, chama `bitrix-api` e mostra na tela (e no toast) a mensagem real da edge, lida do corpo do erro via `parseEdgeError` (ex.: segredo não configurado); 403/401 viram texto em PT-BR. "Sync bidirecional" virou "Importar contatos do Bitrix24", o único fluxo com entrada na UI.
  - Fora: persistir a config pela tela (exigiria tabela/cofre e segredo do dono). Se `BITRIX_WEBHOOK_URL` está cadastrado em produção: NÃO VERIFICADO.
- **Prioridade**: P2

- **CANCELADO em 2026-12-21** (Onda 1 do plano `docs/audits/PLANO_REMOCAO_BITRIX24_2026-11-28.md`): a tela e a Edge `bitrix-api` saíram do código, o cartão do Hub foi removido e `BITRIX_WEBHOOK_URL` saiu da superfície de segredos. A implementação de 01/12/2026 fica registrada no histórico abaixo.
- **Anexo**: 08 · **Seção**: 3.6 Contatos, CRM e Catálogo

## Descrição e origem

Integração Bitrix24 (configuração pela tela).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.6 Contatos, CRM e Catálogo).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: CSF 30.5 "bidirecional" ✅
- **Existe hoje** (evidência da auditoria): URL/domínio digitados ficam só em useState e são ignorados; o teste chama a Edge com o segredo do servidor (src/components/integrations/BitrixIntegrationView.tsx:13-14,28-30)
- **Falta**: persistir/validar config ou retirar os campos
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Admin acha que configurou e não configurou

## Dependências

segredo BITRIX_WEBHOOK_URL

## Critério de aceite

- CSF 30.5 "bidirecional" ✅
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo byte-a-byte contra a `main`: a PR citada (#3519) foi fechada sem merge, mas 100% das linhas de código do diff dela já estão presentes na `main` (comparação de blob por arquivo). O conteúdo foi incorporado por outra via; nada do trabalho se perdeu. Card fecha como ENTREGUE.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3519
