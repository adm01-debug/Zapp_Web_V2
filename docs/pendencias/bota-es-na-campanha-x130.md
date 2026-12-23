# X130 — Botões na campanha

- **Estado**: ENTREGUE — IMPLEMENTADO
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)

## Descrição e origem

Botões na campanha.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.11 Talk X — Fase 10 · Criar, revisar e agendar (X118–X139: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Edição/prévia/fallback
- **Existe hoje** (evidência da auditoria): Nada
- **Falta**: Tudo
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Implementado (verificado no código)

- **Banco** — `talkx_campaigns.interactive` (jsonb) com CHECK unico `talkx_interactive_is_valid` em `supabase/migrations/20261129190000_x119_x130_campanha_interativa.sql`; mesma regra do front e da Edge (ate 3 botoes reply|link https, rotulo <= 20; enquete pergunta <= 255, 2–12 opcoes; nunca os dois).
- **Editor** — `TalkXInteractiveEditor` montado no passo 2 do wizard (`src/components/talkx/TalkXCampaignWizard.tsx`, `StepMessage`), com a mensagem de erro do validador visivel ao operador.
- **Trava** — `useCampaignEditor.ts` (`canProceed[2]`) recusa avancar com CTA invalido, porque o CHECK do banco recusaria o rascunho inteiro.
- **Previa** — `TalkXWizardDelivery.tsx` mostra o CTA da campanha (tem precedencia sobre o do template, que e o que realmente vai ser enviado).

**Verificacao real**: `tsc --noEmit -p tsconfig.app.json` limpo; `vitest run src/components/talkx` = 181 arquivos / 1563 testes verdes.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sem CTA

## Dependências

X063, X064

## Critério de aceite

- Edição/prévia/fallback
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO
