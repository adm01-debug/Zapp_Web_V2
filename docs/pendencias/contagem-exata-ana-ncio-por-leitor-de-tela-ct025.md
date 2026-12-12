# CT-025 — Contagem exata + anúncio por leitor de tela

- **Estado**: ENTREGUE
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)

## Descrição e origem

Contagem exata + anúncio por leitor de tela.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.2 Plano Contatos por jornada — CT-001 a CT-130 (08/10)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Contagem e aria-live
- **Existe hoje** (evidência da auditoria): "Exibindo X de Y" existe; nenhum aria-live em src/components/contacts/ exceto formulário
- **Falta**: nada — o que o item descrevia já existe em main.
- **Nota**: `src/components/contacts/ContactResultsSummary.tsx:64` já publica o resumo com `aria-live="polite"` e `data-testid="contacts-showing"`, com contagem **exata** ("Exibindo primeiro–ultimo de total contatos", além de "N no filtro" quando há filtro). O `aria-live` que a auditoria dava como ausente já estava no arquivo antes desta rodada — conferido por leitura, sem alteração necessária.
- **Verificação byte-a-byte**: feita em 12/12/2026 — código (e banco, quando citado) conferido item a item.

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