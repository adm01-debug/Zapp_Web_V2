# F72 — Tela de 3 regiões (Público / Composição / Prévia)

- **Estado**: ✅ ENTREGUE (reverificado em 02/12/2026)
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

Tela de 3 regiões (Público / Composição / Prévia).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Reverificado em 02/12/2026: a lacuna não existe mais

O estado anterior deste item (`NÃO IMPLEMENTADO`) vinha da auditoria de
12/10/2026 e **não foi reverificado desde então**. A entrega foi feita depois, por outra
sessão, e o documento ficou para trás.

- **Lacuna que o documento declarava**: Tela (grid do protótipo com as 3 regiões; auditoria viu só busca + lista + diálogo)
- **Prova de hoje**: src/components/multiplix/MultiplixView.tsx:611-612 (comentário "F72: as três regiões ficam simultâneas" + grid lg:grid-cols-[1fr_1.5fr_1fr]); regiões role="region" em MultiplixView.tsx:615-616 (aria-label "01 Público"), :878-879 ("02 Composição", com Input aria-label="Nome do disparo" na própria tela, não em diálogo) e :948-949 ("03 Prévia e revisão", prévia em :988-999). Ligada: src/pages/lazyViews.ts:61 + src/pages/ViewRouter.tsx:101 ('multiplix' → Views.MultiplixView). Teste src/components/multiplix/__tests__/MultiplixView.tres-regioes.test.tsx executado agora: 1 arquivo, 4 testes, todos passaram (npx vitest run).

Conferido por reverificação com refutação adversarial: a afirmação "já está pronto" foi
submetida a duas lentes independentes (ligação ponta a ponta e cobertura do escopo) e
**nenhuma conseguiu derrubá-la**. Um item cujo componente existisse sem estar ligado, ou
cuja entrega cobrisse só parte do critério de aceite, teria voltado para "ainda falta".

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Grid do protótipo
- **Existe hoje** (evidência da auditoria): MultiplixView.tsx = busca + lista + diálogo
- **Falta**: Tela
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Operador compõe às cegas, sem prévia

## Dependências

Nenhuma registrada.

## Critério de aceite

- Grid do protótipo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).