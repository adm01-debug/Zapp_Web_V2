Especialista: Íris (area-front-componentes)

Concluí o cartão. Evidência em três comandos rodados agora, com a linha de resultado de cada um.

## O que mudou

- src/components/talkx/TalkXSegments.tsx — a biblioteca de segmentos passou a ter seleção em
  massa e o veredito ITEM A ITEM do lote:
  - caixas de seleção nas linhas + "Selecionar todos os segmentos da página" no cabeçalho.
    "Selecionar todos" é o que está visível (filtro + página) e não desmarca o que já estava
    escolhido em outra página. Clicar na caixa não abre o painel lateral do segmento.
  - barra de ações em massa com o `TalkXBulkBar` do próprio kit: contagem, Ativar, Desativar,
    Arquivar, campo de tag + Aplicar tag e "Limpar seleção".
  - painel "Resultado da ação em massa" (`role="status"`, `aria-live="polite"`, fechável):
    quantos itens foram aplicados, quantos NÃO foram, e a lista dos não aplicados — cada um
    pelo nome do segmento e com o motivo devolvido pelo servidor. Item barrado pela guarda de
    uso (código P0001) sai como "Não aplicável" e NÃO entra na contagem de aplicados; os demais
    códigos saem como "Falhou".
  - depois do lote, só os itens que falharam continuam marcados (os aplicados saem da seleção),
    para conferir e refazer sem reselecionar o lote inteiro.
- src/components/talkx/__tests__/TalkXSegments.feedbackMassa.test.tsx — 3 casos novos.

A contagem de aplicados é `results.filter(r => r.succeeded).length` e a lista de falhas é o
complemento: item com `succeeded: false` não pode ser contado nem exibido como aplicado.
Barra de seleção e painel de resultado não existem antes de haver seleção/lote — não há
"0 de 0". Os estados de erro, carregando e vazio da tabela seguem no `TalkXQueryBoundary`,
que não foi tocado.

## Prova (executada neste workspace, agora)

- vermelho antes: `npx vitest run src/components/talkx/__tests__/TalkXSegments.feedbackMassa.test.tsx`
  → `Test Files 1 failed (1); Tests 3 failed (3)`, com `Unable to find a label with the text of: Selecionar VIP`
  (a tela ainda não tinha seleção nem painel de resultado).
- verde depois, mesmo comando → `Test Files 1 passed (1); Tests 3 passed (3)`.
  Os casos: (1) 2 selecionados → 1 aplicado e 1 bloqueado (P0001) → painel com "1 aplicado" e
  "1 não aplicado", o bloqueado nomeado e marcado "Não aplicável" com o motivo, o aplicado fora
  da lista de falhas, e só o bloqueado ainda marcado; (2) tudo aplicado → "2 aplicados", nenhuma
  linha de falha, seleção zerada; (3) "Selecionar todos" marca a página e a barra conta os 3.
- regressão: `npx vitest run src/components/talkx src/hooks/integrations`
  → `Test Files 154 passed (154); Tests 1370 passed | 5 expected fail (1375)`.
- os testes renderizam o componente REAL com o hook REAL `useTalkXSegments` (só a rede é
  mockada): quem calcula o resumo é o mesmo código que roda em produção.

## Decisões

- O veredito por segmento e a RPC guardada vêm do cartão pai t_05c51929
  (`feat(talkx): seleção e ação em massa de segmentos pela RPC guardada`). A base
  dia/2026-10-13 ainda não tinha essa branch, então trouxe o commit do pai com
  `git cherry-pick 040417a370` (aqui accdd09d47) antes de escrever a tela: sem esse commit
  `runBulkAction` e `TalkXSegmentBulkResult` não existem e a tela não compila.
- Reuso do design-system: barra pronta do kit (`TalkXBulkBar`), `GhostButton`/`Pill` do
  DashboardCard, tokens existentes (`text-2xs`, `dash-amber`, `primary/8`) e o mesmo padrão de
  caixa de seleção já usado em TalkXSuppression.

## Não feito (fora do escopo deste cartão)

- Alternância lista/grade e viewMode: são do cartão irmão t_f0f3cbc2/t_6e8cb732; este diff não
  toca em viewMode. A prova de testes da fatia fecha no t_6e8cb732 (workertestes).
- `TalkXBulkBar` do kit escreve o rótulo no feminino ("N selecionadas"), que fica estranho para
  segmento. É texto de componente compartilhado, fora dos arquivos deste cartão; registrado em
  kanban_comment para um cartão do kit.
