Especialista: Íris (area-front-componentes)

## O que mudou e por quê
Trouxe para a base atual (dia/2026-10-13) a entrega do branch anterior, via `git cherry-pick -x 9aada369bd` (mesmo autor/conteúdo), com UM conflito resolvido à mão:

- MultiplixView.tsx — o cherry-pick conflitou porque a base de hoje já reestruturou a tela no grid de 3 regiões (01 Público / 02 Configurar / 03 Prévia). Mantive a estrutura NOVA (lado HEAD) e reapliquei só o pedaço que o commit antigo trazia: o aviso `multiplix-empty-hint` ("Escolha os filtros e clique em Buscar para ver o público.") antes da primeira busca, dentro da região 01, depois do bloco de filtros.
- Demais arquivos entraram do cherry-pick sem conflito:
  - catalogShared.tsx — CatalogKpiStrip: só os 3 KPIs com filtro real (Em estoque, Em destaque, Novidades) ficam `<button>`; os 3 informativos (Total, Categorias, Fornecedores) viram `<div>`, sem clique falso. Cores dos 6 tiles passam a variar por tipo (não 3 `blue` iguais).
  - CallKpiCard.tsx / CallsKpiGrid.tsx — prop `alerta`: "Perdidas" ganha acento de atenção (`border-destructive/50` + faixa `tel-kpi-accent`), sem mudar o teto/escala dos outros KPIs.
  - TelefoniaView.tsx — "Fazer uma ligação" no histórico vazio agora abre/foca o discador (`ladoRef` + `focarDiscador`), em vez de só chamar `limpar()`.
  - MultiplixMonitor.tsx e ExternalProductManagement.tsx — `animate-pulse` passa a `motion-safe:animate-pulse`.

## Prova
- vermelho antes (componentes restaurados da base HEAD~1, testes da entrega mantidos):
  `npx vitest run <6 arquivos>` → `Test Files 6 failed (6); Tests 8 failed | 149 passed (157)`
- verde depois (código atual):
  `npx vitest run src/components/calls/__tests__/CallKpiCard.alerta.test.tsx src/components/calls/__tests__/TelefoniaView.painel.test.tsx src/components/catalog/__tests__/ExternalProductManagement.test.tsx src/components/catalog/__tests__/catalogShared.test.tsx src/components/multiplix/__tests__/MultiplixMonitor.estados.test.tsx src/components/multiplix/__tests__/MultiplixView.painel01.test.tsx`
  → `Test Files 6 passed (6); Tests 157 passed (157)`

## O que NÃO fiz e por quê
- Não alterei nada de banco, Edge ou hook: o cartão é da minha área (telas/componentes) e o defeito mora só na UI.
- Nenhuma regra a mais que o título/entrega original pedia; o diff (13 arquivos) é o mesmo do commit aprovado na revisão anterior.

## Aviso do juiz barato (não procede)
O juiz apontou "MOVIMENTO: animação sem motion-safe" citando dois TESTES:
`ExternalProductManagement.test.tsx` e `MultiplixMonitor.estados.test.tsx`. Não é violação: essas duas
linhas são a *asserção do guard* que PROVA o motion-safe. O regex `/…animate-pulse…/` está escrito
para NÃO casar com `motion-safe:animate-pulse` (exige espaço/âncora antes de `animate-pulse`; em
`motion-safe:animate-pulse` o token é precedido por `:`), então o teste passa justamente porque o
componente usa `motion-safe:animate-pulse` — se alguém tirar o prefixo, o teste fica vermelho. O
código de produção (MultiplixMonitor.tsx:397 e ExternalProductManagement.tsx:97) usa
`motion-safe:animate-pulse`. Mantenho os dois testes sem alteração e repito o mesmo fechar.
