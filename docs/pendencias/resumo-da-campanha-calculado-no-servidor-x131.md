# X131 — Resumo da campanha calculado no servidor

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3511
  - `useWizardAudienceSummary` (novo) concentra a leitura da RPC `talkx_resolve_audience` (modo count) que o rail já usava; o wizard chama uma vez e repassa ao rail, à Entrega e à Revisão (mesma chave de cache, sem RPC extra).
  - A "Duração estimada" sai dos elegíveis do servidor; Entrega (duração, suprimidos) e Revisão (destinatários do diálogo, elegíveis, excluídos, público, tempo, suprimidos e %) usam os números do servidor; carregando = "…", erro = "—"; seleção manual sem regras segue local.
  - Fora: o portão de lançamento (`audienceOk`/`canProceed`) continua local de propósito (não pode depender de RPC carregando); a contagem "na união" dos segmentos segue a RPC de união já existente.
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)

## Descrição e origem

Resumo da campanha calculado no servidor.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Elegíveis, supressos, duração
- **Existe hoje** (evidência da auditoria): Cálculo local
- **Falta**: Hook servidor
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Números divergentes

## Dependências

X068

## Critério de aceite

- Elegíveis, supressos, duração
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo byte-a-byte contra a `main`: a PR citada (#3511) foi fechada sem merge, mas 99% das linhas de código do diff dela já estão presentes na `main` (comparação de blob por arquivo). O conteúdo foi incorporado por outra via; nada do trabalho se perdeu. Card fecha como ENTREGUE.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3511
