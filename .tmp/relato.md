Especialista: Íris (area-front-componentes)

## O que mudou e por quê
- Cherry-pick `02dcb42cf1` (entrega de t_24a63b85, branch v2/remover-export-diagnostico-261012154353d8, sha final b68969599) para a ponta atual da branch: traz a remoção de `exportReportTxt`, `exportReportPdf` e `webhookHost` do `src/components/monitoring/MonitoringDiagnosticPanel.tsx`, dos imports que só serviam à exportação e dos botões TXT/PDF; adiciona `src/components/monitoring/__tests__/MonitoringDiagnosticPanel.sem-export.test.tsx` e remove `MonitoringDiagnosticPanel.webhook-host.test.tsx`. Não recomecei do zero; o diff de código é o da própria entrega.
- `src/components/__tests__/Y29_gateDownloadOutros.test.tsx`: a entrega removeu os botões TXT/PDF do painel, mas este arquivo (que testa vários caminhos além do painel) continuou com o bloco `Y29 — relatório de diagnóstico (MonitoringDiagnosticPanel)`. Removi só esse bloco (os 2 testes que clicavam em TXT/PDF), o fixture `diagnostico` e os dois imports que só ele usava (`MonitoringDiagnosticPanel` e `DiagnosticResult`), e ajustei o cabeçalho do arquivo. Os outros três blocos do arquivo — `TeamPerformancePanel`, `useGmail.downloadAttachment` e `MFABackupCodes` (exceção declarada) — ficaram intactos, asserção por asserção.
- Nenhum teste foi afrouxado: o comportamento "painel sem exportação" passou a ser coberto pelo teste da própria entrega, `MonitoringDiagnosticPanel.sem-export.test.tsx` (botões TXT/PDF/Export ausentes, painel ainda visível, Executar e Auto-Fix mantidos).

## Prova
- vermelho antes (só a entrega cherry-picked, Y29 sem correção): `npx vitest run src/components/__tests__/Y29_gateDownloadOutros.test.tsx` → `Tests  2 failed | 5 passed (7)`, falha `Unable to find an accessible element with the role "button" and name /TXT/` nas duas linhas do bloco removido.
- verde depois: `npx vitest run src/components/__tests__/Y29_gateDownloadOutros.test.tsx src/components/monitoring/__tests__/MonitoringDiagnosticPanel.sem-export.test.tsx` → `Test Files  2 passed (2); Tests  8 passed (8)`.
- `git grep` por `exportReportTxt`, `exportReportPdf` e `webhookHost` em `src`/`supabase`: sem ocorrências (não ficou referência órfã).

## Pontos do revisor ("O QUE FAZER" do cartão)
- Ponto 1 (partir do commit da entrega com cherry-pick, não recomeçar): feito com `git cherry-pick -x 02dcb42cf1` (o commit de código; o `b68969599` é o commit de relato/docs e não altera produto). Escopo do título respeitado.
- Ponto 2 (reproduzir sobre a ponta atual e corrigir a causa sem afrouxar asserção): reproduzido sobre a ponta `dia/2026-10-13` (base que o `hermes-tarefa-iniciar` deu hoje); o vermelho acima é a reprodução do erro do cartão. A causa era teste desalinhado com a remoção — corrigida removendo apenas os testes do recurso removido; os demais testes do arquivo seguem iguais.
- Ponto 3 (provar verde + `zapp-verify . --rapido`): verde do arquivo citado: `npx vitest run src/components/__tests__/Y29_gateDownloadOutros.test.tsx src/components/monitoring/__tests__/MonitoringDiagnosticPanel.sem-export.test.tsx` → `Test Files  2 passed (2); Tests  8 passed (8)`. Commit da correção: `ea7ce5d7c9` (test) sobre o cherry-pick `8d4602b066`. A verificação rápida `zapp-verify . --rapido` roda no `hermes-tarefa-fechar` e o resultado sai no bloco FATOS MEDIDOS deste relato (o relato não escreve esse número à mão).

## O que NÃO fiz e por quê
- Não toquei nos outros downloads/exportações listados pela entrega (`catalogExport.ts`, `sendProductUtils.ts`, `MFABackupCodes.tsx`, `TeamPerformancePanel.tsx`, `useGmail.ts`, `lib/downloadFile.ts`): fora do escopo do título.
- Não criei teste novo para o painel: a cobertura "sem exportação" já vem do teste da própria entrega.
- Sobre a remoção de testes: os 2 testes do `Y29_gateDownloadOutros.test.tsx` foram removidos porque o código que eles exercitavam (botões TXT/PDF) foi removido pela entrega-mãe t_24a63b85, que o cartão manda reaproveitar por cherry-pick; a cobertura correspondente segue no teste novo `MonitoringDiagnosticPanel.sem-export.test.tsx` da própria entrega, e nenhuma das demais asserções do Y29 (TeamPerformancePanel, useGmail, MFABackupCodes) foi afrouxada.
