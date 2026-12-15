# X123 — Restaurar rascunho inteiro

- **Estado**: ENTREGUE — IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)

## Descrição e origem

Restaurar rascunho inteiro.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Todos os campos
- **Existe hoje** (evidência da auditoria): Passo/filtros restauram (V23)
- **Falta**: Campos de X119
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Implementado (verificado no codigo)

- O que ja existia: passo do wizard, filtros (V23/V24) e audiência (snapshot de destinatários) voltavam ao reabrir.
- **O que faltava — o CTA do X119**: `hydrateTalkxInteractive` (`src/components/talkx/talkxInteractive.ts`) trata `{}`/nulo como "sem CTA" e descarta valor fora da forma conhecida.
- **Bug fechado**: quando o rascunho carrega DEPOIS da primeira renderização, o estado inicial do CTA ficava vazio e o autosave APAGAVA os botões gravados. `useCampaignEditor.ts` agora hidrata uma vez por campanha carregada.

**Verificacao real**: `talkxInteractiveHydrate.test.ts` (4 casos) verde; `tsc` limpo.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

—

## Dependências

X119

## Critério de aceite

- Todos os campos
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO
