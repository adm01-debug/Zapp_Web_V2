# Auditoria das 4.455 branches locais — 09/12/2026

Medição feita para responder uma pergunta só: **existe trabalho de outro agente parado numa branch local
que não está na `main` nem em PR aberta?** Resposta curta: não. Este documento registra o método e a
prova, para a próxima sessão não refazer a medição (ela custa horas e ~1,7 M linhas de comparação).

## O que foi medido

| Passo | Número |
|---|---|
| branches locais `--no-merged main` (fora cópias `tb####`, `r####`, `pr*`, `tmp*`) | **4.455** |
| tips únicos (dedupe por SHA) | **4.189** |
| por data do tip | 1 ago · 18 set · **3.927 out** · 126 nov · 117 dez |
| candidatas após filtro de cobertura de linha (< 95%) | **1.117** |
| candidatas com ≥ 1 identificador órfão | **1.021** |
| tips que **não** estão em nenhum `refs/arquivo/*` nem ref remota | **43** |

## Por que as 3.927 branches de outubro não são trabalho perdido

- `git cherry main <branch>` dá **0 patch absorvido** e **216–667 "novos"** — em todas. Isso não é sinal de
  trabalho pendente: é sinal de que a `main` foi **reescrita/rebaseada em massa**, então nenhum patch id
  coincide.
- `git rev-list main --not --remotes` = **0**: toda ref local já está coberta por algum ref remoto ou
  `refs/arquivo`.
- O merge-base de todas elas é fixo em `7a158527918` (04/10/2026): são ramos divergentes de um "mundo
  paralelo" criado por sincronização em massa, não linhas de trabalho independentes.
- Os arquivos que só existem nessas branches colapsam em **281 basenames distintos**, repetidos em até 808
  branches (`MessageContextActions.tsx` em 808, `useInboxFilterTags.ts` em 674). Nenhum é funcionalidade
  nova: são versões antigas de arquivos que a `main` reescreveu.

## A métrica que funciona

Cobertura linha-a-linha **engana**: branch viva dá 26–39 % de cobertura, branch morta dá até 468 %
(porque compara linha isolada, sem contexto de arquivo, e a `main` tem 1,87 M linhas únicas em 4,54 M).
O que mede perda de verdade, em ordem de custo:

1. **Arquivo novo** — caminho que a branch tem e a `main` não tem (`git cat-file -e main:<path>`). Barato e
   decisivo. Nas 1.117 candidatas, só **13 branches** tinham arquivo novo, e **9 delas já estavam em PR
   aberta** (lote de 09/12).
2. **Identificador órfão** — símbolo do diff que não existe em nenhum lugar da `main`. Serve para triagem,
   não para veredito: acusa toda reescrita.
3. **Absorção de linha por arquivo** — para cada arquivo do diff, quantas linhas adicionadas pela branch
   existem na versão da `main` daquele caminho. Foi o que separou as candidatas reais.
4. **`git log -S <marcador> main -- <arquivo>`** — a prova final: se o marcador nunca esteve na `main`, o
   trabalho nunca entrou; se entrou e saiu, a remoção foi decisão registrada.

## Os casos que sobraram, adjudicados

| Branch | Arquivos novos | Veredito |
|---|---|---|
| `claude_pink/cool-dijkstra-xk9ek2` | 8 (guardas de CI) | já adjudicada em `analise-prs/fechamento-261117-por-branch.tsv` (84 arquivos); `aplicar-perimetro.mjs` preservado em `analise-prs/variantes-261118/claude_pink__cool-dijkstra-xk9ek2/` |
| `salvaguarda/dia-2026-10-23-20261109` | 3 (testes de UI) | **obsoleto por decisão**: `bd4c4bd7a` (#2690) e `c1853a36210` (#3685) removeram o módulo de pagamentos/compras do front. Testes de componente que não existe mais; ver `analise-prs/VEREDITOS-A2-CODIGO-261117.md:72,86` |
| `claude/feat-slamon-monitor-no-servidor-261203-2100` | 1 migration | superada: a mesma migration está na `main` como `20261203190000_slamon_monitor_no_servidor.sql` (nome diferente, mesmo conteúdo) |
| `claude/fix-pd79-compat-pre-migration-261111` | 1 migration + 1 teste | superada: `20261112170000_resolve_unconfirmed_somente_sending.sql` e `send-message-manual-resolution.test.ts` na `main` |
| demais 9 | — | já em PR aberta (lote de 09/12) |

## Preservação executada

As **43** branches cujo tip existia só no disco foram enviadas ao GitHub como
`refs/arquivo/local-261209/<nome-da-branch>`. Nada mais existe apenas em disco local.

## Como repetir sem gastar horas

```bash
# 1. candidatas: arquivo que a branch tem e a main não tem
git diff --name-only "$(git merge-base main "$b")" "$b" | while read -r p; do
  git cat-file -e "main:$p" 2>/dev/null || echo "NOVO $b $p"
done
# 2. prova de que o trabalho nunca entrou na main
git log --oneline main -S "<marcador>" -- <arquivo>   # vazio = nunca esteve
```