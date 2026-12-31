# X183 — Importar CSV/XLSX/TXT e exportar

- **Estado**: PARCIAL — importação completa em 31/12/2026 (CSV, TXT e Excel); resta só ampliar o limite de 500 linhas com as RPCs de lote do X177.
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.15 Talk X — Fase 14 · Supressão e Analytics (X176–X188: 0 concluídos)

## Descrição e origem

Importar CSV/XLSX/TXT e exportar.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.15 Talk X — Fase 14 · Supressão e Analytics (X176–X188: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: 4 passos
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: ~~Tudo~~ — import/export de CSV (E53) já em produção (SuppressionImportDialog.tsx, talkxSuppressionFile.ts, lotes de 100 com fallback 23505). Gate de LGPD (can_download) que faltava no "Exportar lista" foi corrigido nesta sessão (mesmo padrão de TalkXTemplates/TalkXCampaignReport). Falta real remanescente, decisão do dono: (1) ~~XLSX~~ — entregue em 31/12/2026 sem biblioteca nova: `suppression/xlsxRows.ts` lê a primeira aba com o que o navegador já tem, e arrastar o arquivo para a tela passou a funcionar; (2) RPCs de lote do X177 completo (talkx_suppression_import_batch/export_page não existem — hoje é INSERT direto protegido por RLS, teto de 500 linhas/2MB em vez de 50k/5MB); (3) ~~export da lista inteira~~ — descartado: a lista de supressão não sai mais do sistema (ZAPP-07, #4146).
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