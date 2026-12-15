# ARQ-NP3 — Política D2 ("só dentro do ZAPP") nas bolhas do chat

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 06 · **Seção**: 3.1 Arquivos — redesign 50 etapas (01/10) e "Próximos passos"

## Descrição e origem

Política D2 ("só dentro do ZAPP") nas bolhas do chat.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/06-inbox-arquivos-design.md` (3.1 Arquivos — redesign 50 etapas (01/10) e "Próximos passos").

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Chat sem abrir URL assinada em nova aba
- **Existe hoje** (evidência da auditoria): src/components/inbox/MediaPreview.tsx:78-80 window.open(resolvedUrl,'_blank')
- **Falta**: ~~Aplicar a mesma política~~ — MediaPreview.tsx não usa mais window.open direto — abre MediaPreviewDialog (visualizador interno); PDF em iframe interno, window.open só como fallback explícito para formatos sem viewer (xlsx/docx, com noopener/noreferrer). Commit ee0e4ef4c3 (PR #3457, 29/11/2026, depois da auditoria). Teste `MediaPreview.teclado.test.tsx` prova via spy que Enter/clique não chama window.open.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Link assinado sai do sistema pelo chat, anulando a política da aba Arquivos

## Dependências

decisão D2 já tomada

## Critério de aceite

- Chat sem abrir URL assinada em nova aba
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
