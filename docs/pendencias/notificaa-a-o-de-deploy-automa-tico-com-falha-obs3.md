# OBS-3 — Notificação de deploy automático com falha

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 07 · **Seção**: 3.8 LGPD, backup, observabilidade e segurança operacional

## Descrição e origem

Notificação de deploy automático com falha.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.8 LGPD, backup, observabilidade e segurança operacional).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`NÃO IMPLEMENTADO`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: Alerta/issue em falha
- **Prova de hoje**: .github/workflows/notifica-falha-main.yml existe na main e monitora "Deploy Edge Functions" (linha 14, dentro de `workflows:` na 12), filtra `branches: [main]`, dispara só com `github.event.workflow_run.conclusion == 'failure'` (linha 35) e abre/comenta issue com label falha-main (linhas 60-75). Guardado por contrato de CI: scripts/ci/workflow-contracts.unit.mjs:610-616 falha se o arquivo ou o bloco `workflows:` sumir. Ressalva: o aviso fica dentro do GitHub (issue); canal externo é o escopo do SL-159/E90, não o "Falta" declarado deste item.

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: —
- **Existe hoje** (evidência da auditoria): deploy-functions.yml:1-5 "avisa: operador que disparou"; desde 07/10 dispara em push sem operador
- **Falta**: Alerta/issue em falha
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Edge quebrada em produção sem ninguém avisado

## Dependências

Nenhuma registrada.

## Critério de aceite

- —
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).