# F78 — N × M sempre visível + autosave

- **Estado**: PARCIAL
- **Em andamento**: PR #3850 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

N × M sempre visível + autosave.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Contagem + autosave no servidor
- **Existe hoje** (evidência da auditoria): Contagem (MultiplixComposerDialog.tsx:123); sem autosave
- **Falta**: Autosave (reverificado 10/12/2026 — contagem N×M já existe; autosave de fato não existe, só salvamento manual via botão. O diálogo citado pelo doc foi removido e absorvido pela tela inline `MultiplixView.tsx` (adjudicação registrada). Decisão de produto: desenhar a cadência de autosave — intervalo, o que acontece se falhar, UX de "salvando…".)
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Perda de rascunho

## Dependências

Nenhuma registrada.

## Critério de aceite

- Contagem + autosave no servidor
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reverificação 12/12/2026

- Implementação aberta: PR #3850 (`feat(multiplix): rascunho salvo passa a se autosalvar (F78)`).
- Continua **PARCIAL** até a #3850 entrar. Não reimplementar.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3970 --> - **Em andamento**: PR #3850 (trata deste item; conferir o estado antes de refazer)
