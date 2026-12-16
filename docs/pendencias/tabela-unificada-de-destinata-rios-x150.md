# X150 — Tabela unificada de destinatários

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3513
  - `tracking/TalkXRecipientsTable.tsx` virou a tabela única: usa `useTalkXRecipientsPage` (fim do fetch próprio), com filtros controláveis, fonte externa (`source`), ações por linha e linha extra de contato; a tela Em andamento segue no modo autônomo com polling de 15 s.
  - O Monitor (`TalkXLiveMonitor.tsx`) passou a usar a mesma tabela: ganhou busca por nome/telefone e "Carregar mais"; a ação de linha agora invalida `['talkx-recipients-page', campaignId]` (antes invalidava uma chave que nenhuma consulta usava).
  - Fora: sem DDL (a RPC já existia). A busca não tem debounce (igual à tabela anterior).
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)

## Descrição e origem

Tabela unificada de destinatários.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.12 Talk X — Fase 11 · Acompanhar campanha (X140–X160: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Busca/filtro/paginação
- **Existe hoje** (evidência da auditoria): Tabelas locais
- **Falta**: Componente
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X141

## Critério de aceite

- Busca/filtro/paginação
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo byte-a-byte contra a `main`: a PR citada (#3513) foi fechada sem merge, mas 100% das linhas de código do diff dela já estão presentes na `main` (comparação de blob por arquivo). O conteúdo foi incorporado por outra via; nada do trabalho se perdeu. Card fecha como ENTREGUE.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3513
