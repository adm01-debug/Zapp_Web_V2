# X084 — RPC save_talkx_template (versão, nota, restauração)

- **Estado**: ENTREGUE — IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
- **Prioridade**: P2
- **Anexo**: 01 · **Seção**: 3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)

## Descrição e origem

RPC save_talkx_template (versão, nota, restauração).

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.9 Talk X — Fase 8 · Templates (X083–X098: 0 concluídos)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): PARCIAL.
- **Planejado**: RPC única
- **Existe hoje** (evidência da auditoria): Salvamento legado V26; RPC = 0
- **Falta**: ~~RPC~~ — RPC save_talkx_template já existe em produção (SECURITY DEFINER, grava versão+nota e atualiza template na mesma transação, sem GRANT a anon); useTalkXTemplates.ts já chama via hook; nota exibida no histórico. Item-gêmeo X098 (dependente) já ✅ ENTREGUE. Testes: 47/49 passaram (2 expected fail documentados); tsc limpo.
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

banco, functions

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Versões sem nota

## Dependências

X083

## Critério de aceite

- RPC única
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Veredicto (05/12/2026) — ✅ IMPLEMENTADO

**O que já existia**: a RPC `save_talkx_template` estava escrita
(`supabase/migrations/20261011000012_talkx_template_save_rpc.sql`, coluna
`talkx_template_versions.note`, `SECURITY DEFINER`, `REVOKE` de `anon`, `GRANT` para
`authenticated`) **e em produção**
(`docs/contexto/supabase/functions/public/save_talkx_template__d5e6bcee4db868a3.sql`).

**A lacuna real**: **ninguém chamava a RPC**. O editor gravava por
`update_talkx_template_with_snapshot`, que não tem `p_note`; e o histórico nem pedia a
coluna `note` no `select`. Resultado: a nota existia no banco, sem caminho para entrar
nem para ser lida — exatamente o "versões sem nota" do plano.

**O que passou a existir**:

- `src/hooks/integrations/useTalkXTemplates.ts`
  - `TemplateUpdateInput.note` (L38).
  - `updateTemplate`: nota preenchida → `supabase.rpc('save_talkx_template', …)` com
    `p_note` e o `updated_at` relido da lista; nota vazia/só espaço → caminho canônico de
    sempre (zero regressão para quem não usa nota).
  - `fetchVersionHistory` passou a trazer `note`.
- `src/components/talkx/TalkXTemplateEditor.tsx`
  - campo "Nota desta alteração (vai para o histórico)" (só na edição, `maxLength` 280)
    enviado junto do salvamento;
  - a nota aparece embaixo de cada versão no histórico, e o botão de restaurar ganhou
    `aria-label`/`title` "Restaurar versão N" (antes era só um ícone mudo).
- `src/hooks/integrations/__tests__/useTalkXTemplates.test.ts` — 2 casos novos: com nota
  chama `save_talkx_template` com `p_note` aparado e sem `p_description`; nota em branco
  não desvia do caminho canônico.

**Verificado**: `npx vitest run src/components/talkx src/hooks/integrations` →
**262 arquivos / 2370 testes verdes**; `npx tsc --noEmit -p tsconfig.app.json` → **0 erros**.

**Estado**: ✅ IMPLEMENTADO.

## Conferencia de 13/12/2026

Censo do ledger contra a `main`: estado IMPLEMENTADO registrado pelo agente que executou o item. O campo `**Existe hoje**`/`**Falta**` descreve a auditoria de 12/10/2026 e não foi atualizado depois da entrega; o `Estado` é a fonte de verdade. Card fecha como ENTREGUE. Nenhuma linha de produção alterada.

<!-- Uniao sem perda: linhas abaixo existem em versoes de outras branches/PRs e nao podiam ser descartadas. -->
<!-- origem 3844 --> - **Estado**: IMPLEMENTADO (reverificado 10/12/2026 — falso negativo da auditoria)
