# T75 — Motion sob reduced-motion

- **Estado**: IMPLEMENTADO (conferido em 31/12/2026)
- **Em andamento**: PR #3940 (trata deste item; conferir o estado antes de refazer)
- **Estado**: IMPLEMENTADO
- **Prioridade**: P3
- **Anexo**: 03 · **Seção**: 3.1 Telefonia — plano vivo T01–T100 (+ itens operacionais)

## Descrição e origem

Motion sob reduced-motion.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/03-telefonia-teamchat.md` (3.1 Telefonia — plano vivo T01–T100 (+ itens operacionais)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: KPI fade 150 ms, troca de painel 120 ms, whileTap 0.98, tudo sob useReducedMotion
- **Existe hoje** (evidência da auditoria): CallResultCell.tsx:29 usa motion-safe:animate-pulse; ActiveCallPanel.tsx:59 AnimatePresence; CallDialog.tsx:232 whileTap scale 0.9; nenhum useReducedMotion em src/components/calls
- **Falta**: ~~Aplicar regras de motion e reduced-motion~~ ? fechado em 13/12/2026 (ver "Entrega")
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

- **Conferido em 31/12/2026**: os seis componentes de chamada com animação usam `useReducedMotion`.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Desconforto para quem desativa animações

## Dependências

Nenhuma registrada.

## Critério de aceite

- KPI fade 150 ms, troca de painel 120 ms, whileTap 0.98, tudo sob useReducedMotion
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Entrega (13/12/2026)

Conferido no DOM que o framer-motion pinta, nao em leitura de fonte:

- **Aceite literal do plano** ? ja entregue e coberto por
  `src/components/calls/__tests__/telefoniaMotion.test.tsx` (8 testes verdes):
  KPI entra em 0,15 s (`CallKpiCard.tsx`), troca de painel em 0,12 s
  (`ActiveCallPanel.tsx:74`), `whileTap` de 0,98 nos botoes de acao, historico
  sem stagger por linha ? tudo com `initial={false}` e `duration: 0` quando
  `useReducedMotion()` e verdadeiro.
- **O que faltava de verdade** ? quatro componentes do modulo continuavam se
  mexendo para quem desliga animacoes, porque nenhum consultava o hook:
  `CallDialog.tsx`, `DialPad.tsx`, `IncomingCallAlert.tsx` e `Keypad.tsx`.
  Cada um passou a seguir o mesmo padrao dos dois acima (`useReducedMotion` no
  corpo do componente, `initial={reduzirMovimento ? false : ...}`,
  `transition={{ duration: reduzirMovimento ? 0 : X }}` e
  `whileTap={reduzirMovimento ? undefined : { scale: ... }}`).
- **Prova** ? `src/components/calls/__tests__/telefoniaMotion.secundarios.test.tsx`
  (novo) mede `data-motion-duracao` e `data-while-tap` em `Keypad` e `DialPad`
  (4 testes). Para `CallDialog`, dois casos novos no
  `CallDialog.test.tsx` medem o gesto nos botoes de encerrar/atender. Sem a
  correcao, 3 dos 4 testes do arquivo novo falham (conferido com `git stash`
  dos dois componentes).
- `npx tsc -b --force` sem erros; `eslint` nos 6 arquivos tocados sem avisos;
  `vitest run src/components/calls` = 35 arquivos, 286 testes verdes.

**Nota honesta**: `IncomingCallAlert.tsx` recebeu a guarda (banner sem mola, icone
sem pulso) mas nao tem teste novo proprio ? os testes do arquivo mockam
`framer-motion` sem repassar as props de animacao, e trocar esse mock mexeria em
9 testes existentes do alerta. A guarda e a mesma expressao ja provada nos outros
cinco componentes, e o `tsc` garante a tipagem.
