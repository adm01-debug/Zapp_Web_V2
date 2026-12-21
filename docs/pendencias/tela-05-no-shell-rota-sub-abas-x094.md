# X094 — Tela 05 no shell (rota, sub-abas)

- **Estado**: ENTREGUE em 13/12/2026
- **Prioridade**: P3
- **Anexo**: 01 · **Seção**: 3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)

## Descrição e origem

Tela 05 no shell (rota, sub-abas).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: talkxTemplateRoute
- **Existe hoje** (evidência da auditoria): Editor dentro da aba
- **Falta**: Rota/sub-abas
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Implementação — 13/12/2026

- **Gap da auditoria (12/10)**: "Editor dentro da aba" — o link do template não abria a tela 05.
- **Hoje**: o editor da tela 05 vive no endereço. `src/components/talkx/talkxTemplateRoute.ts:42` (`parseTalkXTemplateRoute`) e `:84` (`formatTalkXTemplateRoute`) leem e gravam `?view=talkx&tab=templates&template=<id|new>&ttab=conteudo|ab|historico`; `src/components/talkx/TalkXTemplates.tsx:130` monta o estado a partir do endereço, `:222` e `:245` reabrem/normalizam. O F5 mantém a tela e voltar/avançar fecha e reabre.
- **Teste que prova**: `src/components/talkx/__tests__/talkxTemplateRoute.test.ts` — id válido, `ttab` válido, `ttab` desconhecido rejeitado, ausência de `template=` devolvendo `route: null`.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Link do template não abre

## Dependências

Nenhuma registrada.

## Critério de aceite

- talkxTemplateRoute
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3963 --> - **Estado**: PARCIAL
