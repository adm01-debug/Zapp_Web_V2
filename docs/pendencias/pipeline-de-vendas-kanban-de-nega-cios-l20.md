# L-20 — Pipeline de Vendas (Kanban de negócios)

- **Estado**: OBSOLETO — tela removida de propósito em 07/10/2026 (fusão Quadro+Tarefas); docs já atualizados
- **Prioridade**: P2
- **Anexo**: 08 · **Seção**: 3.6 Contatos, CRM e Catálogo

## Descrição e origem

Pipeline de Vendas (Kanban de negócios).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/08-legado-e-codigo.md` (3.6 Contatos, CRM e Catálogo).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): DIVERGENTE.
- **Planejado**: FORGOTTEN #3, CSF 37 (SalesPipelineView)
- **Existe hoje** (evidência da auditoria): Tela removida; ?view=pipeline redireciona para Tarefas (src/hooks/system/useNavigationHistory.ts:115-121, CHANGELOG 07/10); sales_deals/deal_activities só lidos no Contato 360/Histórico (src/components/inbox/tabs/OpenDealsList.tsx); pipeline_stages não existe mais no catálogo
- **Falta**: nada a implementar — a funcionalidade foi fundida em Tarefas por decisão de produto registrada no CHANGELOG
- **Verificação byte-a-byte**: conferido em 13/12/2026 — `docs/COMPLETE_SYSTEM_FEATURES.md:831-839` já declara a remoção e aponta o módulo de Tarefas; `CHANGELOG.md:32` registra a fusão de 07/10/2026 (Alt+P removido, Alt+K abre Tarefas); o catálogo in-app (`featuresSectionsData.ts`) não anuncia pipeline nem Kanban de negócios; `sales_pipeline_stages` só aparece em `docs/contexto/` e nenhum componente de `src/` o consome.

## Camadas afetadas

banco, UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Docs vendem um CRM de negócios que não existe

## Dependências

decisão de produto

## Critério de aceite

- FORGOTTEN #3, CSF 37 (SalesPipelineView)
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conclusão da conferência (13/12/2026)

Não há trabalho de agente perdido aqui: a tela `SalesPipelineView` foi **removida de propósito** na fusão
Quadro+Tarefas (CHANGELOG 07/10/2026), e o CSF já registra isso. O card estava só desatualizado — o
"Falta" era atualizar docs, e os docs já estão atualizados. A gestão de negócios segue viva dentro do
módulo de Tarefas, com `sales_deals`/`deal_activities` lidos no Contato 360 (`OpenDealsList.tsx`).

Reabrir um Kanban de negócios separado é decisão de produto nova, não recuperação de trabalho anterior.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: DIVERGENTE
<!-- origem 3844 --> - **Falta**: atualizar docs (ou reabrir gestão de negócios)
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3963 --> - **Estado**: DIVERGENTE
<!-- origem 3963 --> - **Falta**: atualizar docs (ou reabrir gestão de negócios)
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 4062 --> - **Existe hoje** (evidência da auditoria): Tela removida; éview=pipeline redireciona para Tarefas (src/hooks/system/useNavigationHistory.ts:115-121, CHANGELOG 07/10); sales_deals/deal_activities só lidos no Contato 360/Histórico (src/components/inbox/tabs/OpenDealsList.tsx); pipeline_stages não existe mais no catálogo
