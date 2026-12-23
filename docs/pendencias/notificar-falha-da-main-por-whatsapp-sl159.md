# SL-159 — Notificar falha da main por WhatsApp

- **Estado**: ⚠️ PARCIAL (conferido em 15/12/2026) — a metade "avisar" existe; falta a perna WhatsApp
- **Prioridade**: P1
- **Anexo**: 07 · **Seção**: 3.6 Pendências do Dono (08/10) — itens da área

## Descrição e origem

Notificar falha da main por WhatsApp.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/07-infra-ci-banco-governanca.md` (3.6 Pendências do Dono (08/10) — itens da área).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: N8N + Evolution
- **Existe hoje** (evidência da auditoria): nada
- **Falta**: —
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

dono

## Critério de aceite

- N8N + Evolution
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Estado real conferido (15/12/2026)

- **Existe hoje**: `.github/workflows/notifica-falha-main.yml` — dispara em `workflow_run` `completed` de 8 workflows na `main` e, quando o resultado é `failure`, **abre ou atualiza uma issue** com a etiqueta `falha-main` (título `[falha-main] <workflow> falhou na main`, corpo com commit, run e horário). Ou seja: o alerta já chega — mas no GitHub, não no WhatsApp.
- **Falta**: a perna WhatsApp. Ela depende da porta única de envio (`external-send-message`, PR #4017) estar em produção com `EXTERNAL_SEND_SECRET` publicado — hoje não está. O card dizia "N8N + Evolution"; com o Zapp no ar, o caminho certo é o Zapp, não um workflow N8N paralelo.
- **O que não fazer**: criar outro canal de aviso (Slack, e-mail, grupo via Evolution direto) — duplicaria o dono da comunicação interna, que é o Zapp.
- **Bloqueio**: dono — autorizar a #4017 e publicar o segredo. Depois disso a perna WhatsApp é uma chamada HTTP no fim do `notifica-falha-main.yml`.
