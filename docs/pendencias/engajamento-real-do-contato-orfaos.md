# Engajamento real do contato no painel (orfaos ligados)

**Estado:** IMPLEMENTADO na PR #3916 (branch de outra sessao); este card apenas confirma a entrega
**Origem:** `docs/audits/mapa-branches-importadas-2026-10-27.md`, linha "Engajamento real do contato" (prioridade P)
**Componente:** `src/components/inbox/contact-details/ContactHeaderSection.tsx`

## O que estava parcial

`src/lib/engagementScore.ts` foi escrito (com testes em `src/lib/__tests__/engagementScore.test.ts`)
mas **nenhum arquivo o importava**. O cabeçalho do contato continuava com a formula propria:

```ts
let s = 50;                                    // base fixa
if (sentiment === 'positive') s += 25;
if (priority === 'high') s += 15;
if (company) s += 5;
if (contactType === 'customer') s += 5;        // nunca casava: os tipos sao cliente/fornecedor/...
```

Efeito no negocio: todo contato sem nenhuma conversa aparecia com "Engajamento Medio 50/100"
no anel do avatar, e a nota nunca refletia volume, velocidade de resposta nem CSAT.

## Por que este card existe

A PR #3916 faz exatamente esta ligacao (`useContactStats` dentro do proprio
`ContactHeaderSection`, badge com `data-testid="contact-engagement-badge"`).
Uma tentativa paralela na #3950 foi **revertida** para nao duplicar o trabalho:
duas implementacoes do mesmo anel gerariam conflito na `main`.

## O que foi feito

- `ContactHeaderSection` recebe `contactStats?: ContactStats | null` e calcula a nota com
  `engagementScore(contactStats)` — volume (ate 40), conversas (ate 25), velocidade de resposta
  (ate 20) e CSAT (ate 15).
- Anel do avatar e badge so aparecem quando a nota existe. `engagementScore` devolve `null`
  sem historico (`totalMessages <= 0 && totalConversations <= 0`) — decisao do autor original:
  melhor nao mostrar nada do que inventar 50.
- Cor do badge usa o mesmo `getScoreBadgeBg` (>=80 verde, >=50 ambar, <50 vermelho) e o
  tooltip passa a usar `engagementLevel` da lib.
- `ContactDetails.tsx` ja chamava `useContactStats`; agora repassa o resultado aos dois
  `ContactHeaderSection` (compacto e principal). A chave de cache e `contactStatsKey`, a mesma
  usada por `useConversationPanelInvalidation`, entao nao ha request duplicada.

## Verificacao

- `ContactHeaderSection.test.tsx`: 46 casos, 0 falhas. Os casos de cor que dependiam da formula
  antiga foram repontados para as estatisticas reais; dois casos novos cobrem "sem estatisticas
  nao mostra nota" e "com estatisticas mostra a nota calculada".
- `src/lib/__tests__/engagementScore.test.ts`: 7 casos, verdes.
- `tsc -b --force`: 0 erros.
- Suite `src/components/inbox` tem 427 falhas herdadas da `main` (70 arquivos) — conferidas
  rodando os mesmos arquivos em `origin/main`: **mesma contagem, mesmos arquivos**. Nada novo.
