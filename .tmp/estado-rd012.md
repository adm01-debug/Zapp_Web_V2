# Estado estacionado — [refazer 1] RD-012 (t_123729b7)

Trabalho de código CONCLUÍDO e verificado no workspace; só o `hermes-tarefa-fechar`
está bloqueado pelo CONGELADO do guard (modo V1 suspenso; fechar devolve RC=75).

- Workspace: ~/hermes-workspaces/Zapp_Web_V2/rd-012-origem-dados-singu-261013001060d0
- Branch: v2/rd-012-origem-dados-singu-261013001060d0
- Commit novo (sobre 6e2bc367e): 10db73a38e
  `fix(contatos): selo considera so o lote ativo do singu (RD-012)`
- Arquivos: src/hooks/contacts/useContactsDataSource.ts,
  src/hooks/contacts/__tests__/useContactsDataSource.test.ts
  (.tmp/relato.md atualizado no workspace, fora do git — .tmp é ignorado)
- Pontos da recusa: 1 (filtro `type: 'active'`), 2 (teste novo), 3 (comentário
  de sincronia da chave), 4 (1ª linha do relato `Especialista: worker (hooks)`
  + comportamento 'ausente'→'singu' explicado). Todos resolvidos.
- Prova: vermelho `Tests 1 failed | 6 skipped (7)` sem a correção;
  verde `Test Files 1 passed (1); Tests 7 passed (7)` com ela.
- Juiz: `jev-juiz pronto .tmp/relato.md` → "nada a apontar. Pode fechar."
- Verify: `zapp-verify . --rapido` → VERDE SEM BANCO (sem migration no cartão).
- Para integrar quando o fechar voltar: rodar o `hermes-tarefa-fechar` do
  cartão a partir deste workspace/branch (título no cartão).
