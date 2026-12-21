# X183 — Importar CSV/XLSX/TXT e exportar

- **Estado**: PARCIAL (reverificado 10/12/2026 — falso negativo parcial da auditoria: import/export de CSV já existe desde o E53, PR #3747; gate de LGPD corrigido nesta sessão)
- **Em andamento**: PR #3852 (trata deste item; conferir o estado antes de refazer)
- **Estado**: PARCIAL (reverificado 12/12/2026 — import/export de CSV já existe desde o E53, PR #3747; gate de LGPD corrigido; export da lista inteira filtrada entregue em 12/12/2026; faltam XLSX/TXT e RPCs de lote, decisão do dono)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.15 Talk X — Fase 14 · Supressão e Analytics (X176–X188: 0 concluídos)

## Descrição e origem

Importar CSV/XLSX/TXT e exportar.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.15 Talk X — Fase 14 · Supressão e Analytics (X176–X188: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: 4 passos
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: ~~Tudo~~ — import/export de CSV (E53) já em produção (SuppressionImportDialog.tsx, talkxSuppressionFile.ts, lotes de 100 com fallback 23505). Gate de LGPD (can_download) que faltava no "Exportar lista" foi corrigido nesta sessão (mesmo padrão de TalkXTemplates/TalkXCampaignReport). ~~(3) export da lista inteira filtrada em vez de só a página atual~~ — **fechado 12/12/2026**: `TalkXSuppression.exportarLista` percorre as páginas de `talkx_suppression_list` (teto de 200 por chamada) até o `total` do recorte (busca + origem + motivo), sem exportar só a página aberta; teste `TalkXSuppression.importExport.test.tsx` cobre 250 linhas em 2 chamadas. Faltam, ainda de decisão do dono: (1) XLSX/TXT (só CSV hoje, nenhuma lib de planilha instalada); (2) RPCs de lote do X177 completo (talkx_suppression_import_batch/export_page não existem — hoje é INSERT direto protegido por RLS, teto de 500 linhas/2MB em vez de 50k/5MB).
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Opt-outs de outra base entram um a um

## Dependências

X177

## Critério de aceite

- 4 passos
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3963 --> - **Estado**: PARCIAL (reverificado 10/12/2026 — falso negativo parcial da auditoria: import/export de CSV já existe desde o E53, PR #3747; gate de LGPD corrigido nesta sessão)
<!-- origem 3963 --> - **Falta**: ~~Tudo~~ — import/export de CSV (E53) já em produção (SuppressionImportDialog.tsx, talkxSuppressionFile.ts, lotes de 100 com fallback 23505). Gate de LGPD (can_download) que faltava no "Exportar lista" foi corrigido nesta sessão (mesmo padrão de TalkXTemplates/TalkXCampaignReport). Falta real remanescente, decisão do dono: (1) XLSX/TXT (só CSV hoje, nenhuma lib de planilha instalada); (2) RPCs de lote do X177 completo (talkx_suppression_import_batch/export_page não existem — hoje é INSERT direto protegido por RLS, teto de 500 linhas/2MB em vez de 50k/5MB); (3) export da lista inteira filtrada em vez de só a página atual.
