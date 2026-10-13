Especialista: Íris (area-front-componentes)

## O que mudou e por quê

Cartão-filho da ação em massa de segmentos (TL-135d): o lote devolvia só um "x de y" e não
dizia QUAIS itens ficaram de fora. Agora a tela da biblioteca mostra o veredito item a item.

- src/components/talkx/TalkXSegments.tsx:
  - coluna de caixas de seleção nas linhas + "Selecionar todos os segmentos da página" no
    cabeçalho (só o que está visível: filtro + página; o que já estava escolhido em outra
    página continua escolhido). Clicar na caixa não abre o painel lateral do segmento.
  - barra de ações em massa (reusa o `TalkXBulkBar` do kit, o mesmo dos contatos): contagem,
    Ativar / Desativar / Arquivar, campo de tag + Aplicar tag, e "Limpar seleção".
  - painel de resultado "Resultado da ação em massa" (`role="status"`, `aria-live="polite"`,
    fechável): quantos itens foram aplicados e quantos NÃO foram, e a lista dos que não foram,
    cada um pelo nome com o motivo que o servidor devolveu. Item barrado pela guarda de uso
    (código P0001, segmento em campanha scheduled/sending/paused) aparece como "Não aplicável"
    e NUNCA entra na contagem de aplicados; qualquer outro código aparece como "Falhou".
  - depois do lote, só os itens que falharam seguem marcados (os aplicados saem da seleção):
    dá para conferir e refazer sem reselecionar o lote inteiro.
- src/components/talkx/__tests__/TalkXSegments.feedbackMassa.test.tsx: 3 casos novos.

Não há promessa de sucesso para item bloqueado: a contagem de aplicados é
`results.filter(r => r.succeeded).length`, e a lista de falhas é o complemento — vazio bloqueado
não pode virar sucesso porque vem do servidor com `succeeded: false`.

Estados da tela: erro/carregando/vazio da tabela seguem no `TalkXQueryBoundary` intocado; a
barra de ações só existe com 1+ selecionado (o `TalkXBulkBar` devolve `null` em count 0) e o
painel de resultado só depois de um lote — nada aparece "0 de 0".

Dependência: a RPC guardada e o veredito por segmento vêm do cartão pai (t_05c51929,
`feat(talkx): seleção e ação em massa de segmentos pela RPC guardada`). Como a base
dia/2026-10-13 ainda não tinha essa branch integrada, trouxe o commit do pai por
`git cherry-pick 040417a370` (commit accdd09d47) antes de escrever a tela — sem ele a tela não
compila (`runBulkAction`/`TalkXSegmentBulkResult` não existem na base).

## Prova

- vermelho antes: `npx vitest run src/components/talkx/__tests__/TalkXSegments.feedbackMassa.test.tsx`
  → `Tests 3 failed (3)`, `Unable to find a label with the text of: Selecionar VIP` (a tela ainda
  não tinha seleção nem painel de resultado).
- verde depois: mesmo comando → `Test Files 1 passed (1); Tests 3 passed (3)`.
  - caso 1 (parcial): 2 selecionados, 1 aplicado e 1 bloqueado (P0001, campanha em uso) → painel
    com "1 aplicado" e "1 não aplicado", o item barrado nomeado com "Não aplicável" e o motivo,
    o item aplicado fora da lista de falhas, e só o barrado ainda marcado;
  - caso 2 (tudo aplicado): "2 aplicados", nenhuma linha de falha, seleção zerada;
  - caso 3: "Selecionar todos" marca a página e a barra mostra "3 selecionadas".
  O teste renderiza o componente REAL com o hook REAL (`useTalkXSegments`), só a rede mockada —
  quem calcula o resumo é o mesmo código que roda em produção.
- regressão: `npx vitest run src/components/talkx src/hooks/integrations`
  → `Test Files 154 passed (154); Tests 1370 passed | 5 expected fail (1375)`.

## O que NÃO fiz e por quê

- Alternância lista/grade e resultado de viewMode: é do cartão irmão (t_f0f3cbc2/t_6e8cb732);
  não toquei em viewMode. O filho t_6e8cb732 (workertestes) fecha a prova de testes da fatia.
- Wording do kit compartilhado: `TalkXBulkBar` escreve "N selecionada(s)" (feminino), que fica
  estranho para segmento ("3 selecionadas"). É texto do componente do kit usado também pelos
  contatos; corrigir ali sai do meu escopo — registrado em kanban_comment.

Concluí o cartão.
