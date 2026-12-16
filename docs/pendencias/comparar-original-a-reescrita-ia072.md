# IA-072 — Comparar original × reescrita

- **Estado**: ENTREGUE — IMPLEMENTADO (01/12/2026) — PR #3503
  - "Reescrever com IA" (AIRewriteButton, usado no compositor do inbox desktop/mobile e no chat interno) agora guarda a versão anterior: botão "Desfazer reescrita" (descartado com aviso se o campo foi editado depois) e "Comparar com o original" com diff por palavras (removido riscado, incluído destacado), em `src/lib/textDiff.ts` + `AITextDiffPreview.tsx`, sem dependência nova.
  - Fora: o AIEnhanceButton (que já tinha desfazer) não ganhou o "Comparar" — ele só é montado em testes (ChatMessageInput não é importado em produção). No desktop o botão vive no popover "⋯ Mais"; fechar o popover descarta o desfazer. Campo esvaziado (mensagem enviada ou apagada) também descarta, para os controles não voltarem na mensagem seguinte.
- **Prioridade**: P2
- **Anexo**: 02 · **Seção**: 3.1 Plano IA 200 etapas — itens pendentes

## Descrição e origem

Comparar original × reescrita.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/02-ia-dashboard.md` (3.1 Plano IA 200 etapas — itens pendentes).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Diff, versão anterior e desfazer
- **Existe hoje** (evidência da auditoria): Desfazer só no Enhance (AIEnhanceButton.tsx:47,83); Rewrite sem desfazer; sem diff
- **Falta**: Diff + desfazer em todos
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Atendente perde o texto original

## Dependências

Nenhuma registrada.

## Critério de aceite

- Diff, versão anterior e desfazer
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo automatico do ledger contra a `main`: a PR citada no estado (#3503) esta **MERGED** no GitHub, portanto o codigo esta na `main` e o card fecha como ENTREGUE. Nenhuma linha de producao foi alterada por esta conferencia.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (01/12/2026) — PR #3503
