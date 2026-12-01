# F76 — Bloco de texto com contador/validação

- **Estado**: PARCIAL (01/12/2026) — PR #3482. Falta o contador × `max_chars` da conexão (F60).
  - A mensagem do Multiplix (`src/components/multiplix/MultiplixView.tsx`, região 02) trocou o `<Textarea>` cru pelo
    `TalkXMessageEditor`: contador `usados/65536`, aviso "N acima do limite" e aviso de variável desconhecida ao digitar
    (conhecidas: `{{empresa}}`, `{{saudacao}}`, `{{data}}`, `{{data_atual}}`).
  - Teto = `MULTIPLIX_MESSAGE_MAX_CHARS = 65_536`, o que o backend do Multiplix aceita de verdade:
    `message_template` `.max(65_536)` em `supabase/functions/multiplix-dispatch/index.ts`, `length(p_template) > 65536`
    na RPC `multiplix_create_draft` e `MAX_TEXT_CHARS = 65_536` em `supabase/functions/_shared/messaging/evolution-go.ts`.
    O 4096 é do Talk X (`MESSAGE_LIMIT`) e continua só lá.
  - Acima de 65.536 os dois botões do rodapé travam. Botão e contador contam o mesmo texto (sem trim), então nunca
    divergem.
  - Variável desconhecida só AVISA, não bloqueia: `variables_snapshot` pode trazer chaves válidas. Chips continuam iguais.
  - Falta (F60): contador × `max_chars` da conexão. O compositor não escolhe conexão (o worker usa a primeira conectada,
    `supabase/functions/multiplix-send/index.ts:331-339`); conexão com teto menor que 65.536 continua recusada só no
    envio. Depende de um seletor de conexão no compositor (decisão de produto).
- **Prioridade**: P1
- **Anexo**: 01 · **Seção**: 3.19 Multiplix — plano de finalização (F01–F100)

## Descrição e origem

Bloco de texto com contador/validação.

> Origem: `docs/audits/funcionalidades-pendentes-2026-10-11/01-talkx-multiplix.md` (3.19 Multiplix — plano de finalização (F01–F100)).

## Estado real conferido

- **Estado reportado pela auditoria** (12/10/2026): NÃO IMPLEMENTADO.
- **Planejado**: Contador × max_chars, validação ao digitar
- **Existe hoje** (evidência da auditoria): Textarea + chips no diálogo
- **Falta**: Tudo
- **Verificação byte-a-byte**: conferência no código e no banco a fazer na Fase 2, antes de tocar no item (protocolo anti-regressão §7).

## Camadas afetadas

UI

## Regras de negócio aplicáveis

Ver `docs/pendencias/_regras-de-negocio.md` (consolidado na Fase 0). Conferir no item específico na Fase 2.

## Raio de impacto

Placeholder errado só aparece no envio

## Dependências

Nenhuma registrada.

## Critério de aceite

- Contador × max_chars, validação ao digitar
- Integração de ponta a ponta (banco → functions → UI → permissões), sem regressão e sem perder dado (protocolo §5).
## Conferência de implementação (29/11/2026)

> **Correção (01/12/2026):** esta conferência olhou o editor do **Talk X**, não o do Multiplix. No Multiplix a
> mensagem continuava um `<Textarea>` cru sem contador nem validação — o item foi implementado em 01/12/2026 (ver Estado).

**(Registro original, incorreto para o Multiplix:) JÁ ESTAVA IMPLEMENTADO — o registro estava defasado.**

- `src/components/talkx/TalkXMessageEditor.tsx:52,121,205-217` — prop `limit` (limite do
  provedor), `overLimit` e contador visível `usados/limite`, com aviso
  "`N` acima do limite". Valida também variáveis desconhecidas ao digitar.
- Integrado em `src/components/talkx/TalkXCampaignWizard.tsx:638` (`limit={MESSAGE_LIMIT}`).
- Coberto por `src/components/talkx/__tests__/TalkXMessageEditor.test.tsx`.

~~Nada a fazer neste item.~~ (ver correção acima)
