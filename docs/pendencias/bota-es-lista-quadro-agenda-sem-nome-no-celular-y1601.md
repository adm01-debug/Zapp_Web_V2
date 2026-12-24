# Y16-01 — Botões Lista/Quadro/Agenda sem nome no celular

- **Estado**: ENTREGUE — IMPLEMENTADO (29/11/2026)
- **Prioridade**: P1
- **Anexo**: 05 · **Seção**: 3.1 Tarefas — Plano de Finalização (100) e resíduos

## Descrição e origem

Botões Lista/Quadro/Agenda sem nome no celular.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/05-tarefas-catalogo-mapa-go.md` (3.1 Tarefas — Plano de Finalização (100) e resíduos).

- **Estado**: ✅ JÁ PRONTO (29/11/2026)
- **Evidência (29/11/2026)**: `src/components/tasks/shared/ModeSwitcher.tsx:34` — o `<button>` de cada modo
  (Lista/Quadro/Agenda) tem `aria-label={label}` e `aria-pressed={active}`; o texto só aparece a partir de
  `sm:` (`:47`, `hidden sm:inline`), mas o nome acessível existe sempre. É exatamente a correção que o item
  pedia ("aria-label nos botões").

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: aria-label nos botões
- **Existe hoje** (evidência da auditoria): Rótulo só hidden sm:inline, sem aria-label (src/components/tasks/shared/ModeSwitcher.tsx:46)
- **Falta**: aria-label
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI, jobs

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Leitor de tela anuncia "botão" sem nome

## Dependências

Nenhuma registrada.

## Implementado (29/11/2026) — conferido no código

`src/components/tasks/shared/ModeSwitcher.tsx:35` já declara `aria-label={label}` e `aria-pressed={active}` em cada botão.
O texto do rótulo continua escondido no celular (`hidden sm:inline`, linha 48), mas o leitor de tela recebe o nome pelo
`aria-label`, que é justamente o critério de aceite deste item.

## Critério de aceite

- aria-label nos botões
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (29/11/2026)
