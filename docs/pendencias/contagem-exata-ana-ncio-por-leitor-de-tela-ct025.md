# CT-025 — Contagem exata + anúncio por leitor de tela

- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)

## Descrição e origem

Contagem exata + anúncio por leitor de tela.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Contagem e aria-live
- **Existe hoje** (evidência da auditoria): "Exibindo X de Y" existe; nenhum aria-live em src/components/contacts/ exceto formulário
- **Falta**: ~~aria-live no resumo~~ ? entregue (ver "Reconcilia??o")
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Acessibilidade

## Dependências

Nenhuma registrada.

## Critério de aceite

- Contagem e aria-live
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Reconcilia??o (13/12/2026)

O card dizia "nenhum aria-live em `src/components/contacts/` exceto formulario".
Conferido hoje, **nao e mais verdade**:

- `src/components/contacts/ContactResultsSummary.tsx:64` ? o `<span data-testid="contacts-showing" aria-live="polite">` que anuncia "Exibindo X de Y" a cada mudanca de contagem. E o resumo que o card pedia.
- `src/components/contacts/ContactsView.tsx:278` ? `<p className="sr-only" role="status" aria-live="polite" data-contacts-live>` para o anuncio de estado da lista.
- Ja existem testes que travam o atributo: `ContactViewsL.qualidade.test.tsx:58` e `ContactViewsM.contrato.test.tsx:121` esperam `aria-live="polite"`.

Nada a implementar; o item foi entregue por trabalho anterior e o card ficou desatualizado.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL
<!-- origem 3844 --> - **Falta**: aria-live no resumo
<!-- origem 3969 --> - **Estado**: ENTREGUE
<!-- origem 3969 --> - **Falta**: nada — o que o item descrevia já existe em main.
<!-- origem 3969 --> - **Nota**: `src/components/contacts/ContactResultsSummary.tsx:64` já publica o resumo com `aria-live="polite"` e `data-testid="contacts-showing"`, com contagem **exata** ("Exibindo primeiro–ultimo de total contatos", além de "N no filtro" quando há filtro). O `aria-live` que a auditoria dava como ausente já estava no arquivo antes desta rodada — conferido por leitura, sem alteração necessária.
<!-- origem 3969 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — código (e banco, quando citado) conferido item a item.
