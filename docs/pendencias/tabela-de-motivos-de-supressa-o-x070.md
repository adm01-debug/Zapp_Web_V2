# X070 — Tabela de motivos de supressão

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3513
  - Banco já estava pronto (migrations 20261108100000 e 20261112172000, aplicadas em produção). A tela passou a ler `talkx_suppression_reasons` (hook `useTalkXSuppressionReasons`): o seletor do Adicionar lista os motivos ativos + "Outro" e grava `reason_code` (origem LGPD continua gravando `lgpd`).
  - "Gerenciar motivos" (`suppression/SuppressionReasonsDialog.tsx`) lista o catálogo com uso por `reason_code`, marca "Sistema" e deixa admin/supervisor criar, renomear e desativar/reativar os motivos que não são do sistema; demais perfis só leem; erro no catálogo cai nos 6 motivos do sistema, sem escrita.
  - Fora: o modal "Editar motivo e expiração" continua com os 6 motivos do sistema (mostra o motivo customizado atual da linha, mas não lista os demais do catálogo).
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)

## Descrição e origem

Tabela de motivos de supressão.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.7 Talk X — Fase 6 · Capacidades novas do motor (X057–X076: 1 concluído, 19 pendentes)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: talkx_suppression_reasons
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: Migration
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Motivos fixos, não editáveis

## Dependências

Nenhuma registrada.

## Critério de aceite

- talkx_suppression_reasons
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo byte-a-byte contra a `main`: a PR citada (#3513) foi fechada sem merge, mas 100% das linhas de código do diff dela já estão presentes na `main` (comparação de blob por arquivo). O conteúdo foi incorporado por outra via; nada do trabalho se perdeu. Card fecha como ENTREGUE.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3513
