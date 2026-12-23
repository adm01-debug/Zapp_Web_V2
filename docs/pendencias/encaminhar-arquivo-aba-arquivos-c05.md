# C-05 — Encaminhar arquivo (aba Arquivos)

- **Estado**: IMPLEMENTADO (13/12/2026)
- **Prioridade**: P3
- **Anexo**: 08 · **Seção**: 5. Achados fora dos planos (varredura de código)

## Descrição e origem

Encaminhar arquivo (aba Arquivos).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (5. Achados fora dos planos (varredura de código)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: —
- **Existe hoje** (evidência da auditoria): Botões desabilitados "Disponível em breve" (src/components/inbox/tabs/FileCard.tsx:112-119, FileDetailPanel.tsx:82-84, FilesListView.tsx:116, FilesTableView.tsx:169); ForwardMessageDialog existe para mensagens
- **Falta**: nada — entregue (ver abaixo)
- **Entregue** (conferido na main em 13/12/2026): botão "Encaminhar" ativo nas quatro telas (`src/components/inbox/tabs/FileCard.tsx:185`, `FilesListView.tsx:145`, `FilesTableView.tsx:246`, `FileDetailPanel.tsx:190`) e na barra de seleção (`FilesSelectionBar.tsx:103`, "Encaminhar N"); `FilesTab.tsx:653-660` abre o `ForwardMessageDialog` com `items` e `onForward=handleForwardToTargets`. Provas já na suíte: `__tests__/FileDetailPanel.test.tsx:259` (S52), `__tests__/FilesContent.test.tsx:75` (B3), `__tests__/FileCard.test.tsx:176`.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Retrabalho para reenviar um documento

## Dependências

Nenhuma registrada.

## Critério de aceite

- —
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: NÃO IMPLEMENTADO
<!-- origem 3844 --> - **Falta**: ligar ao diálogo de encaminhar
<!-- origem 3963 --> - **Estado**: NÃO IMPLEMENTADO
<!-- origem 3963 --> - **Falta**: ligar ao diálogo de encaminhar
