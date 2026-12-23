# X096 — Botões/enquete no template

- **Estado**: PARCIAL (revisto em 10/12/2026)
- **Em andamento**: PR #3853 + PR #3899 (trata deste item; conferir o estado antes de refazer)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)

## Descrição e origem

Botões/enquete no template.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)).

## Entrega (06/12/2026)

- `TalkXTemplateEditor.tsx`: bloco **"Botões e enquete"** com o `TalkXInteractiveEditor`
  (mesmo componente do assistente), hidratado da coluna `interactive` ao abrir e ao
  trocar de template; entra no `isDirty`, é validado por `validateTalkxInteractive`
  antes de salvar e vai no payload (`interactive`).
- `useTalkXTemplates.ts`: `TemplateInput.interactive` e as duas RPCs de salvamento
  (`update_talkx_template_with_snapshot`, `save_talkx_template`) recebem `p_interactive`.
- `20261206090000_x096_interactive_no_template.sql`: parâmetro `p_interactive jsonb
  DEFAULT NULL` nas duas RPCs (sem overload), guard `guard_talkx_template_update`
  passa a autorizar o campo pelo snapshot e `talkx_template_interactive_valid(jsonb)`
  valida com as mesmas regras do editor (3 botões, rótulo ≤20, link só `https://`,
  enquete 2–12 opções, nunca botões + enquete).
- Testes: `useTalkXTemplates.test.ts` (CTA vai para a RPC) e
  `__tests__/TalkXTemplateEditor.x096.test.tsx` (bloco na tela, hidratação e persistência).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: Editor interativo
- **Existe hoje** (evidência da auditoria): TalkXInteractiveEditor.tsx:26-28 sem import
- **Falta**: (revisto 10/12/2026) Refutado pela lente 2 (ligação) / 3 (escopo). A evidência do outro agente está correta quanto a UI do editor de template, às RPCs e à migration (confirmado em origin/main, HEAD dee4d1fe92, que contém bada3fac7e como ancestral): TalkXTemplateEditor.tsx:15,818-820 e…
- **Verificação byte-a-byte** (12/12/2026): o componente é importado e usado — `TalkXTemplateEditor.tsx:15` (`import { TalkXInteractiveEditor } from './TalkXInteractiveEditor'`) e `:186-187` (estado `eInteractive` hidratado da coluna `interactive` de `talkx_templates`), `:262-264` (validação com `validateTalkxInteractive` antes de salvar) e `:274` (grava `interactive` no input do template). Nada pendente.

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Sem CTA clicável

## Dependências

X063

## Critério de aceite

- Editor interativo
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).

## Histórico

- **12/12/2026** — Refutação de 10/12/2026 confirmada no código e ledger fechado.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: PARCIAL (revisto em 10/12/2026)
<!-- origem 3844 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
<!-- origem 3853 --> - **Estado**: ENTREGUE (revisto em 10/12/2026)
<!-- origem 3853 --> - **Falta**: nada — refutado com evidência em main (confirmado de novo em 12/12/2026).
<!-- origem 3853 --> - **Nota**: `src/components/talkx/TalkXTemplateEditor.tsx` grava botões/enquete na coluna `interactive` (bloco marcado "X096", linha 818-820, com `TalkXInteractiveEditor` e validação na linha 264) e os leva para a campanha ao usar o template.
<!-- origem 3853 --> - **Verificação byte-a-byte**: feita em 12/12/2026 — PR/commit conferidos via `gh api` (`merged=true`) e `git merge-base --is-ancestor` contra `origin/main`.
<!-- origem 3970 --> - **Em andamento**: PR #3853 + PR #3899 (trata deste item; conferir o estado antes de refazer)
<!-- origem 3963 --> - **Estado**: PARCIAL (revisto em 10/12/2026)
<!-- origem 3963 --> - **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).
