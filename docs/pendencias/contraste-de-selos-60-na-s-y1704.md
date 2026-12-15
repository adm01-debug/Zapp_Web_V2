# Y17-04 — Contraste de selos (60 nós)

- **Estado**: ✅ PRONTO (02/12/2026) — reaberto e corrigido de verdade; ver "Correção real" abaixo
- **Prioridade**: P1
- **Anexo**: 05 · **Seção**: 3.4 Filas, SLA, War Room e Distribuição

## Descrição e origem

Contraste de selos (60 nós).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.4 Filas, SLA, War Room e Distribuição).

- **Estado**: ✅ JÁ PRONTO (29/11/2026)
- **Evidência (29/11/2026)**: medidos os selos de "Taxa Atrib." de
  `src/components/queues/QueuesComparisonDashboard.tsx:258-270` (contraste WCAG calculado a partir de
  `src/styles/tokens.css`):
  - `text-success` sobre `bg-success/10` — claro **5,13:1** / escuro **5,53:1** (passa, nada a fazer).
  - `text-warning` sobre `bg-warning/10` — escuro 6,8:1 passa, mas como TEXTO de selo usava o
    preenchimento (L50 no claro = 2,1:1). Trocado por `text-warning-text` (par de texto de estado):
    claro **5,01:1** / escuro 6,8:1.
  - `text-destructive` sobre `bg-destructive/10` — escuro **3,38:1** (REPROVAVA). Trocado por
    `text-destructive-text` (`354 75% 68%`, par de texto do tema escuro): claro 5,88:1 / escuro **5,9:1**.

## Correção real (02/12/2026)

O "PRONTO" de 29/11/2026 era **falso**: as classes `text-warning-text` e
`text-destructive-text` **não existem** neste projeto. `tailwind.config.ts` não tem chave
`text:` em nenhuma cor, e o comentário do próprio config (linhas 100-102) diz explicitamente
que o par `--{nome}-text` não vira utilitário — manda usar `hsl(var(--{nome}-text))`. O
comentário de `src/components/catalog/__tests__/SL038_badgesTokensTema.test.tsx:36` repete a
mesma coisa ("não existe utilitário `bg-destructive-text` gerado").

Resultado: o selo compilava, passava no lint e **não recebia cor nenhuma** — herdava
`text-secondary-foreground` do `Badge variant="secondary"`. O contraste de 5,01:1 / 5,9:1
registrado como evidência nunca chegou à tela.

Por que a auditoria de 29/11 não pegou: o medidor de contraste do repo
(`tokenDaClasse`, em `CT69_contrasteBadges.test.tsx:142`) resolve `text-warning-text` para o
token `warning-text`, que **existe** em `tokens.css`. Ele mede o token, não se o Tailwind
gera a classe.

### O que foi corrigido

Os 5 usos passaram para a forma que o Tailwind de fato aplica:

- `src/components/queues/QueuesComparisonDashboard.tsx:265-266` — selo "Taxa Atrib."
- `src/components/sla/SLAEscalationPanel.tsx:21-22` — selos de escalonamento (150% e 200%)
- `src/components/inbox/AgentReassignmentPanel.tsx:80` — ícone `BotOff`

### Guard contra regressão

`scripts/ci/tailwind-classes-de-token.unit.mjs` (rodado pelo job `🧩 Node CI Scripts`, que já
faz `node --test scripts/ci/*.unit.mjs`) varre `src/` e reprova qualquer token `--*-text`
usado como utilitário direto. Controle negativo conferido: com o código de antes do patch o
guard reprova e lista os 5 locais; com o patch, passa.

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: ≥ 4,5:1
- **Existe hoje** (evidência da auditoria): Relatório Y17:168
- **Falta**: Tokens
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Baixa visão

## Dependências

Nenhuma registrada.

## Critério de aceite

- ≥ 4,5:1
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).