# Estado real do backlog — medido em 02/12/2026

> Leia **antes** de `_ordem.md`. Aquele arquivo foi gerado uma vez a partir da auditoria de
> **11/10/2026** e nenhum script o mantém: os estados que ele mostra têm quase dois meses e
> **não foram reverificados**. Planejar por ele superestima muito o que falta.

## O que foi medido

| Medida | Valor |
|---|---|
| Arquivos de item em `docs/pendencias/` | **1.083** |
| Itens marcados como entregues (`IMPLEMENTADO`, `JÁ PRONTO`, `CONCLUÍDO`…) | ~166 |
| `PARCIAL` | 445 |
| `NÃO IMPLEMENTADO` | 299 |
| `BLOQUEADO` | 133 — **44** dizem explicitamente que travam no dono |
| `NÃO VERIFICÁVEL` / `DIVERGENTE` | 24 / 23 |
| Prioridade dos não entregues | **9 P0**, 109 P1, 274 P2, 485 P3 |

## Duas correções que mudam o tamanho da fila

### 1. 17% do backlog é o MESMO item contado várias vezes

Agrupando por título (sem o prefixo de id): **897 títulos distintos em 1.083 arquivos → 186 itens
excedentes**, em 124 grupos. Exemplos:

| Repetições | Item | Arquivos |
|---|---|---|
| 8× | "Economia em aba oculta / preservar rascunho / ensaio de reversão" | `…-005`, e 7 outros |
| 7× | "Views sem w-full / scroll / padding duplo" | `…-l11`, e 6 outros |
| 4× | "Sentry front + edges" | `031`, `032`, `sl037`, `sl056` |
| 4× | "Testes reais, contratos de provedor, isolamento, concorrência" | `182`, `183`, `185`, `ia181` |
| 2× | "Monitor de uptime externo + SLO" | `sl003`, `sl102` |

Consequência prática: fechar "Sentry front + edges" fecha **4** linhas da fila, não 1.

### 2. Parte dos itens marcados como NÃO entregues já está entregue

Estou reverificando os **85 itens P1** marcados `PARCIAL`/`NÃO IMPLEMENTADO`. Cada achado de "já
está pronto" passa por **refutação adversarial de duas lentes** (ligação ponta a ponta e cobertura
do escopo): um componente que exista sem estar ligado, ou uma entrega que cubra só parte do
critério de aceite, volta para "ainda falta".

**Resultado dos 85, completo**: **26 sobreviveram à refutação** como já entregues — **31%**. A
refutação derrubou vários que na primeira leitura pareciam prontos (a primeira passada dava 44%),
e é por isso que o número honesto é 31%.

Os 26 estão marcados `✅ ENTREGUE (reverificado em 02/12/2026)` no próprio arquivo, com a prova
(arquivo:linha ou objeto do banco) e o registro de que nenhuma lente derrubou:

| | | |
|---|---|---|
| A11Y-CRM-01 | ARQ-19 | B4 |
| B8 | DASH-024 | DASH-032 |
| DASH-034 | DASH-084 | F72 |
| F89 | IA-075 | L-11 |
| OBS-3 | S019 | S026 |
| S066 | S067 | S070 |
| SEC-02 | TC-59 | U03 |
| U04 | X118 | X140 |
| X143 | X156 | |

Os outros 59: **34** ainda faltam de verdade, **20** dependem do dono (DDL em produção, segredo,
decisão de negócio, pessoa real) e **1** ficou incerto pela via somente-leitura. Um dos "fecha
rápido" era o **X095**, e ele foi entregue no mesmo dia (`envio-de-arquivo-no-lugar-da-url-x095.md`).

Exemplo do padrão, conferido à mão: **A11Y-CRM-01** ("faltam 2 aria-labels") estava `PARCIAL`,
mas os dois existem — `ContactDetailPanel.tsx:552` e `ContactNotes.tsx:249`.

### Estimativa do que realmente falta

Dos ~877 itens não entregues, aplicando as duas correções **medidas** (17% de duplicatas e 31%
de já-entregues no que resta): sobram de verdade da ordem de **~500 itens distintos** — e, pela
proporção medida nos 85 P1, cerca de **1 em cada 4** depende do dono (DDL em produção, segredo,
decisão de negócio, pessoa real), não de engenharia. A medição foi feita só na faixa P1; estender
a P2/P3 deve mexer no número, e é trabalho de reverificação, não de implementação.

## O gargalo real não é o backlog

Medido no banco oficial em 02/12/2026 (ver `docs/PRONTO_PRODUCAO.md`): **3** mensagens saíram pela
tela do app em 7 dias contra **637** espelhadas do WhatsApp; **0** sessões criadas em 7 dias; **0**
atendente online. O negócio roda no WhatsApp, não no Zapp.

Isso explica de uma vez os "vazios" que aparecem como defeito: sem conversa fechada na tela não há
`conversation_closures`, sem closure não há fila de sincronismo do CRM, sem vínculo de CRM a
projeção comercial do Talk X fica no default. **Terminar itens de backlog não move o negócio
enquanto ninguém trabalha dentro do app.**

## Uma decisão sua destrava 8 itens

Se o ZAPP pode **gravar** no CRM 360 de terceiros (`pgxfvjmuubtbowutlide`, que o `AGENTS.md`
declara somente leitura): `crm_sync_outbox` tem **474 itens pendentes** esperando isso, e dele
dependem **X036, X037, X038, X041, X056, X125, X126 e CRM-R2**.

## Como manter este arquivo honesto

Ao fechar um item, atualize a linha `- **Estado**:` do arquivo dele **no mesmo PR do fix** (regra
do `AGENTS.md`). Ao reverificar em lote, registre a prova no próprio item, como foi feito nos
itens marcados `✅ ENTREGUE (reverificado em …)`.
