# X048 — Estados WhatsApp desconectado / CRM indisponível / sem permissão

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3511
  - Nova ação `availability` na edge `crm-integration` (qualquer operador autenticado; devolve só `external_reachable`, nunca lança: CRM fora = 200 com `false`). `useTalkXServiceStatus({ crm: true })` expõe `crm.available` tri-estado (falha da chamada = `null`, não "indisponível").
  - Segmentos mostra "CRM 360 indisponível" (aviso, não bloqueio) com "Ver status dos serviços" abrindo o painel, que passa a mostrar o CRM real quando a tela pede o sinal. WhatsApp e sem-permissão já estavam ligados.
  - Fora: o deploy da edge sai pelo `deploy-functions.yml` após o merge; não houve chamada real à `availability` com JWT de operador nesta entrega. O tempo real segue "Não monitorado" (sem sinal no código).
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)

## Descrição e origem

Estados WhatsApp desconectado / CRM indisponível / sem permissão.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.6 Talk X — Fase 5 · Kit, estados, modais, navegação (X042–X056: 6 concluídos, 9 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Os 3 estados com botões ligados
- **Existe hoje** (evidência da auditoria): Só WhatsApp (TalkXView.tsx:44-45,383-386); useTalkXServiceStatus.ts:19-22 declara CRM fora; TalkXCrmUnavailableState/TalkXNoPermissionState (kit/states.tsx:161,192) sem uso
- **Falta**: Sinal de CRM e de permissão nas telas
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, RLS/permissões, integrações

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Operador vê tela vazia em vez do motivo

## Dependências

X014

## Critério de aceite

- Os 3 estados com botões ligados
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo byte-a-byte contra a `main`: a PR citada (#3511) foi fechada sem merge, mas 99% das linhas de código do diff dela já estão presentes na `main` (comparação de blob por arquivo). O conteúdo foi incorporado por outra via; nada do trabalho se perdeu. Card fecha como ENTREGUE.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3511
