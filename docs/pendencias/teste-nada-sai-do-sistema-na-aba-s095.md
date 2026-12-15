# S095 — Teste "nada sai do sistema" na aba

- **Estado**: ✅ IMPLEMENTADO (13/12/2026)
- **Prioridade**: P3
- **Anexo**: 04 · **Seção**: 3.5 Journey histórico completo (07/10) — S001–S100 + K01–K11

## Descrição e origem

Teste "nada sai do sistema" na aba.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/04-contatos-crm-email.md` (3.5 Journey histórico completo (07/10) — S001–S100 + K01–K11).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Substitui exportar (D11)
- **Existe hoje** (evidência da auditoria): nada
- **Falta**: Teste
- **Verificação byte-a-byte**: 13/12/2026 — a trava `src/components/inbox/tabs/journey/__tests__/JourneyExportacao.test.tsx` lê a árvore real da aba (`JourneyTab.tsx` + `journey/**`, 4 arquivos) e reprova: `URL.createObjectURL`, link com `download`, `toCSV`/`toXLSX`/`toPDF`/`xlsx.write`/`jsPDF`, `navigator.share`, `fetch` para host externo e botão rotulado Exportar/Baixar/Compartilhar. Comentários são removidos antes da varredura para o teste não acusar a própria documentação. **Prova de que morde**: injetei `URL.createObjectURL` em `JourneyTimeline.tsx:162` e ele reprovou apontando `JourneyTimeline.tsx:162`; revertido, 7/7 verde. `navigator.clipboard` (copiar mensagem) é leitura na própria tela e não é acusado.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Fechado: regra permanente agora tem guarda de CI

## Dependências

Nenhuma registrada.

## Critério de aceite

- ✅ Substitui exportar (D11) — guarda em JourneyExportacao.test.tsx (7 casos)
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3942 --> - **Estado**: NÃO IMPLEMENTADO
<!-- origem 3942 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3942 --> Regra permanente sem guarda
<!-- origem 3942 --> - Substitui exportar (D11)
