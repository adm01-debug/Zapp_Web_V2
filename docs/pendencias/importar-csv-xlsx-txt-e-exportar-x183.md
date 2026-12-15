# X183 — Importar CSV/XLSX/TXT e exportar

- **Estado**: PARCIAL (reverificado 10/12/2026 — falso negativo parcial da auditoria: import/export de CSV já existe desde o E53, PR #3747; gate de LGPD corrigido nesta sessão)
- **Em andamento**: PR #3852 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.15 Talk X — Fase 14 · Supressão e Analytics (X176–X188: 0 concluídos)

## Descrição e origem

Importar CSV/XLSX/TXT e exportar.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.15 Talk X — Fase 14 · Supressão e Analytics (X176–X188: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: 4 passos
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: ~~Tudo~~ — import/export de CSV (E53) já em produção (SuppressionImportDialog.tsx, talkxSuppressionFile.ts, lotes de 100 com fallback 23505). Gate de LGPD (can_download) no "Exportar lista" corrigido em 10/12/2026 (mesmo padrão de TalkXTemplates/TalkXCampaignReport). Em 12/12/2026 fechamos mais dois pontos: **(3) export da lista inteira filtrada** (antes só a página de 25) e **(1 parcial) TXT** (um telefone por linha). Segue em aberto, por decisão do dono: XLSX (exige biblioteca de planilha — o Excel exporta CSV/TXT, então não há perda operacional) e as RPCs de lote do X177 (talkx_suppression_import_batch/export_page não existem; hoje é INSERT direto protegido por RLS, teto de 500 linhas/2MB em vez de 50k/5MB — DDL, regra 8).

## O que foi feito em 12/12/2026

- **Export completo**: `src/hooks/integrations/talkxSuppressionExport.ts` (`fetchTodasAsSuprimidas`) pagina a RPC `talkx_suppression_list` em blocos de 200 até fechar o `total` do filtro, com teto de 20.000 linhas por arquivo (`TALKX_SUPPRESSION_EXPORT_MAX`). O botão "Exportar lista" passou a usar o recorte da tela (busca, origem, motivo) e o CSV sai com a lista inteira; quando o teto corta, o toast diz "… de … exportados — refine o filtro" em vez de mentir que exportou tudo. Durante a leitura o botão fica em "Exportando…" (desabilitado) e a falha aparece como toast, sem baixar arquivo vazio.
- **TXT no import**: `parseSuppressionTxt` em `talkxSuppressionFile.ts` — um telefone por linha, aceita `;`, `,` e tab, usa a primeira célula com dígitos, ignora cabeçalho/comentário sem número, marca inválido/repetido igual ao CSV e lê o motivo da segunda coluna. O diálogo aceita `.csv` e `.txt` (mensagem de formato atualizada).
- Subtítulo do rail corrigido: era "CSV dos suprimidos de hoje", mas a lista não é recortada por dia — agora "CSV de todos os suprimidos do filtro".

## Evidência de verificação

- `src/hooks/integrations/__tests__/talkxSuppressionExport.test.ts` — 4 casos (pagina até o total; página vazia encerra; teto de 20k truncando e somando limites; zero linhas). Rodado: 4/4.
- `src/components/talkx/suppression/__tests__/talkxSuppressionFile.test.ts` — +3 casos de TXT (cabeçalho/comentário, tab e `;` com motivo, inválido + repetido). Rodado: 13/13 no arquivo.
- `src/components/talkx/__tests__/TalkXSuppression.importExport.test.tsx` — import/export seguem verdes com o caminho novo (3/3).
- Regressão `bun run vitest run src/components/talkx` → 214 arquivos / 1831 testes passando.
- **Reverifica??o do resgate (19/12/2026)**: os 3 arquivos de teste rodados de novo nesta worktree sobre a main `8a635d6d93c` ? 20/20 casos verdes (hook 4, arquivo 13, componente 3).
- `bun run tsc --noEmit -p tsconfig.app.json` limpo; `bun run lint` (ratchet) → novas = 0.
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